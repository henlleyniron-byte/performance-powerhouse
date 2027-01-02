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

## Check an attempt draft download

Run `node --test tests/attempt-draft-download.test.mjs` in the checks folder above.
These cases use fictional records and need no DOM package.

Leave a fictional attempt unsubmitted in a disposable profile. In **Attempts**,
export its draft. Check the file in Downloads before replacing the draft.
If the link click is cancelled or throws, expect a retry message and the
usual replacement warning. The page cannot detect cancellation in the
system Save dialogue. A draft awaiting marking still needs confirmation
even after a download request.

## Check Study Library recovery

Use a disposable profile with a fictional source file. Keep your original JSON until you have opened the download in a second private profile. A practice draft needs its own export.

1. Open Study Library, import the file, and save a browser copy. Leave the recovery page unvisited.
2. After the offline installation finishes, stop the local server. On the same origin, open `/study-library/recovery.html` in a separate unshared tab and export the saved JSON. Adding `?share=1` should disable recovery.
3. Restore the normal export and the recovery export separately. Both should preserve the fields. If the new worker is waiting for an older tab, first export unfinished work, reconnect, close those tabs and let the update activate.

The file picker accepts up to 16,000,000 UTF-8 bytes. Both downloads remove indentation when it alone would make a library too large. A number written as `1e6` may grow to `1000000` on export. If a compact file still exceeds the limit, browsers with [JSON.rawJSON](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/rawJSON) can shorten numeric spellings without changing their values.

If you see **Study Library cannot reopen it**, keep the original file and the saved browser copy. Both buttons still request a full download. The warning means that download is over the import limit. Do not clear browser storage or replace the original with that download.

After installing the repository’s QA dependencies, run these checks from the repository root. The first tests exercise both download buttons with synthetic multilingual data. The worker checks verify which public files the browser requests during installation.

```sh
python3 scripts/export-site-v71.py --with-checks --out ../v71-library-checks
export DOM_QA_PACKAGE="$(cd qa && node -p "require.resolve('linkedom')")"
cd ../v71-library-checks
node --test tests/library-export-size.test.mjs tests/library-practice-draft.test.mjs tests/paper-offline-cache.test.mjs
```

### Check a previously visited recovery page

A returning learner can have an older copy of the recovery script in the
HTTP cache. Test an actual upgrade using a disposable browser profile,
fictional data and the same loopback origin for both versions.

1. In the old version, save a library close to the 16,000,000-byte limit.
   Visit recovery online. Leave the browser cache intact.
2. Install the new worker. Export any open practice draft before closing
   old tabs. A library backup and a practice draft are separate downloads.
3. After activation, try recovery with the server stopped. Repeat online
   in a separate disposable profile. A compact input at exactly the limit
   must still fit the picker after either export.
4. Restore each downloaded library and its matching draft. A mark of zero
   should read 0, a blank total should stay empty and no mark should be
   recorded. A file one byte above the limit must still be refused.

If recovery cannot open offline, reconnect on the same origin. Keep browser
data and the original private JSON until a second import succeeds.

### Check a private practice draft

Enter a mark of zero and an answer in Sinhala or Tamil. Export the draft. In a second private tab, import **the same source library** and restore the draft. Check the prompt, answer, mark and retest intervals before clearing the first tab.

Drafts keep their existing limit of 100,000 UTF-16 code units of JSON. The picker allows up to 300,000 bytes before decoding so multilingual text can fit. Files above 100,000 bytes need this version to reopen. If even compact JSON exceeds the text limit, the full download is for manual recovery. Keep the tab open and save a private worksheet as well. The unsaved-work warning stays active.

### Check a corrected mark

In a disposable profile, mark a fictional answer 2/4 and prepare a repair
prompt. Change the earned mark to 0. The old prompt should disappear and
the marking box should clear. A worksheet should say **DRAFT / PLAN** and
show **0/4**. Export the draft, clear it and restore the download. Check
the zero and the unticked box before reviewing the answer and confirming
the mark again. The new prompt should use 0/4.

