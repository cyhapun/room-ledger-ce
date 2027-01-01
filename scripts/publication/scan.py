#!/usr/bin/env python3
"""Check the staged index or unpublished Git history without printing findings."""
import os
from pathlib import Path
import re
import subprocess
import sys


RULES = {
    "private key": rb"-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|AGE-SECRET-KEY-1[A-Z0-9]{40,}",
    "provider credential": rb"(?:gh[pousr]_[A-Za-z0-9]{32,}|github_pat_[A-Za-z0-9_]{40,}|AIza[A-Za-z0-9_-]{35}|xox[baprs]-[A-Za-z0-9-]{20,}|AKIA[A-Z0-9]{16}|ya29\.[A-Za-z0-9_-]{25,})",
    "Vercel resource identifier": rb"\b(?:prj|team|dpl)_[A-Za-z0-9]{16,}\b",
    "unapproved Vercel hostname": rb"(?i)(?<![a-z0-9.-])(?!room-ledger-demo\.)[a-z0-9.-]+\.vercel\.app\b",
    "Neon endpoint": rb"\b[a-z0-9-]+\.neon\.tech\b",
    "local home path": rb"/" rb"Users/[^/\s]+/",
}
FORBIDDEN = re.compile(
    rb"(?:^|/)(?:\.data|\.vercel|\.aws|\.ssh)(?:/|$)|"
    rb"(?:^|/)\.env(?:\.[^/]+)?$|"
    rb"\.(?:age|agekey|dump|rlbak|sqlite3?|bak|pem|key|p12|pfx|sql\.gz)$",
    re.I,
)
OID = re.compile(r"(?:[0-9a-f]{40}|[0-9a-f]{64})")


def git(*args):
    return subprocess.check_output(["git", *args], stderr=subprocess.PIPE)


class Scanner:
    def __init__(self):
        self.rules = {name: re.compile(pattern) for name, pattern in RULES.items()}
        if private := os.environ.get("ROOM_LEDGER_LOCAL_PATTERNS"):
            file = Path(private).expanduser().resolve()
            root = Path(os.fsdecode(git("rev-parse", "--show-toplevel").strip())).resolve()
            if file.is_relative_to(root):
                raise ValueError("Local pattern file must reside outside the repository")
            patterns = [line for line in file.read_bytes().splitlines() if line.strip()]
            if patterns:
                self.rules["local private value"] = re.compile(
                    b"|".join(re.escape(line) for line in patterns), re.I
                )
        self.findings = set()
        self.seen_blobs = set()

    def content(self, data):
        for name, rule in self.rules.items():
            if rule.search(data):
                self.findings.add(name)

    def entry(self, path, oid):
        if FORBIDDEN.search(path) and path.rsplit(b"/", 1)[-1] != b".env.example":
            self.findings.add("restricted path")
        self.content(path)
        if oid not in self.seen_blobs:
            self.seen_blobs.add(oid)
            self.content(git("cat-file", "blob", oid))

    def staged(self):
        paths = git("diff", "--cached", "--name-only", "--no-renames", "--diff-filter=ACMT", "-z").split(b"\0")
        for path in filter(None, paths):
            info = git("ls-files", "--stage", "-z", "--", ":(literal)" + os.fsdecode(path))
            meta = info.split(b"\t", 1)[0].split()
            if len(meta) != 3 or meta[2] != b"0":
                raise ValueError("Unexpected staged entry")
            if meta[0] == b"160000":
                self.findings.add("unreviewed submodule")
            else:
                self.entry(path, os.fsdecode(meta[1]))

    def history(self, tip, base=None):
        if not OID.fullmatch(tip) or (base and not OID.fullmatch(base)):
            raise ValueError("Expected resolved Git object IDs")
        obj = tip
        while git("cat-file", "-t", obj).strip() == b"tag":
            raw = git("cat-file", "tag", obj)
            self.content(raw.partition(b"\n\n")[2])
            obj = raw.splitlines()[0].split()[1].decode()
        if git("cat-file", "-t", obj).strip() != b"commit":
            raise ValueError("Expected a commit")
        args = [obj, "^" + base] if base else [obj]
        for line in git("rev-list", *args).splitlines():
            commit = line.decode()
            self.content(git("show", "-s", "--format=%B", commit))
            for record in git("ls-tree", "-rz", commit).split(b"\0"):
                if record:
                    meta, path = record.split(b"\t", 1)
                    _, kind, oid = meta.split()
                    if kind == b"blob":
                        self.entry(path, oid.decode())
                    elif kind == b"commit":
                        self.findings.add("unreviewed submodule")

    def push(self, updates):
        for update in updates:
            _, tip, ref, base = update.split()
            self.content(ref.encode())
            if set(tip) != {"0"}:
                self.history(tip, None if set(base) == {"0"} else base)


def main():
    try:
        scanner = Scanner()
        args = sys.argv[1:]
        if args == ["staged"]:
            scanner.staged()
        elif len(args) == 2 and args[0] == "message":
            scanner.content(Path(args[1]).read_bytes())
        elif args == ["push"]:
            scanner.push(sys.stdin)
        elif len(args) in (2, 3) and args[0] == "history":
            scanner.history(*args[1:])
        else:
            raise ValueError("Invalid arguments")
    except (OSError, ValueError, re.error, subprocess.CalledProcessError):
        print("Publication check could not complete.", file=sys.stderr)
        return 2
    if scanner.findings:
        for name in sorted(scanner.findings):
            print(f"Publication check blocked: {name}.", file=sys.stderr)
        return 1
    print("Publication check passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
