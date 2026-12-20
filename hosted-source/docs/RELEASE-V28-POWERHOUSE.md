# Performance Powerhouse V28 — local candidate notes

This note records the Powerhouse identity and Practical Mastery Clinic work in the isolated V28 candidate. It is not a publication receipt or a deployment approval.

## Source and scope

- V27 source baseline: `main` at `a6cfb6d5c29e7db0a7d64b06f8baafdcf611a510`.
- The visible release labels now identify V28 in the home-page title and header, Powerhouse PWA name, and package display name. Existing V27 feature behavior and historical storage namespaces are retained.
- The Clinic update is adapted from the reviewed R56 candidate. Its three scoped paths are `public/practical-lab/clinic/index.html`, `public/practical-lab/clinic/app.js`, and `tests/practical-v5-ui.test.mjs`.

## Clinic records and Share-safe behavior

Clinic progress continues to use the existing `performance_powerhouse_practical_clinic_v32` namespace as its legacy source. The isolated checkpoint, originals index, and write-claim keys are separate records handled by the existing `TrinityStore`; normal new saves do not rewrite the legacy primary value. Recovery download captures exact raw values for the Clinic source, checkpoint, originals index, and pending writes, and remains local to the user's browser. It is disabled when `?share=1` is active. Import still requires preview and explicit confirmation.

Focused synthetic checks cover V13-style writes during the checkpoint save window, stale tabs, unsupported or malformed saved values, quota/interrupted writes, byte-exact recovery, rollback-style reload, and Share-safe export/import guards. These fixtures do not establish behavior for real historical browser records or every prior deployed version.

The Clinic landing page retains the existing public question data and source/QA report links. Its unreviewed PDF and ZIP downloads remain withheld pending rights review; this note makes no rights determination.

## Validation recorded for these paths

Command: `node --test --test-isolation=none --test-reporter=tap tests/practical-v5-ui.test.mjs tests/rendered-html.test.mjs`

Result: 16 passed, 0 failed, 0 skipped; exit code 0. The Clinic cases use synthetic storage. The rendered HTML tests read the local source files. This run is a focused check only; it does not claim a full-project build, lint, hosted browser, live-data, compatibility, or deployment gate.

## Integrated release candidate

The existing Biology Academy opens an owner-only practice journal. The journal records timed work, partial marking, zero scores, marking-point errors, repair, closed-book rewrites, fresh transfer and delayed retests. Preparation is counted separately. Unknown marks stay blank. Official 2026 paper references stay sealed until July 2027 in Colombo. Shared views omit journal discovery and recovery downloads. Journal access and edits are checked on the server.

The database change adds a journal revision table alongside the five V27 tables. Edits retain older revisions. A synthetic SQLite upgrade and rollback rehearsal verified ten legacy rows, a failed migration, a stale-tab edit and restoration from a separate backup. This rehearsal used made-up academic records. If the application must be rolled back, retain the revision table and deploy the previous saved application version. Restoring an old database over subsequently submitted work would discard that work.

The integrated build, type check and lint passed. The full source suite recorded 411 passes and 46 skips that require separately supplied study materials. The owner policy was checked against the existing Site's owner. The built application passed six local HTTP checks and eight isolated Edge browser scenarios using synthetic records and the production owner policy. These checks cover Share-safe access, conflict handling, incomplete essays, a true zero and a delayed retest. A deployment receipt belongs in the release handoff after publication.