Changing the answer, available marks or marking source also clears the
marking declaration. A different source requires a fresh source check.
Withdrawing the attempt declaration withdraws the marking too. Changing
a planned retest interval alone keeps the mark. Earlier exports keep
their old declarations, so review them before relying on them.

To test withdrawal with the keyboard, clear the first retest interval.
Focus the marking box and press Space. It should stay unchecked and
the old prompt should disappear. Press Space again. The interval error
should appear and the box should stay unchecked. Enter a valid interval
and confirm the mark again. The error should clear.

If a draft download cannot start, keep the tab open. **Clear practice
draft** should still ask before discarding an unsaved edit. Cancel that
prompt and retry the export. Check the downloaded file before clearing.
The browser can accept a request even if you later cancel the Save dialog.

Clear one retest day and enter zero in the other. Choose **Hide private
material**, then **Show private material**. The cleared field should stay
empty and the other should still show zero. Export should report an
interval error. Enter 1 and 90 days, export again and check that the
JSON contains those two numbers in order.

### Test the Study Library in a real browser

From the repository root, use the locked QA packages and the V71 browser
suite. Skip the installation steps if these versions are already available.
Use a full clone so the exporter can read its pinned base commit.

```sh
npm ci --prefix qa --ignore-scripts --no-audit --no-fund
(cd qa && npx playwright install chromium webkit)
npm run browser:v71 --prefix qa
```

