"""Build the small, public study kit from an explicit list of text files."""
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
DEMO = ROOT / 'demo'
OUTPUT = DEMO / 'powerhouse-study-kit.zip'
FILES = (
    DEMO / 'START-HERE.html',
    DEMO / 'biology-academy.html',
    DEMO / 'chemistry-2019-paper-index.html',
    DEMO / 'repair-loop.html',
    ROOT / 'LICENSE',
)


def build():
    # Fixed timestamps, permissions, LF endings and stored entries keep the
    # bytes independent of checkout time, platform and compression library.
    result = BytesIO()
    with ZipFile(result, 'w') as archive:
        for path in FILES:
            entry = ZipInfo(path.name, date_time=(2026, 12, 19, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, path.read_text(encoding='utf-8').encode('utf-8'))
    return result.getvalue()


if __name__ == '__main__':
    OUTPUT.write_bytes(build())
    print(f'Packaged {len(FILES)} files in {OUTPUT.name}')
