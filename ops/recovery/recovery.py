"""Back up a checked systemd/PostgreSQL instance or restore a dedicated offline drill."""
import argparse
import contextlib
import datetime as dt
import fcntl
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import tarfile
import tempfile
import uuid
from pathlib import Path, PurePosixPath
from urllib.parse import unquote, urlsplit

from batch import FILES, digest, entry, plain, release_identity, require, verify


def output(*args):
    return subprocess.check_output(args, stdin=subprocess.DEVNULL, text=True).strip()


def checked_file(path):
    plain(path)
    require(path.is_file() and path.stat().st_uid == 0 and path.stat().st_mode & 0o022 == 0,
            f"Expected root-managed file: {path}")
    return path


def env_values(path):
    # Read simple KEY=value lines without evaluating shell code or printing secrets.
    values = {}
    for line in checked_file(path).read_text().splitlines():
        if line.strip() and not line.lstrip().startswith("#"):
            key, sep, value = line.partition("=")
            require(sep and re.fullmatch(r"\w+", key) and key not in values, "Invalid or repeated env key")
            value = value.strip()
            if len(value) >= 2 and value[0] in "'\"" and value[-1] == value[0]:
                value = value[1:-1]
            values[key] = value
    return values


def checked_release(bundle, expected=None):
    plain(bundle)
    meta = plain(bundle / "release.json")
    require(meta.is_file() and meta.stat().st_size < 65536, "Invalid release manifest")
    info = json.loads(meta.read_text())
    release_identity(info)
    if expected:
        require(digest(meta) == expected["release_sha256"] and info["commit"] == expected["commit"],
                "Backup and release differ")
    sums = plain(bundle / "SHA256SUMS")
    require(sums.is_file() and sums.stat().st_size < 65536, "Invalid release checksum list")
    if expected and expected.get("bundle_sums_sha256"):
        require(digest(sums) == expected["bundle_sums_sha256"], "Release material manifest changed")
    names = set()
    for line in sums.read_text().splitlines():
        match = re.fullmatch(r"([a-f0-9]{64})  ([A-Za-z0-9_.-]+(?:/[A-Za-z0-9_.-]+)?)", line)
        require(match, "Invalid release checksum entry")
        checksum, name = match.groups()
        require(not any(p in (".", "..") for p in name.split("/")) and name not in names, "Invalid release path")
        names.add(name)
        path = plain(bundle / name)
        require(path.is_file() and digest(path) == checksum, f"Release material digest mismatch: {name}")
        if name == "app.tar.gz":
            require(checksum == info["app_sha256"], "Application archive digest mismatch")
    required = {"app.tar.gz", "release.json"}
    if info.get("kind") in ("installed-capture", "release") or info.get("images"):
        required.update(("images.tar", "templates/images.py"))
    if info.get("kind") != "installed-capture":
        required.update("templates/" + n for n in
                        ("app.env.example", "compose.env.example", "compose.yaml", "nginx.conf.template", "notebook.service.in"))
    require(required <= names, "Missing required release material")
    return info


MIGRATIONS = 'SELECT name, batch FROM public.payload_migrations ORDER BY id'
EMPTY = """SELECT NOT EXISTS (
    SELECT 1 FROM pg_namespace WHERE nspname NOT IN ('public','information_schema') AND nspname !~ '^pg_'
    UNION ALL SELECT 1 FROM pg_class WHERE relnamespace = 'public'::regnamespace
    UNION ALL SELECT 1 FROM pg_proc WHERE pronamespace = 'public'::regnamespace
    UNION ALL SELECT 1 FROM pg_type WHERE typnamespace = 'public'::regnamespace
    UNION ALL SELECT 1 FROM pg_extension WHERE extname <> 'plpgsql')"""


