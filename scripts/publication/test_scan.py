from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import unittest


SCAN = Path(__file__).with_name("scan.py").resolve()


class ScanTest(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.git("init", "-q")
        self.git("config", "user.name", "Test User")
        self.git("config", "user.email", "fixture@example.test")
        self.git("config", "commit.gpgsign", "false")
        self.git("commit", "-qm", "baseline", "--allow-empty")
        self.base = self.git("rev-parse", "HEAD").strip()

    def git(self, *args):
        return subprocess.check_output(["git", *args], cwd=self.root, text=True)

    def scan(self, *args, stdin=None):
        return subprocess.run(
            ["python3", "-B", str(SCAN), *args],
            cwd=self.root, input=stdin, capture_output=True, text=True,
        )

    def stage(self, name, value):
        (self.root / name).write_text(value)
        self.git("add", "--", name)

    def test_staged_examples_and_restricted_file(self):
        self.stage(".env.example", "EXAMPLE_TOKEN=replace-me")
        self.assertEqual(self.scan("staged").returncode, 0)
        self.stage("fixture.env", "export EXAMPLE_TOKEN=replace-me")
        self.stage(".env.local", "FIXTURE_VALUE=example")
        self.assertEqual(self.scan("staged").returncode, 1)

    def test_example_filename_cannot_bypass_private_directory_rules(self):
        (self.root / ".data").mkdir()
        self.stage(".data/.env.example", "EXAMPLE_TOKEN=replace-me")
        self.assertEqual(self.scan("staged").returncode, 1)

    def test_push_blocks_a_secret_removed_in_a_followup_commit(self):
        value = "ghp_" + "x" * 36
        self.stage("fixture.txt", value)
        staged = self.scan("staged")
        self.assertEqual(staged.returncode, 1)
        self.assertNotIn(value, staged.stderr)
        self.git("commit", "-qm", "add fixture")
        self.git("rm", "-q", "fixture.txt")
        self.git("commit", "-qm", "remove fixture")
        tip = self.git("rev-parse", "HEAD").strip()
        for base in (self.base, "0" * 40):
            push = self.scan("push", stdin=f"HEAD {tip} refs/heads/sample {base}\n")
            self.assertEqual(push.returncode, 1)
            self.assertNotIn(value, push.stderr)

    def test_clean_branch_and_public_demo(self):
        self.stage("fixture.txt", "https://room-ledger-demo.vercel.app")
        self.git("commit", "-qm", "add public demo")
        tip = self.git("rev-parse", "HEAD").strip()
        self.assertEqual(self.scan("history", tip, self.base).returncode, 0)
