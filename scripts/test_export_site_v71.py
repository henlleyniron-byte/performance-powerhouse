"""Exercise the V71 review export using only public release inputs."""
import hashlib
import runpy
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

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


class ReviewInputs(unittest.TestCase):
    """Exercise the real review inputs with a single synthetic public asset."""

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        self.out = root / "review"
        self.pages = root / "releases/site-v71/app"
        self.route = root / "hosted-source/app/api/study-tracker/route.ts"
        for name in ("site-v70/tests", "site-v71/tests", "site-v71/app"):
            shutil.copytree(RELEASES / name, root / "releases" / name, symlinks=True)
        for name in ("db/schema.ts", "app/api/study-tracker/route.ts"):
            target = root / "hosted-source" / name
            target.parent.mkdir(parents=True)
            shutil.copyfile(EXPORT.parents[1] / "hosted-source" / name, target)

        self.export = runpy.run_path(str(EXPORT))["main"]
        # Keep the checkout read-only. The full asset comparison runs above.
        self.export.__globals__.update(
            ROOT=root, RELEASE=self.pages.parent,
            assemble=lambda: {Path("index.html"): b"example"},
        )

    def run_export(self, *options):
        args = [str(EXPORT), "--out", str(self.out), *options]
        # Only the full export above should report an asset count to contributors.
        with patch.object(sys, "argv", args), patch("builtins.print"):
            self.export()

    def test_fixing_tracker_source_allows_retry_at_the_same_path(self):
        original = self.route.read_bytes()
        self.route.write_bytes(b"changed example")
        with self.assertRaisesRegex(ValueError, "route.ts"):
            self.run_export("--with-checks")
        self.assertFalse(self.out.exists())
        self.route.write_bytes(original)
        self.run_export("--with-checks")
        self.assertEqual((self.out / "app/api/study-tracker/route.ts").read_bytes(), original)

    def test_missing_home_page_blocks_only_review_exports(self):
        (self.pages / "page.tsx").rename(self.pages.parent / "absent.tsx")
        with self.assertRaisesRegex(ValueError, "page.tsx"):
            self.run_export("--with-checks")
        self.assertFalse(self.out.exists())
        self.run_export()
        self.assertEqual((self.out / "index.html").read_bytes(), b"example")
        self.assertFalse((self.out / "tests").exists())

    def test_unexpected_page_input_leaves_no_destination(self):
        (self.pages / "notes.txt").write_bytes(b"example")
        with self.assertRaisesRegex(ValueError, "notes.txt"):
            self.run_export("--with-checks")
        self.assertFalse(self.out.exists())


if __name__ == "__main__":
    unittest.main()