class Instance:
    def __init__(self, config, restoring):
        spec = json.loads(checked_file(config).read_text())
        self.name = spec["instance"]
        require(re.fullmatch(r"[a-z][a-z0-9-]{1,48}", self.name), "Invalid instance name")
        require(spec["purpose"] in ("source", "legacy-source", "drill"), "Invalid purpose")
        if restoring:
            require(spec["purpose"] == "drill" and self.name.startswith("notebook-dr-"),
                    "Restore requires a dedicated notebook-dr-* instance")
        self.legacy_source = spec["purpose"] == "legacy-source"
        layout = spec.get("layout", "installed" if self.legacy_source else "release")
        require(layout in ("installed", "release") and (not self.legacy_source or layout == "installed"),
                "Unexpected layout")
        installed = layout == "installed"
        self.unit = self.name + ".service"
        self.root = plain(Path("/srv") / self.name)
        shared = plain(self.root / "shared")
        self.uploads = plain(self.root / "uploads" if installed else shared / "private-uploads")
        require(self.uploads.is_dir(), "Private uploads must be a directory")
        env_path = shared / "app.env" if installed else Path("/etc") / self.name / "app.env"
        values = env_values(env_path)
        require(values["PRIVATE_UPLOAD_DIR"] == str(self.uploads), "Private directory mismatch")
        self.mode = values.get("RESEARCH_SHOWCASE_MODE", "legacy")
        require(self.mode in ("legacy", "published"), "Unknown showcase mode")
        self.key_id = spec["key_id"]
        require(re.fullmatch(r"[A-Za-z0-9_.-]{1,100}", self.key_id), "Invalid key version")
        require(values.get("PAYLOAD_SECRET"), "Missing instance secret")
        unit = dict(line.split("=", 1) for line in output(
            "systemctl", "show", self.unit, "-p", "Id", "-p", "WorkingDirectory",
            "-p", "EnvironmentFiles", "-p", "FragmentPath", "-p", "LoadState",
            "-p", "DropInPaths", "-p", "Environment", "-p", "ExecStart").splitlines())
        require(unit["LoadState"] == "loaded" and unit["Id"] == self.unit and
                not unit["DropInPaths"] and all(
                    v.split("=", 1)[0] in {"NODE_ENV", "NEXT_TELEMETRY_DISABLED", "PATH"}
                    for v in unit["Environment"].split()) and
                unit["FragmentPath"] == f"/etc/systemd/system/{self.unit}" and
                unit["WorkingDirectory"] == str(self.root / "current/app") and
                unit["EnvironmentFiles"] == f"{env_path} (ignore_errors=no)", "Unexpected systemd identity/configuration")
        node = "runtime/node_modules/node-linux-x64/bin/node" if installed else "app/runtime/bin/node"
        require(f"path={self.root}/current/{node} ;" in unit["ExecStart"], "Unexpected service executable")
        checked_file(Path(unit["FragmentPath"]))
        releases = plain(self.root / "releases")
        current = self.root / "current"
        release = current.resolve(strict=True)
        require(current.is_symlink() and release.parent == releases, "Unexpected current release pointer")
        plain(release / "app")
        self.bundle = plain(Path(spec["release_dir"]))
        meta = plain(self.bundle / "release.json")
        self.release_meta = checked_file(meta if self.legacy_source else release / "release.json")
        require(digest(self.release_meta) == digest(meta), "Wrong installed release manifest")
        if installed:
            captured = json.loads(meta.read_text())
            require(captured.get("kind") == "installed-capture" and captured.get("installed_label") == release.name,
                    "Installed capture does not match current release label")
            if self.legacy_source:
                require(captured.get("source_unit") == self.unit, "Installed capture belongs to another unit")
        self.env_path = env_path
        self.current_release = release
        self.executable = release / node
        self.expected_env = {key: values.get(key) for key in
                             ("DATABASE_URL", "PRIVATE_UPLOAD_DIR", "RESEARCH_SHOWCASE_MODE", "PAYLOAD_SECRET", "PORT")}

        url = urlsplit(values["DATABASE_URL"])
        require(url.scheme in ("postgres", "postgresql") and url.hostname == "127.0.0.1" and
                not url.query and not url.fragment, "Expected a loopback PostgreSQL URL")
        self.db, self.role = unquote(url.path.lstrip("/")), unquote(url.username or "")
        require(all(re.fullmatch(r"[a-z][a-z0-9_]{0,62}", s) for s in (self.db, self.role)),
                "Unexpected database name or role")
        require(self.db not in ("postgres", "template0", "template1"), "Use a dedicated application database")
        container = spec["pg_container"]
        require(re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_.-]{0,100}", container), "Invalid container name")
        info, = json.loads(output("docker", "inspect", "--type", "container", container))
        self.container = info["Id"]
        require(re.fullmatch(r"[0-9a-f]{64}", self.container) and info["State"]["Running"], "Database container not running")
        ports = info["NetworkSettings"]["Ports"]["5432/tcp"]
        require(ports == [{"HostIp": "127.0.0.1", "HostPort": str(url.port)}], "Database port binding mismatch")
        mount, = [m for m in info["Mounts"] if m["Destination"] == "/var/lib/postgresql/data"]
        require(mount["RW"], "Database mount must be writable")
        if self.legacy_source:
            volume = spec["pg_volume"]
            require(re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_.-]*", volume) and
                    mount["Type"] == "volume" and mount["Name"] == volume, "Unexpected PostgreSQL volume")
            volume_info, = json.loads(output("docker", "volume", "inspect", volume))
            require(volume_info["Mountpoint"] == mount["Source"], "PostgreSQL volume mountpoint mismatch")
        else:
            pg_dir = plain(Path(spec["pg_data_dir"]))
            require(mount["Type"] == "bind" and mount["Source"] == str(pg_dir), "Database mount mismatch")
        if restoring or spec["purpose"] == "drill":
            require(self.name.startswith("notebook-dr-") and self.root in pg_dir.parents and
                    self.uploads != pg_dir and self.uploads not in pg_dir.parents and pg_dir not in self.uploads.parents,
                    "Drill database files must be independent of uploads and other instances")
            marker = checked_file(self.root / ".recovery-instance")
            require(marker.read_text().strip() == self.name, "Missing or mismatched drill marker")
            # A bind mount can alias a live directory even when realpath is different.
            for row in Path("/proc/self/mountinfo").read_text().splitlines():
                mountpoint = Path(re.sub(r"\\([0-7]{3})", lambda m: chr(int(m[1], 8)), row.split()[4]))
                require(mountpoint != self.root and self.root not in mountpoint.parents, "Nested host mount in drill root")
        require(self.query("SELECT current_database(), current_user") == self.db + "\t" + self.role, "Database identity mismatch")

    def check_running_source(self):
        require((self.root / "current").resolve(strict=True) == self.current_release, "Current release changed")
        values = env_values(self.env_path)
        require(all(values.get(k) == v for k, v in self.expected_env.items()), "Instance configuration changed")
        if self.state() != "active":
            return
        pid = output("systemctl", "show", self.unit, "--value", "-p", "MainPID")
        require(pid.isdigit() and int(pid) > 0, "Source unit has no verified main process")
        proc = Path("/proc") / pid
        require((proc / "cwd").resolve(strict=True) == self.current_release / "app" and
                (proc / "exe").resolve(strict=True) == self.executable.resolve(strict=True),
                "Running executable or working directory differs from installed release")
        environ = dict(line.split(b"=", 1) for line in (proc / "environ").read_bytes().split(b"\0") if b"=" in line)
        require(all(environ.get(k.encode()) == (v.encode() if v is not None else None)
                    for k, v in self.expected_env.items()), "Running identity or settings differ from instance configuration")
        require(output("systemctl", "show", self.unit, "--value", "-p", "MainPID") == pid, "Source process changed")

    def pg(self, *args, **io):
        # An inherited stdin may be the caller's remaining shell script.
        attach_input = "stdin" in io
        if not attach_input:
            io["stdin"] = subprocess.DEVNULL
        flags = ["-i"] if attach_input else []
        return subprocess.run(["docker", "exec", *flags, self.container, *args], check=True, **io)

    def query(self, sql):
        result = self.pg("psql", "-XAt", "-F", "\t", "-v", "ON_ERROR_STOP=1", "-U", self.role,
                         "-d", self.db, "-c", sql, stdout=subprocess.PIPE, text=True)
        return result.stdout.strip()

    def state(self):
        return output("systemctl", "show", self.unit, "--value", "-p", "ActiveState")


