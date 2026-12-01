"""Failure-path regression checks for the portable batch format and recovery workflow."""
import contextlib
import io
import os
from pathlib import Path
import shutil
import tarfile
import tempfile
import unittest
from unittest.mock import patch

import batch
import recovery


class SyntheticInstance:
    def __init__(self, root):
        self.root = root
        self.name = "notebook-dr-fixture"
        self.unit = self.name + ".service"
        self.role = self.db = "fixture"
        self.mode = "legacy"
        self.key_id = "test-v1"
        self.uploads = root / "uploads"
        self.uploads.mkdir()
        self.bundle = root / "bundle"
        self.bundle.mkdir()
        archive = self.bundle / "app.tar.gz"
        archive.write_bytes(b"release bytes")
        self.release_meta = self.bundle / "release.json"
        self.release_meta.write_text(batch.json.dumps({"commit": "1" * 40, "app_sha256": batch.digest(archive)}))
        (self.bundle / "templates").mkdir()
        for name in ("images.py", "app.env.example", "compose.env.example", "compose.yaml", "nginx.conf.template", "notebook.service.in"):
            (self.bundle / "templates" / name).write_bytes(b"template")
        files = [p for p in self.bundle.rglob("*") if p.is_file()]
        (self.bundle / "SHA256SUMS").write_text("".join(
            f"{batch.digest(p)}  {p.relative_to(self.bundle).as_posix()}\n" for p in files))
        self.running = True

    def check_running_source(self):
        pass

    def state(self):
        return "active" if self.running else "inactive"

    def systemctl(self, argv, **kwargs):
        self.running = argv[1] == "start"

    def query(self, sql):
        if sql == recovery.MIGRATIONS:
            return "migration-1\t1"
        if sql == recovery.EMPTY:
            return "t"
        return "0"

    def pg(self, command, *args, **streams):
        if command == "pg_dump":
            streams["stdout"].write(b"synthetic test dump")
        else:
            assert streams["stdin"].read() == b"synthetic test dump"


@unittest.skipUnless(os.geteuid() == 0, "Linux root required for ownership checks")
class RecoveryPaths(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.source = self.root / "instance"
        self.source.mkdir()
        self.instance = SyntheticInstance(self.source)
        self.spool = self.root / "backups"
        self.spool.mkdir(mode=0o700)
        (self.instance.uploads / "raw.pdf").write_bytes(b"original file")
        self.ctl = patch.object(recovery.subprocess, "run", side_effect=self.instance.systemctl)
        self.ctl.start()
        self.addCleanup(self.ctl.stop)

    def save(self):
        with contextlib.redirect_stdout(io.StringIO()):
            recovery.backup(self.instance, self.spool, self.instance.name)
        return next(self.spool.iterdir())

    def test_backup_restore_roundtrip_rejects_nonempty_or_same_target(self):
        saved = self.save()
        self.assertTrue(self.instance.running)
        self.instance.running = False
        with self.assertRaisesRegex(ValueError, "different, inactive"):
            recovery.restore(self.instance, saved, self.instance.bundle)
        self.instance.name += "-target"
        with self.assertRaisesRegex(ValueError, "uploads must be empty"):
            recovery.restore(self.instance, saved, self.instance.bundle)
        self.instance.uploads = self.root / "restored"
        self.instance.uploads.mkdir()
        with contextlib.redirect_stdout(io.StringIO()):
            recovery.restore(self.instance, saved, self.instance.bundle)
        self.assertFalse(self.instance.running)
        self.assertEqual((self.instance.uploads / "raw.pdf").read_bytes(), b"original file")

    def test_backup_failure_restarts_source_and_exposes_no_batch(self):
        with patch.object(self.instance, "pg", side_effect=OSError("dump interrupted")):
            with self.assertRaisesRegex(OSError, "dump interrupted"):
                self.save()
        self.assertTrue(self.instance.running)
        self.assertFalse(list(self.spool.iterdir()))

    def test_hash_mismatch_and_fixed_archive(self):
        saved = self.save()
        (saved / "uploads.tar").write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError, "integrity mismatch"):
            batch.verify(saved)
        (self.instance.bundle / "app.tar.gz").write_bytes(b"different")
        with self.assertRaisesRegex(ValueError, "digest mismatch"):
            recovery.checked_release(self.instance.bundle)

    def test_database_commands_preserve_caller_stdin(self):
        instance = object.__new__(recovery.Instance)
        instance.container = "disposable"
        with patch.object(recovery.subprocess, "run") as run:
            instance.pg("psql")
            self.assertNotIn("-i", run.call_args.args[0])
            self.assertEqual(run.call_args.kwargs["stdin"], recovery.subprocess.DEVNULL)
            stream = io.BytesIO(b"archive")
            instance.pg("pg_restore", stdin=stream)
            self.assertIn("-i", run.call_args.args[0])
            self.assertIs(run.call_args.kwargs["stdin"], stream)

    def test_unsafe_tar_entries_rejected_before_extraction(self):
        for name, kind in [("../escape", tarfile.REGTYPE), ("/absolute", tarfile.REGTYPE),
                           ("link", tarfile.SYMTYPE), ("same", tarfile.LNKTYPE)]:
            with self.subTest(name=name):
                archive = self.root / "bad.tar"
                with tarfile.open(archive, "w") as tar:
                    tar.addfile(tarfile.TarInfo("first"))
                    member = tarfile.TarInfo(name)
                    member.type = kind
                    tar.addfile(member)
                with self.assertRaisesRegex(ValueError, "Invalid"):
                    recovery.restore_uploads(archive, self.root)
                self.assertFalse((self.root / "first").exists())

    def test_interrupted_pull_space_and_retry(self):
        saved = self.save()
        offline = self.root / "offline"
        offline.mkdir()
        def fake_copy(argv, **kwargs):
            shutil.copyfile(saved / argv[-2].split("/")[-1], argv[-1])
        with patch.object(batch.subprocess, "run", side_effect=fake_copy):
            with patch.object(batch.shutil, "disk_usage", return_value=shutil._ntuple_diskusage(10, 10, 0)):
                with self.assertRaisesRegex(ValueError, "Insufficient"):
                    batch.pull("local", "/backups", saved.name, offline)
            self.assertFalse(list(offline.iterdir()))
            def interrupt(argv, **kwargs):
                if argv[-2].endswith("uploads.tar"):
                    raise OSError("transport interrupted")
                fake_copy(argv)
            with patch.object(batch.subprocess, "run", side_effect=interrupt):
                with self.assertRaisesRegex(OSError, "interrupted"):
                    batch.pull("local", "/backups", saved.name, offline)
            self.assertFalse(list(offline.iterdir()))
            with contextlib.redirect_stdout(io.StringIO()):
                batch.pull("local", "/backups", saved.name, offline)
            with self.assertRaisesRegex(ValueError, "already exists"):
                batch.pull("local", "/backups", saved.name, offline)
        batch.verify(offline / saved.name)


if __name__ == "__main__":
    unittest.main(verbosity=2)
