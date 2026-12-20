# Review the Powerhouse learning workflow

Powerhouse is a browser-first study tool for Sri Lankan G.C.E. A/L science students. Its central question is whether a learner can answer a new question independently after repairing a mistake.

## A five-minute review with fictional work

1. Download the [offline Physics example](../demo/repair-loop.html) and open it in your browser. Choose a repeated question. A repeat should leave the independent transfer check open.
2. Choose a fresh question and record the outcome. Check which original mistake it closes. A delayed check should still be open.
3. Open the [offline Biology Academy](../demo/biology-academy.html). Answer a structured prompt before opening the marking points. Print the question sheet and check that your typed answer stays out of it.
4. For the full editor, run the local preview below in a disposable browser profile. Log a fictional zero out of three. Cancel a second entry midway, reload and restore the unfinished draft. Check that only the submitted entry appears in the ledger.
5. Export its JSON and restore it in a second clean profile. Verify the two linked checks and the zero. Keep the file private.

## Run the checks

The root historical demo and the maintained application in `hosted-source/` have separate checks. Use Node 22.13 or later and Python 3. Run the repository commands from its root.

```sh
npm ci --prefix qa
npm test
npm run unit --prefix qa
npm run demo --prefix qa
python3 scripts/verify-v22-source.py
python3 scripts/preview-v22.py
```

Stop the preview before starting the automated browser job if you use the same port. The workflow pins its Playwright container. The browser command is `npm run browser --prefix qa`. The original V22 archive check also requires Git history. Its manifest stays immutable. The working change list records the newer source.

The unit runner uses a temporary copy, mocked records and invented test addresses. Private Study Library inputs are optional. Report their tests as skipped when those inputs are absent. Never attach a student's private export, study history, answer key, personal resource link or browser trace containing real work to a public issue.

## What the results mean

- An attempted mark of zero stays zero. Missing scores stay missing. Logged score changes describe those specific attempts. Difficulty, familiarity, timing and marking standards can differ between questions.
- A clean transfer or delayed proof needs an exact source, a different question, full credit and the learner's explicit unaided and fresh declarations. Schedules and date-only historical notes do not establish mastery.
- The paper index distinguishes provisional classifications from checked references. A paper count does not guarantee a matching official marking scheme. Official 2026 work remains protected until July 2027.
- Share-safe mode hides the workbench within the page. Anyone with control of the same unlocked device and browser profile may still access local work. Use a separate browser profile on a shared computer.
- The public edition has no configured Biology journal owner. Keep it that way for demos. A private deployment requires a trusted identity gateway and owner configuration outside the public source. Never trust client-supplied identity headers on an unprotected origin.

## Useful contributions

A strong bug report includes a fictional example, steps to reproduce, expected and observed results, and a regression check that fails before the fix. Particularly useful work includes recovery of older formats, cross-tab changes, keyboard navigation, accessible mobile layouts and source-backed corrections to the paper index. No improvement in student outcomes is claimed from automated tests.