@contextlib.contextmanager
def locked(name):
    path = Path("/run") / ("notebook-recovery-" + name + ".lock")
    fd = os.open(path, os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "rb+") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield


@contextlib.contextmanager
def quiesced(instance):
    instance.check_running_source()
    state = instance.state()
    require(state in ("active", "inactive"), "Source unit in transition or failed")
    try:
        if state == "active":
            subprocess.run(["systemctl", "stop", instance.unit], stdin=subprocess.DEVNULL, check=True)
        stopped = instance.state()
        if stopped == "failed" and state == "active" and instance.legacy_source:
            # Existing units may report Next.js graceful SIGTERM as exit 143.
            props = output("systemctl", "show", instance.unit, "-p", "MainPID", "-p", "ExecMainStatus")
            require(set(props.splitlines()) == {"MainPID=0", "ExecMainStatus=143"}, "Unexpected source stop failure")
        else:
            require(stopped == "inactive", "Source unit still active")
        require(instance.query("SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() "
                               "AND pid <> pg_backend_pid()") == "0", "Other database connections remain")
        yield
    finally:
        if state == "active":
            subprocess.run(["systemctl", "start", instance.unit], stdin=subprocess.DEVNULL, check=True)
            require(instance.state() == "active", "Source unit failed to restart")


