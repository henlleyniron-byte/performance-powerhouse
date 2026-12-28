#!/usr/bin/env python3
"""Test the verified V70 export. Pass --with-dom after npm ci --prefix qa."""
import argparse
import hashlib
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RELEASE = ROOT / "releases/site-v70"
REQUIRED = {
    "paper-tally.test.mjs", "tally-analysis.test.mjs", "december-privacy.test.mjs",
    "paper-offline-cache.test.mjs", "verification-integrity.test.mjs", "repair-board.test.cjs",
    # Resolving LinkeDOM alone cannot detect a missing recovery or privacy suite.
    "attempt-draft-pending-restore.test.mjs", "core-recovery-confirm-dom.test.mjs",
    "repair-board-dom.test.mjs", "verification-draft-dom.test.mjs",
}


def hashes(directory):
    return {
        path.relative_to(directory).as_posix(): hashlib.sha256(path.read_bytes()).hexdigest()
        for path in directory.rglob("*")
        if path.is_file()
    }


def test_export(root, with_dom):
    # The release is a sparse overlay. Test the exported public/ directory
    # unchanged. rendered-html also reads two V70 page sources and inspects
    # the companion Study Tracker's schema and route outside the public tree.
    for source, name in (
        (RELEASE, "app/layout.tsx"),
        (RELEASE, "app/page.tsx"),
        (ROOT / "hosted-source", "db/schema.ts"),
        (ROOT / "hosted-source", "app/api/study-tracker/route.ts"),
    ):
        target = root / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source / name, target)

    tests = sorted((RELEASE / "tests").glob("*.test.[cm]js"))
    missing = REQUIRED.difference(test.name for test in tests)
    if missing:
        raise SystemExit("Missing V70 tests: " + ", ".join(sorted(missing)))
    (root / "tests").mkdir()
    for test in tests:
        shutil.copyfile(test, root / "tests" / test.name)

    env = os.environ.copy()
    if with_dom:
        # Resolve the bundled DOM implementation from QA's locked dependency.
        # A missing package must fail CI instead of silently skipping DOM tests.
        env["DOM_QA_PACKAGE"] = subprocess.check_output(
            ["node", "--input-type=module", "-e",
             "import {fileURLToPath} from 'node:url'; "
             "console.log(fileURLToPath(import.meta.resolve('linkedom/worker')))"],
            cwd=ROOT / "qa", text=True,
        ).strip()
    subprocess.run(["node", "--test", *[f"tests/{t.name}" for t in tests]],
                   cwd=root, env=env, check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--with-dom", action="store_true", help="Require QA's LinkeDOM package")
    args = parser.parse_args()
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

        test_export(root, args.with_dom)


if __name__ == "__main__":
    main()