On Linux, WebKit also needs the [Playwright system dependencies](https://playwright.dev/docs/browsers#install-system-dependencies).
If the host check fails, record that as a launch failure. A Chromium run
alone leaves the WebKit cases unverified.

The suite serves the verified V71 files in memory on `127.0.0.1:4175`.
It runs eight scenarios on desktop Chromium, an emulated Pixel 7 and desktop
WebKit. To run just the removal check on Chromium, append
`-- --project=desktop-chromium -g "aborted replacement"` to the last command.

- After a successful write request, the test aborts the transaction for
  the second fictional file. Opening the removal prompt and accepting
  its default must preserve both the earlier saved revision and the import.
- A second tab saves another revision while the first tab is deciding.
  Confirming the old decision must leave the new revision available after reload.
- An open draft blocks a replacement library. After exporting and clearing
  that draft, choose the same library file again. Its prompts should load.
- A temporary file read error interrupts a draft restore. Choose the same
  download again. Its zero mark and blank total should return.
- Correct a marked 2/4 to 0/4. Check the draft download, worksheet and
  restored prompt as described above. To isolate this scenario, run
  `npm run browser:v71 --prefix qa -- correct-mark.spec.mjs` from the root.
- Leave one retest day blank and enter zero for another. Switch to shared
  mode and back. Each edit must survive with its original meaning.
- Cancel the draft download link before it opens. The discard warning must
  remain until the next successful request.
- On the separate recovery page, cancel a saved library link. The retry
  message should leave the button focused. Press Space, then compare the
  downloaded JSON with the fictional library and check the saved revision.
  Run this case alone with
  `npm run browser:v71 --prefix qa -- -g "cancelled recovery"`.

To check the file pickers manually, use a disposable profile and the same
file path for both selections. The picker clears its selection once it
takes the file. Check the status message to see whether the import
succeeded. Keep your original JSON and verify your draft download against
its source library before clearing any work.

These checks use disposable browser profiles with service workers blocked.
They exercise local storage and focus behaviour. Check offline upgrades
separately. The existing `npm run browser --prefix qa` command still targets V22.

### Keep the right library when a save fails

**Export private file** saves the library currently open in the tab. It can
differ from the copy stored on this browser. Keep the original JSON and
export a practice draft separately before closing tabs or installing an update.

1. With fictional sources, save A, then import B. If B cannot be saved,
   leave it open. Export B privately. In another private tab, use recovery
   to download the saved copy of A. Verify both in disposable profiles.
2. Open **Remove saved browser copy**. The confirmation distinguishes the
   earlier saved copy from a separate import without displaying private
   titles. Enter keeps the saved copy. Escape also cancels. Only the separate
   **Remove saved copy** action asks storage to remove it.
3. If another tab saved C in the meantime, the original confirmation must
   leave C alone. Reopen the saved copy in a private tab before deciding again.
   Removal leaves current work and attempt logs in place.

A download request cannot confirm that you chose Save in the browser.
If you cancelled the Save dialog or cannot find the file, keep the saved
copy and request another download. Check the file before removing anything.

After an upgrade, old tabs may still be running earlier controls. Export
work first and close all tabs on this origin, including shared recovery.
Reopen online so that the waiting update can activate. Verify the new
controls with a fictional file before handling any important copy.

### Check links while sharing

In Study Library, select **Hide private material**. Copy the **Repairs**
link and open **Explore tools**. Search for **Private practice desk**.
Both link addresses should include `share=1`. Repairs should retain
`#repairs` and the desk should retain `view=practice`. Check a new tab
with fictional data before sharing your screen.

Choose **Show private material** to restore the original links.
The test in `tests/library-shared-navigation.test.mjs` runs from the
export with `DOM_QA_PACKAGE` set as above.

### Hide the library during a slow operation

With a fictional library, enter an answer and a mark of zero. Start saving
the library, then select **Hide private material** while the save is pending.
The title, answer and snapshot date should disappear immediately. Saving
continues in the background. **Show private material** reveals the result
once. Showing early must leave file actions locked until the operation ends.
Check that the answer and zero return and the draft still needs exporting.
A library save only saves sources.

To reproduce slow reads and failures without real files, run these tests in
the exported directory with `DOM_QA_PACKAGE` set as above.

```sh
node --test tests/library-practice-draft.test.mjs tests/paper-offline-cache.test.mjs
```

### Check a partial offline update

A host can serve the new page while still returning the old script with HTTP
200. That combination can disable Hide while a saved library is loading.
The worker checks the contents of both Study Library pages, both control
scripts and the stylesheet during installation and after a cache miss.
Only HTML pages may follow same-origin redirects.

Use a disposable profile and an older export with a different script
(such as `7ee50db`). Serve it locally without HTML redirects. Register
`/sw.js` from the root and save a fictional library. Keep a tab open.
Serve the new build at the same origin, except for the older
`study-library/app.js`. Request an update in the browser console with
`await (await navigator.serviceWorker.ready).update()`.

The installation should fail. Stop the server and reopen the old library
offline. Check that the saved copy still loads. Restore the complete new
build, request an update and close every controlled tab. Reopen offline
and try Hide while another tab holds a library transaction open.

Repeat with the previous `powerhouse/verification-ui.js` (for example,
from `b32fb9a`). An incomplete install must leave the earlier worker
active. After a complete upgrade, select a fictional invalid JSON file
and then a different file larger than 1,000,000 bytes. Export the selected
original. Check that the download matches the second file byte for byte,
including offline. Neither file should replace the saved ledger.

After editing a pinned file, including the verification script or
Command Centre page, update its LF and CRLF SHA-256
values in `public/sw.js`. Change the shell cache version and refresh the
affected Git blob IDs in `assets.json`. Run the export checks above. The
worker tests compute both hashes from the exported files. For a first
installation without an older worker, reconnect to a consistent build
before relying on offline access.

### Check the Command Centre share view

Use a disposable profile and fictional data. Open
`/al-performance-command-centre.html`, save a unique daily note and type a
second note without saving. Toggle Share-safe. Check that the name and first
note are absent from the page text and that the inputs have left the document.
Return to the private dashboard and check that the second note is still there.

Open `/al-performance-command-centre.html?log=1&share=0&share=1#daily`.
Only the public view should load. No storage reads, attempt editor or welcome
dialog should appear. With the updated worker in control, repeat offline at
both the HTML address and `/al-performance-command-centre?share=1`. A stale
page must fail the integrity check, including after a cache miss. An older
worker or an uncontrolled host still needs to be updated.

Run `node --test tests/command-share.test.mjs tests/paper-offline-cache.test.mjs`
with `DOM_QA_PACKAGE` set as above.
