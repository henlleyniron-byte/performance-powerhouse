# Powerhouse V70 · Public browser edition

This release adds paper marking, late-paper MCQ selection, a first-loss analysis for written answers and clearer retest decisions. It uses fictional records in tests and requires no real marks to explore.

## A two-minute check

1. Open the paper tally and select Questions 41–50. Leave one question unmarked. A partial grid must not generate a final score.
2. Mark eight answers correct, including one guess, and two wrong. Confirm a score of 8/10 and three distinct items for review. The guessed answer counts once in the score and once in follow-up work.
3. Try a written answer with two parts. Award 1/2 and 2/5. The weighted result is 3/7. The first mark lost is in part one and the largest loss is in part two.
4. Leave the editor before submitting. Calculating a result must not create a completed attempt.

Use a clean browser profile for the local exercise. Do not paste real exports into a bug report.

## Reproduce from a clone

Run these commands at the repository root. The exporter uses Python 3.9+ and the standard library. The two tests need Node.js 22.13+.

```sh
node --test releases/site-v70/tests/paper-tally.test.mjs releases/site-v70/tests/tally-analysis.test.mjs
python3 scripts/export-site-v70.py --out ../powerhouse-v70
python3 -m http.server 4174 --bind 127.0.0.1 --directory ../powerhouse-v70
```

Run `python3 scripts/check-site-v70.py` for a dependency-free check. It exports twice, compares the bytes and runs the release tests against the complete export, including pinned base assets. Without a DOM implementation the draft recovery, repair board and confirmation tests report skips.

To include those tests as CI does, run these commands at the repository root.

```sh
npm ci --prefix qa
python3 scripts/check-site-v70.py --with-dom
```

The full check requires the locked LinkeDOM package. It exercises saved drafts, conflicting edits, transfer links and retest dates using fictional records. The rendering tests also read the V70 page sources and the development workbench’s Study Tracker schema and route in a temporary directory outside the exported public files. The check never starts a server or deploys the app.

On Windows substitute `py -3` for `python3` if you use the Python launcher. Open [the local workbench](http://127.0.0.1:4174/). The exporter refuses to overwrite an existing directory. Leave off `--out` to verify the files without writing them.

## How to review the changes

- [Tally and marking calculations](public/powerhouse/paper-tally.js) · [diagnostic tests](tests/tally-analysis.test.mjs)
- [Retest selection](public/powerhouse/repair-board-model.js) · [repair board checks](tests/repair-board.test.cjs)
- [Draft confirmation](public/powerhouse/verification-ui.js) · [restored draft checks](tests/verification-draft-dom.test.mjs)
- [Asset inventory](assets.json) · [exporter](../../scripts/export-site-v70.py)

The inventory selects 154 public browser assets. Unchanged files come from the [pinned development revision](https://github.com/henlleyniron-byte/performance-powerhouse/tree/e79369efaf6b4762d9602145d31fff1c5e778149/hosted-source/public). Changed files live here. The exporter checks the Git object identifier of each asset, including Windows line-ending variants, before writing anything. It can read the pinned revision locally if a later checkout changes a shared file.

## Scope and privacy

This folder contains the public browser changes, relevant page sources and regression tests. The standalone tally cases run directly. Broader DOM and build tests require the corresponding application context. The main [GitHub suite](../../CONTRIBUTING.md#test-v22) covers the independently maintained workbench.

The static export has no account service, private journal, hosted database or cloud recovery. It preserves the public repository's redacted links and omitted third-party downloads. No owner identity, private resource library, deployment configuration or student archive belongs in a public build. The server-side account checks in [the development workbench](../../hosted-source/app/api/powerhouse/route.ts) are maintained independently. Do not point an offline preview at a production API.

A passing synthetic test establishes software behaviour. It cannot establish improvements in a student's examination marks.