def write_uploads(source, archive):
    def accept(member):
        require(member.isfile() or member.isdir(), f"Unsupported upload entry: {member.name}")
        return member
    with tarfile.open(archive, "w", dereference=False) as tar:
        for child in sorted(source.iterdir()):
            tar.add(child, arcname=child.name, filter=accept)


def backup(instance, output_dir, confirm):
    require(confirm == instance.name, "Confirm external writers are paused using the exact instance name")
    plain(output_dir)
    require(output_dir.is_dir() and output_dir != instance.root and
            not output_dir.is_relative_to(instance.root) and not instance.root.is_relative_to(output_dir),
            "Use a separate backup directory")
    policy = output_dir.stat()
    require(policy.st_uid == 0 and policy.st_mode & 0o027 == 0, "Use a root-owned private backup spool")
    info = checked_release(instance.bundle)
    now = dt.datetime.now(dt.timezone.utc)
    batch_id = now.strftime("%Y%m%dT%H%M%SZ-") + uuid.uuid4().hex[:12]
    final = output_dir / batch_id
    with tempfile.TemporaryDirectory(dir=output_dir, prefix=".building-") as tmp:
        stage = Path(tmp) / batch_id
        stage.mkdir(mode=0o700)
        with quiesced(instance):
            stopped_at = dt.datetime.now(dt.timezone.utc).isoformat()
            with (stage / FILES[0]).open("xb") as dump:
                instance.pg("pg_dump", "-Fc", "--no-owner", "--no-privileges", "-U", instance.role, "-d", instance.db, stdout=dump)
            migrations = instance.query(MIGRATIONS)
            require(migrations, "No recorded Payload migrations")
            (stage / FILES[2]).write_text(migrations + "\n")
            write_uploads(instance.uploads, stage / FILES[1])
        metadata = {"format": 1, "id": batch_id, "stopped_at": stopped_at, "source": instance.name,
                    "commit": info["commit"], "kind": info.get("kind", "release"),
                    "installed_label": info.get("installed_label"), "release_sha256": digest(instance.release_meta),
                    "mode": instance.mode, "key_id": instance.key_id,
                    "bundle_sums_sha256": digest(instance.bundle / "SHA256SUMS"),
                    "files": {name: entry(stage / name) for name in FILES}}
        (stage / "manifest.json").write_text(json.dumps(metadata, indent=2) + "\n")
        (stage / "manifest.sha256").write_text(digest(stage / "manifest.json") + "\n")
        for file in stage.iterdir():
            os.chown(file, 0, policy.st_gid)
            file.chmod(0o640)
        os.chown(stage, 0, policy.st_gid)
        stage.chmod(0o750)
        require(not final.exists(), "Batch already exists")
        stage.rename(final)
    print(final)


