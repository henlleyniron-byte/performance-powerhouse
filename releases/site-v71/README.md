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

Use a fresh destination. For the DOM cases set DOM_QA_PACKAGE to the absolute path to the LinkeDOM ESM entry point on your machine. Missing dependencies cause explicit skips.

```sh
python3 scripts/export-site-v71.py --with-checks --out ../powerhouse-v71-checks
cd ../powerhouse-v71-checks
node --test tests/*.test.mjs
```

The checks cover page metadata, delayed retests, stale snapshots, service worker integrity and earlier verification records. To review account-bound writes, see the matching [Worker route](../../hosted-source/app/api/powerhouse/route.ts) and [request tests](../../hosted-source/tests/request-security.test.mjs) in the maintained workbench.

The static export contains no live account, journal database or cloud recovery service. Keep real study libraries and recovery files private. Report a defect with made-up data and a short reproduction.

## Check a shared Practical Lab question

Export with checks as above. With the QA dependencies installed, run the following inside the exported review directory. Use the path to your own clone in the first line.

```sh
qa=../performance-powerhouse/qa
DOM_QA_PACKAGE="$(cd "$qa" && node -p "require.resolve('linkedom')")" node --test tests/practical-lab-sharing.test.mjs tests/paper-offline-cache.test.mjs
```

For a manual check, serve the exported `public` directory on loopback. Use a disposable profile and a fictional answer. Open `/practical-lab/?activity=phy-042`, save a draft, close the activity and choose **Share-safe view**. Open the question again. The prompt and study guidance should work without showing the answer form. Copy the activity’s clinic link and check that it includes `share=1`. Return to private view and check that your saved draft is still there.

To check an existing installation, allow the new worker to finish installing while online, close the old tabs, then reopen the shared question offline. Check that the catalog opens and private progress stays hidden. External handbook links still require a connection.
