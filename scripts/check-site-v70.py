#!/usr/bin/env python3
"""Check the public V70 export and its dependency-free tests, locally or in CI."""
import hashlib
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TESTS = (
    "paper-tally.test.mjs",
    "tally-analysis.test.mjs",
    "december-privacy.test.mjs",
    "paper-offline-cache.test.mjs",
)


def hashes(directory):
    return {
        path.relative_to(directory).as_posix(): hashlib.sha256(path.read_bytes()).hexdigest()
        for path in directory.rglob("*")
        if path.is_file()
    }


def main():
    with tempfile.TemporaryDirectory(prefix="powerhouse-v70-check-") as directory:
        root = Path(directory)
        public = root / "public"
        comparison = root / "comparison"
        for output in (public, comparison):
            subprocess.run(
                [sys.executable, str(ROOT / "scripts/export-site-v70.py"), "--out", str(output)],
                cwd=ROOT, check=True,
            )
        first, second = hashes(public), hashes(comparison)
        if first != second:
            raise SystemExit("The V70 static exports differ")
        print(f"Verified byte-identical V70 exports ({len(first)} public files).", flush=True)

        # The checked-in release is a sparse overlay. Run tests in a full static
        # edition so references to pinned base files, including privacy routes,
        # resolve to the exact verified bytes people receive.
        tests = root / "tests"
        tests.mkdir()
        for filename in TESTS:
            shutil.copyfile(ROOT / "releases/site-v70/tests" / filename, tests / filename)
        subprocess.run(["node", "--test", *[str(tests / name) for name in TESTS]], cwd=root, check=True)


if __name__ == "__main__":
    main()
