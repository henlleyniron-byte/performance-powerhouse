#!/usr/bin/env python3
"""Assemble the public Powerhouse V70 browser edition in a fresh directory."""
import argparse
import hashlib
import io
import json
import subprocess
import tarfile
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[1]
REVISION = "e79369efaf6b4762d9602145d31fff1c5e778149"
RELEASE = ROOT / "releases/site-v70"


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
        if source not in ("base", "v70"):
            raise ValueError("Unknown asset source")
        root = ROOT / "hosted-source" if source == "base" else RELEASE
        file = root / "public" / path
        if file.is_symlink() or not file.resolve().is_relative_to((root / "public").resolve()):
            raise ValueError(f"Refusing a path outside the public tree: {name}")
        data = match(file.read_bytes(), entry["gitBlob"]) if file.is_file() else None
        if data is None and source == "base":
            if fallback is None:
                fallback = pinned_checkout()
            data = match(fallback.get(name, b""), entry["gitBlob"])
        if data is None:
            raise ValueError(f"Missing or changed V70 asset: {name}")
        verified[path] = data
    if len(verified) != 154 or PurePosixPath("index.html") not in verified:
        raise ValueError("Incomplete V70 browser edition")
    return verified


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, help="New directory for verified static assets")
    args = parser.parse_args()
    files = assemble()
    if args.out is not None:
        # Never reuse an existing folder, even when it appears empty.
        args.out.mkdir(exist_ok=False)
        for relative, data in files.items():
            file = args.out / relative
            file.parent.mkdir(parents=True, exist_ok=True)
            with file.open("xb") as stream:
                stream.write(data)
    print(f"Verified {len(files)} public assets for Powerhouse V70.")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, OSError, subprocess.SubprocessError) as exc:
        raise SystemExit(str(exc)) from exc
