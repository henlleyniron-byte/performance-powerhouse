"""Exercise the V71 review export using only public release inputs."""
import hashlib
import runpy
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

EXPORT = Path(__file__).with_name("export-site-v71.py").resolve()
RELEASES = EXPORT.parents[1] / "releases"


def inventory(folder):
    return {p.relative_to(folder): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in folder.rglob("*") if p.is_file()}


class ReviewExport(unittest.TestCase):
    def test_review_adds_the_complete_suite_without_changing_the_site(self):
        with tempfile.TemporaryDirectory() as tmp:
            site, review = Path(tmp) / "site", Path(tmp) / "review"
            cmd = [sys.executable, str(EXPORT), "--out"]
            subprocess.run([*cmd, site], check=True)
            subprocess.run([*cmd, review, "--with-checks"], check=True)
            self.assertEqual(inventory(site), inventory(review / "public"))
            self.assertFalse((site / "tests").exists())

            expected = inventory(RELEASES / "site-v70/tests")
            expected.update(inventory(RELEASES / "site-v71/tests"))
            self.assertEqual(expected, inventory(review / "tests"))

    def test_missing_suite_cannot_silently_reduce_coverage(self):
        select = runpy.run_path(str(EXPORT))["review_suites"]
        cases = (("site-v71", "verification-draft-dom.test.mjs"),
                 ("site-v71", "marking-holds.test.mjs"),
                 ("site-v70", "repair-board.test.cjs"))
        for release, name in cases:
            with self.subTest(missing=name), tempfile.TemporaryDirectory() as tmp:
                releases = Path(tmp)
                for version in ("site-v70", "site-v71"):
                    ignore = shutil.ignore_patterns(name) if version == release else None
                    shutil.copytree(RELEASES / version / "tests", releases / version / "tests",
                                    ignore=ignore, symlinks=True)
                with self.assertRaisesRegex(ValueError, name):
                    select(releases)


if __name__ == "__main__":
    unittest.main()