def restore_uploads(archive, root):
    owner = root.stat()
    with tarfile.open(archive, "r:") as tar:
        seen = set()
        items = tar.getmembers()
        for item in items:
            parts = PurePosixPath(item.name)
            require((item.isfile() or item.isdir()) and parts.as_posix() == item.name and
                    parts.parts and not parts.is_absolute() and ".." not in parts.parts and
                    "\\" not in item.name and item.name not in seen, "Invalid or duplicate upload archive entry")
            seen.add(item.name)
        for item in items:
            target = root / item.name
            if item.isdir():
                target.mkdir(mode=0o700)
            else:
                with tar.extractfile(item) as src, target.open("xb") as dst:
                    shutil.copyfileobj(src, dst, 1024 * 1024)
            os.chown(target, owner.st_uid, owner.st_gid, follow_symlinks=False)


def restore(instance, directory, release_dir):
    # The SFTP upload account must not be able to swap verified files before pg_restore opens them.
    plain(directory)
    for path in (directory, *directory.parents):
        stat = path.stat()
        sticky_parent = path != directory and stat.st_mode & 0o1000
        require(stat.st_uid == 0 and (not stat.st_mode & 0o022 or sticky_parent),
                "Copy the returned batch into a root-owned, protected staging directory first")
    for name in (*FILES, "manifest.json", "manifest.sha256"):
        checked_file(directory / name)
    data = verify(directory)
    checked_release(release_dir, data)
    require(digest(instance.release_meta) == data["release_sha256"], "Target current release differs")
    require(instance.key_id == data["key_id"] and instance.mode == data["mode"], "Secret version or showcase mode mismatch")
    require(data["source"] != instance.name and instance.state() == "inactive", "Target must be a different, inactive drill")
    require(not any(instance.uploads.iterdir()), "Target uploads must be empty")
    require(instance.query("SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() "
                           "AND pid <> pg_backend_pid()") == "0", "Target database has other connections")
    require(instance.query(EMPTY) == "t", "Target database must be empty")
    restore_uploads(directory / "uploads.tar", instance.uploads)
    with (directory / "database.dump").open("rb") as dump:
        instance.pg("pg_restore", "--exit-on-error", "--single-transaction", "--no-owner", "--no-privileges",
                    "-U", instance.role, "-d", instance.db, stdin=dump)
    require(instance.query(MIGRATIONS) + "\n" == (directory / "migrations.txt").read_text(), "Restored migration history differs")
    print("Restored", data["id"], "to inactive drill", instance.name)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    sub = cli.add_subparsers(dest="action", required=True)
    for action in ("backup", "restore", "verify", "preflight"):
        p = sub.add_parser(action)
        if action != "verify":
            p.add_argument("config", type=Path)
        if action == "preflight":
            continue
        p.add_argument("directory", type=Path)
        if action == "backup":
            p.add_argument("--confirm-writers", required=True)
        else:
            p.add_argument("--release-dir", type=Path, required=action == "restore")
    args = cli.parse_args()
    if args.action == "verify":
        data = verify(args.directory)
        if args.release_dir:
            checked_release(args.release_dir, data)
        print("Verified", data["id"])
        return
    require(os.geteuid() == 0, "Run instance operations as root")
    if args.action == "preflight":
        instance = Instance(args.config, False)
        checked_release(instance.bundle)
        instance.check_running_source()
        print("Checked", instance.unit, instance.state(), instance.db, instance.uploads)
        return
    name = json.loads(checked_file(args.config).read_text())["instance"]
    require(re.fullmatch(r"[a-z][a-z0-9-]{1,48}", name), "Invalid instance lock identity")
    with locked(name):
        instance = Instance(args.config, args.action == "restore")
        require(instance.name == name, "Instance identity changed while acquiring the lock")
        if args.action == "backup":
            backup(instance, args.directory, args.confirm_writers)
        else:
            restore(instance, args.directory, args.release_dir)


if __name__ == "__main__":
    def interrupt(signum, _frame):
        raise SystemExit(128 + signum)

    for sig in (signal.SIGTERM, signal.SIGHUP):
        signal.signal(sig, interrupt)
    os.umask(0o077)
    try:
        main()
    except (OSError, ValueError, KeyError, tarfile.TarError, subprocess.CalledProcessError) as exc:
        sys.exit(str(exc))
