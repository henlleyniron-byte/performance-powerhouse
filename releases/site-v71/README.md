# Powerhouse V71 · Practice and Recall

## What to check

Hold a disputed marking key on one question. Its practice suggestions should pause until the marking source is reviewed. A second question on the same topic should still appear when due. Without readable evidence the interface pauses its recommendations and avoids reporting an invented zero. Opening the review focuses the source field.

An older tab must keep drafts when another tab saves a verification checkpoint. The recovery comparison checks the exact selected snapshot and the signed-in account. If a V70 tab is still open, preserve unfinished work and export your local copy in private before reloading and comparing with the cloud copy.

## Run locally

From a full repository clone, run the following with Node.js 22.13+ and Python 3.9+. The four direct cases use synthetic records. The exporter checks all 154 public assets and refuses to overwrite a directory.

```sh
node --test releases/site-v71/tests/marking-holds.test.mjs
python3 scripts/export-site-v71.py --out ../powerhouse-v71
python3 -m http.server 4174 --bind 127.0.0.1 --directory ../powerhouse-v71
```

Open [the local practice desk](http://127.0.0.1:4174/) in a clean profile. For a Windows Python launcher use `py -3`. To inspect the asset list without writing, run the exporter without options.

The [asset list](assets.json) pins files from this folder, [the V70 release](../site-v70/), and the [original public workbench](https://github.com/henlleyniron-byte/performance-powerhouse/tree/e79369efaf6b4762d9602145d31fff1c5e778149/hosted-source/public). The exporter checks Git blob IDs and accepts Windows line endings only after matching those IDs.

## Review the regression cases

The review export uses V71 tests in preference to V70 files with the same name. It also includes the earlier tests for saved drafts, repairs, privacy and retests. The plain export above still contains only the site.

From the repository root, install the locked QA dependencies and use a fresh destination. Run Node's test discovery without a filename filter so it includes both CommonJS and ES modules.

```sh
npm ci --prefix qa
python3 scripts/test_export_site_v71.py
python3 scripts/export-site-v71.py --with-checks --out ../powerhouse-v71-checks
export DOM_QA_PACKAGE="$PWD/qa/node_modules/linkedom/worker.js"
cd ../powerhouse-v71-checks
node --test
```

In PowerShell, replace the `export` line with `$env:DOM_QA_PACKAGE = (Resolve-Path qa/node_modules/linkedom/worker.js).Path`. Without this variable, Node skips the DOM cases. Expect 23 test files and 207 tests with **zero failures and zero skips** on this revision.

If the exporter reports a missing test, page or tracker declaration, check that the source files come from the same checkout. The exporter reads the review inputs before creating the destination, so you can correct an input error and repeat the command with the same unused path. A disk error during writing can leave a partial export. In that case, keep the folder for inspection and choose a new path.

The checks cover page metadata, delayed retests, stale snapshots, service worker integrity and earlier verification records. To review account-bound writes, see the matching [Worker route](../../hosted-source/app/api/powerhouse/route.ts) and [request tests](../../hosted-source/tests/request-security.test.mjs) in the maintained workbench.

The static export contains no live account, journal database or cloud recovery service. Keep real study libraries and recovery files private. Report a defect with made-up data and a short reproduction.
