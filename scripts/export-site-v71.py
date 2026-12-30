#!/usr/bin/env python3
"""Assemble the public Powerhouse V71 browser edition in a fresh directory."""
import argparse
import hashlib
import io
import json
import subprocess
import tarfile
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[1]
REVISION = "e79369efaf6b4762d9602145d31fff1c5e778149"
RELEASE = ROOT / "releases/site-v71"

# The current release overrides four suites and adds the marking-hold cases.
# A missing override must not silently select the V70 version of that suite.
V71_SUITES = {
    "core-recovery-confirm-dom.test.mjs", "marking-holds.test.mjs",
    "paper-offline-cache.test.mjs", "rendered-html.test.mjs",
    "verification-draft-dom.test.mjs",
}
INHERITED_SUITES = {
    "attempt-draft-pending-restore.test.mjs", "correction54.test.mjs",
    "december-privacy.test.mjs", "evidence-integrity52.test.mjs",
    "evidence-rules.test.mjs", "legacy-counts55.test.mjs", "paper-tally.test.mjs",
    "planning-v8.test.mjs", "recurring-losses55.test.mjs", "repair-board-dom.test.mjs",
    "repair-board.test.cjs", "retest-feedback.test.mjs", "retest-history53.test.mjs",
    "review-summary.test.cjs", "study-flow.test.mjs", "tally-analysis.test.mjs",
    "timed-check.test.mjs", "verification-integrity.test.mjs",
}


def git_id(data):
    return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()


def match(data, expected):
    if git_id(data) == expected:
        return data
    # Accept a text checkout on Windows only when the canonical bytes match.
    lf = data.replace(b"\r\n", b"\n")
    for candidate in (lf, lf.replace(b"\n", b"\r\n")):
        if git_id(candidate) == expected:
            return candidate
    return None


def asset_path(name):
    path = PurePosixPath(name)
    if (not path.parts or path.is_absolute() or '..' in path.parts
            or str(path) != name or '\\' in name or ':' in name
            or any(p.startswith('.') for p in path.parts)):
        raise ValueError(f"Invalid public asset name {name!r}")
    return path


def pinned_checkout():
    proc = subprocess.run(
        ["git", "archive", "--format=tar", REVISION + ":hosted-source/public"],
        cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=False,
    )
    if proc.returncode:
        raise ValueError("Missing base revision. Run git fetch origin " + REVISION + " and retry.")
    with tarfile.open(fileobj=io.BytesIO(proc.stdout), mode="r:") as archive:
        return {e.name: archive.extractfile(e).read() for e in archive if e.isfile()}


def assemble():
    manifest = json.loads((RELEASE / "assets.json").read_bytes())
    fallback = None
    verified = {}
    for name, entry in manifest.items():
        path = asset_path(name)
        source = entry["source"]
        if source not in ("base", "v70", "v71"):
            raise ValueError("Unknown asset source")
        root = ROOT / "hosted-source" if source == "base" else ROOT / "releases" / ("site-" + source)
        file = root / "public" / path
        if file.is_symlink() or not file.resolve().is_relative_to((root / "public").resolve()):
            raise ValueError(f"Refusing a path outside the public tree: {name}")
        data = match(file.read_bytes(), entry["gitBlob"]) if file.is_file() else None
        if data is None and source == "base":
            if fallback is None:
                fallback = pinned_checkout()
            data = match(fallback.get(name, b""), entry["gitBlob"])
        if data is None:
            raise ValueError(f"Missing or changed V71 asset: {name}")
        verified[path] = data
    if len(verified) != 154 or PurePosixPath("index.html") not in verified:
        raise ValueError("Incomplete V71 browser edition")
    return verified


def suite_files(release):
    folder = release / "tests"
    if release.is_symlink() or folder.is_symlink():
        raise ValueError(f"Unexpected review directory: {folder}")
    files = {}
    for source in sorted(folder.iterdir()):
        if (source.is_symlink() or not source.is_file()
                or not source.name.endswith((".test.mjs", ".test.cjs"))):
            raise ValueError(f"Unexpected review suite: {source.name}")
        files[source.name] = source
    return files


def review_suites(releases):
    current = suite_files(releases / "site-v71")
    selected = {**suite_files(releases / "site-v70"), **current}
    missing = (V71_SUITES - current.keys()) | (INHERITED_SUITES - selected.keys())
    if missing:
        raise ValueError(f"Missing V71 review suites: {', '.join(sorted(missing))}")
    return selected


def review_files(suites):
    """Read the inputs needed by the review tests before creating the destination."""
    verified = {}
    # The tracker isolation test reads these public declarations as text.
    # No database or application environment is opened.
    public_source = ROOT / "hosted-source"
    for name, identity in {
        "db/schema.ts": "ccca45ce75495e9c9548ffaafdf9a1e7b6d6e79e",
        "app/api/study-tracker/route.ts": "3da34229881aacff1b51b6184b86448f27b363b2",
    }.items():
        source = public_source / name
        if (source.is_symlink() or not source.is_file()
                or not source.resolve().is_relative_to(public_source.resolve())):
            raise ValueError(f"Missing or unexpected tracker source: {name}")
        content = match(source.read_bytes(), identity)
        if content is None:
            raise ValueError(f"Missing or changed tracker source: {name}")
        verified[PurePosixPath(name)] = content

    pages = RELEASE / "app"
    if pages.is_symlink() or not pages.is_dir():
        raise ValueError("Missing or unexpected page directory: app")
    for source in sorted(pages.iterdir()):
        if source.is_symlink() or not source.is_file() or source.suffix != ".tsx":
            raise ValueError(f"Unexpected page source: {source.name}")
        verified[PurePosixPath("app", source.name)] = source.read_bytes()
    # rendered-html.test.mjs reads both files directly.
    for name in ("app/layout.tsx", "app/page.tsx"):
        if PurePosixPath(name) not in verified:
            raise ValueError(f"Missing page source: {name}")

    for name, source in suites.items():
        verified[PurePosixPath("tests", name)] = source.read_bytes()
    return verified


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, help="New directory for verified static assets")
    parser.add_argument("--with-checks", action="store_true", help="Use a public subfolder alongside the review tests and page sources")
    args = parser.parse_args()
    if args.with_checks and args.out is None:
        parser.error("--with-checks needs --out")
    suites = review_suites(ROOT / "releases") if args.with_checks else {}
    files = assemble()
    if args.with_checks:
        review = review_files(suites)
        files_to_write = {PurePosixPath("public") / path: data for path, data in files.items()}
        files_to_write.update(review)
    else:
        files_to_write = files
    if args.out is not None:
        # Never reuse an existing folder, even when it appears empty.
        args.out.mkdir(exist_ok=False)
        for relative, data in files_to_write.items():
            file = args.out / relative
            file.parent.mkdir(parents=True, exist_ok=True)
            with file.open("xb") as stream:
                stream.write(data)
        if args.with_checks:
            print(f"Included {len(suites)} test files for review.")
    print(f"Verified {len(files)} public assets for Powerhouse V71.")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, OSError, subprocess.SubprocessError) as exc:
        raise SystemExit(str(exc)) from exc
