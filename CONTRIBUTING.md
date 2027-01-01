# Contributing

Thank you for considering a contribution to Performance Powerhouse.

## Good contribution targets

- Reproducible bugs
- Accessibility and mobile usability
- Privacy / share-safe behaviour
- Data-export / migration reliability
- Documentation clarity
- Small improvements that strengthen the Attempt → Mark → Diagnose → Repair → Reattempt → Transfer → Retest loop

## Please avoid

- Adding large resource libraries or copyrighted exam-question dumps
- Turning the project into a general productivity dashboard
- Adding server-side collection of student records without an explicit privacy design
- Committing credentials, personal study records, financial documents or private communications

## Development

The Python command examples below use `python3`. In Windows PowerShell, replace it with `py -3` when the Python launcher is installed, or with `python` when that command runs Python 3. Node.js and npm commands stay the same.

For the current V22 browser app, start the local server from the repo root:

```sh
python3 scripts/preview-v22.py
```

Visit the URL printed in the terminal. The preview serves V22’s public assets at their original paths. It serves the community page from `hosted-source/public/community-share.html`. The [source guide](docs/V22_SOURCE.md) distinguishes the original import from later changes, including Biology Academy. Run the legacy root app separately with `python3 -m http.server --bind 127.0.0.1 8080`.

The two downloadable HTML files in `demo/` are generated from the Community Share and Biology Academy pages. After editing either page, its styles or its scripts, run `npm run demo --prefix qa` with QA dependencies installed and commit the regenerated files.

### Check links in the public copy

Open `/resource-desk/` on the local preview. Catalogue entries keep their descriptions and credits when a source is omitted. Select **With source links only** to hide those entries. Try a subject filter, then reset the filters. Focus should return to Search. The link count describes the catalogue, without checking a third-party site's availability.

On `/practical-lab/`, the interactive clinic and public catalogue are local. The earlier PDFs are listed for reference. Keep redacted addresses out of clickable links and never add private URLs to a report or test fixture.

Check both light and dark themes. Open **Show teacher-check queue** with Enter and tab past its download link. The table should have a visible focus outline. Use Page Down to reach later questions, then Tab to leave the table. Check that the subject and purpose labels are readable on the cards, including after resetting a search with no results.

Run `npm run browser --prefix qa -- resource-availability.spec.mjs accessibility.spec.mjs offline-workbench.spec.mjs --workers=1` after the QA setup below. The tests compare the public destinations locally and leave third-party links unopened. The offline test stops its own server before opening both Resource Desk URLs. Cache the directory directly because some hosts redirect `index.html` and browsers can reject a redirected response on an offline navigation.

### Check Practical Lab sharing

In a disposable browser profile, open `/practical-lab/?activity=phy-042` on the local preview. Write a fictional response and save the draft. Turn on **Share-safe view** and reload. The same public question should open without progress, draft fields or backup controls. Choose **Return to private view** to see the saved draft again.

After QA setup, run `npm run browser --prefix qa -- practical-lab-sharing.spec.mjs offline-workbench.spec.mjs --workers=1`. These checks use synthetic data. They cover a second tab, delayed file reads, stale form events and navigation after the preview server stops. Keep real backups and browser traces with personal data out of reports.

### Test V22

Use Node.js 22.13 or newer and Python 3. Install test dependencies in the QA directory:

```sh
npm ci --prefix qa
python3 scripts/verify-v22-source.py
python3 scripts/verify-v22-source.py --archive
npm test
npm run unit --prefix qa
```

The V22 test command runs the CommonJS and ES module suites, including the DOM tests. It copies the manifest-listed files to a temporary directory and supplies a fictional, allowed-host URL in two positive test fixtures whose original links were redacted. The tests parse the URL locally. Some corpus tests require private resources and report a skip in a public clone.

To run the real-browser checks:

```sh
cd qa
npx playwright install chromium webkit
npm run browser
```

On a minimal Linux machine, use `npx playwright install --with-deps chromium webkit`. The suite starts its own loopback preview on port 4174 and uses disposable browser profiles and fictional records.

To measure retest selection and backup validation on a synthetic history of 5,000 attempts and 10,000 retests, run `npm run bench:evidence --prefix qa`. It checks the selected result and reports the median and range of seven runs on your machine. To compare two revisions, save the earlier `hosted-source/public/evidence-rules.js` as a local file and pass its absolute path after `--`.

### Build the hosted app

From the repository root on Linux, run:

```sh
cd hosted-source
npm run install:ci
npm run build
./node_modules/.bin/tsc --noEmit
npm run lint
python3 ../scripts/verify-v22-source.py --checkout
```

The build validates the Worker entry point and Site manifest. The checkout verifier checks source bytes and executable flags while excluding Git-ignored build products and dependencies. Both the clean-copy and checkout checks reject any of the seven deliberately omitted files. When editing a source file, update its entry in `docs/V22_WORKING_CHANGES.json` with the new SHA-256 and Git mode. Keep the original import manifest intact.

Before a pull request, please check:

1. Main navigation still works.
2. A new attempt can be logged.
3. Repair and retest stages behave correctly.
4. Share-safe mode does not expose private performance values.
5. No browser-console errors are introduced.
6. Relative assets resolve correctly.

## AI-assisted contributions

AI-assisted code is welcome. Contributors remain responsible for reviewing, testing and understanding what they submit. Please disclose substantial AI-generated changes in the pull-request description when useful for review.
