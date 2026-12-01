"""Portable backup verification and SSH download. Requires Python 3.10+."""
import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path


BATCH_ID = r"[0-9]{8}T[0-9]{6}Z-[a-f0-9]{12}"
FILES = ("database.dump", "uploads.tar", "migrations.txt")
META = ("manifest.json", "manifest.sha256")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(path):
    value = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            value.update(chunk)
    return value.hexdigest()


def plain(path):
    require(path.is_absolute() and path == path.resolve(strict=True), f"Path must be absolute and canonical: {path}")
    return path


def entry(path):
    return {"size": path.stat().st_size, "sha256": digest(path)}


def release_identity(value):
    if value.get("kind") == "installed-capture":
        require(value.get("commit") is None and isinstance(value.get("installed_label"), str) and
                re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}", value["installed_label"]),
                "Invalid installed release identity")
    else:
        require(isinstance(value.get("commit"), str) and re.fullmatch(r"[0-9a-f]{40}", value["commit"]),
                "Invalid release commit")


def manifest(directory, batch_id):
    require(re.fullmatch(BATCH_ID, batch_id), "Invalid batch ID")
    for name in META:
        path = plain(directory / name)
        require(path.is_file() and path.stat().st_size < 65536, "Invalid manifest file")
    expected = (directory / META[1]).read_text("ascii").strip()
    require(digest(directory / META[0]) == expected, "Manifest SHA-256 mismatch")
    value = json.loads((directory / META[0]).read_text("utf-8"))
    require(value["format"] == 1 and value["id"] == batch_id, "Unexpected backup format or ID")
    require(value["mode"] in ("legacy", "published"), "Invalid showcase mode")
    release_identity(value)
    require(re.fullmatch(r"[0-9a-f]{64}", value["release_sha256"]), "Invalid release digest")
    require(set(value["files"]) == set(FILES), "Incomplete file manifest")
    for item in value["files"].values():
        require(type(item["size"]) is int and item["size"] > 0, "Invalid backup file size")
        require(re.fullmatch(r"[a-f0-9]{64}", item["sha256"]), "Invalid file digest")
    return value


def verify(directory, batch_id=None):
    plain(directory)
    data = manifest(directory, batch_id or directory.name)
    require({p.name for p in directory.iterdir()} == set(FILES + META), "Unexpected or missing batch file")
    for name in FILES:
        path = plain(directory / name)
        require(path.is_file() and entry(path) == data["files"][name], f"File integrity mismatch: {name}")
    return data


def pull(alias, remote_root, batch_id, dest, ssh_config=None):
    require(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]*", alias), "Use a configured SSH host alias")
    require(re.fullmatch(r"(/[A-Za-z0-9._-]+)+", remote_root) and
            all(p not in (".", "..") for p in remote_root.split("/")), "Invalid absolute remote root")
    require(re.fullmatch(BATCH_ID, batch_id), "Invalid batch ID")
    plain(dest)
    require(not any((p / ".git").exists() for p in [dest, *dest.parents]), "Use a destination outside Git")
    target = dest / batch_id
    require(not os.path.lexists(target), "Batch already exists; refusing overwrite")
    with tempfile.TemporaryDirectory(prefix=".incoming-", dir=dest) as tmp:
        # Rename the child; the context only cleans this invocation's private staging area.
        stage = Path(tmp) / batch_id
        stage.mkdir(mode=0o700)
        config_args = ["-F", str(ssh_config)] if ssh_config else []

        def copy(name):
            subprocess.run(["scp", "-B", "-o", "StrictHostKeyChecking=yes", "-o", "ConnectTimeout=15",
                            *config_args, f"{alias}:{remote_root}/{batch_id}/{name}", str(stage / name)], check=True)
        for name in META:
            copy(name)
        data = manifest(stage, batch_id)
        needed = sum(item["size"] for item in data["files"].values())
        require(shutil.disk_usage(dest).free >= needed, "Insufficient destination space")
        for name in FILES:
            copy(name)
        verify(stage)
        require(not os.path.lexists(target), "Batch already exists; refusing overwrite")
        stage.rename(target)
    print(target)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    sub = cli.add_subparsers(dest="action", required=True)
    verify_cli = sub.add_parser("verify")
    verify_cli.add_argument("directory", type=Path)
    pull_cli = sub.add_parser("pull")
    pull_cli.add_argument("alias")
    pull_cli.add_argument("remote_root")
    pull_cli.add_argument("batch_id")
    pull_cli.add_argument("destination", type=Path)
    pull_cli.add_argument("--ssh-config", type=Path)
    args = cli.parse_args()
    try:
        if args.action == "pull":
            pull(args.alias, args.remote_root, args.batch_id, args.destination, args.ssh_config)
        else:
            print("Verified", verify(args.directory)["id"])
    except (ValueError, KeyError, OSError, subprocess.CalledProcessError) as exc:
        sys.exit(str(exc))
