# Paper Observatory: data contract and limits

V18 adds `/paper-analysis/` as an independent, buildless MCQ analysis page. The existing planning interface, academic stores and repair workflows remain available. This page reads no academic browser storage and saves no imported dataset automatically. Its private import is held only in tab memory; export before refresh or closure.

## What the seed establishes

- Physics covers 26 annual sittings from 2000–2025 and 1,410 MCQs. The denominator is 60 in 2000–2010 and 50 in 2011–2025. Physics 2019 now provides all 50 original question numbers using the published Physics Intelligence inventory. That sitting keeps its previous identity, primary-unit counts and inherited review grade. The other 25 sittings provide counts only.
- Chemistry includes 50 inherited question references for 2025 and 50 English-medium question and printed-page references for the August 2019 New Syllabus sitting. The 2019 editorial index supplies 48 provisional primary units. Q11 on printed page 2 and Q14 on printed page 3 remain held. The source fingerprint identifies the published index. Practice packets exclude both unresolved positions.
- Biology: 50 provisional, single-analyst classifications for the English 2019 new-syllabus paper, visually inspected against original question pages and mapped using the primary NIE 2017 syllabus. Q42 remains in an explicit boundary-review bucket. This is not an official unit allocation or verified answer key.

Physics/Chemistry 1980 onward and Biology 2019 onward are the requested scope, not a completed archive. Missing years remain unknown. Original private Drive/Notion documents, OCR, student records and answer keys are not bundled. Source hashes, locators, review labels and limitations are included in the inspectable seed.

## Counting rules

`model.js` validates a bounded `al-paper-observatory-v1` bundle. Read `seed.json` and `tests/paper-analysis.test.cjs` for exact field names and examples. A paper declares its subject, exam year, sitting, medium, syllabus era, expected count, source provenance, review state and either exact question rows or aggregate rows. Duplicate paper identities and question numbers are rejected. Variants and media stay distinct. One medium is selected for comparison.

Heatmaps count each observed question once under its primary unit; secondary-unit inference is not added. Partial mappings are lower bounds. Expected paper size and observed mappings remain separate. An absent unit is zero only when the classifications are complete and its explicit unit register establishes that the unit belongs to that taxonomy. Positive rows under an Unclassified, Unknown, Unresolved or Boundary review primary label keep classification completeness false even if every question number is present. Otherwise an absent unit remains unknown. A valid zero-observed aggregate has an unknown distribution share. Reviewed-only mode excludes inherited and provisional sources. Topic frequency is descriptive, not a prediction, difficulty estimate or measure of student mastery.

Limits are 500 papers, 200 rows per paper, 40,000 total rows, 60 distinct primary-unit labels per subject and 8 MiB of UTF-8 input/canonical JSON. Per-paper counts and year groups are cached for bounded rendering. These limits describe accepted inputs, not guaranteed responsiveness on every device.

## Import, export and privacy

The unit history groups sittings by subject, medium and the exact supplied syllabus or format label. A named unit's lower count is its observed assignments. With a declared paper size, its upper count adds all held and unmapped positions. A registered unit can have a confirmed zero in a fully assigned paper. A label missing from both the mapping and the paper's register stays unassessable. With unknown paper size, a known observation remains a lower bound. Frequency of appearance counts confirmed presence, confirmed absence and uncertain sittings separately.

Pooled shares divide the sum of the available lower and upper counts by the sum of their actual paper sizes. The number of included sittings is displayed. The change between endpoint years includes every sitting in both endpoint years in that group. Its bounds subtract the opposite endpoint of each range. The view withholds a change when either endpoint is unassessable, the grouping label is explicitly unverified, or there is only one year. These are descriptive ranges conditional on the supplied labels.

Each row with exact question references can prepare practice from that one sitting. The rest of the heatmap stays in its current date range. Packet exports retain the v1 shape, narrow the declared selection to the chosen paper and preserve each reference's original paper ID. The normal all-sittings packet remains available. This view uses no new storage and writes no attempts, marks or revision records.

Selecting a counted heatmap cell opens its available source evidence. In a private view, **Practise exact questions from this cell** narrows the existing packet controls to that year and primary unit. It keeps the selected medium, variant, review status and packet limit. Aggregate-only cells and unresolved units have no practice action.

The v1 import format identifies an exam year and has no field for official versus mock papers. For inventories declaring the 2026 examination year, the site checks its own clock against midnight on 1 July 2027 in Sri Lanka before displaying any supplied labels. An offline, unavailable or ambiguous response keeps the inventory closed. This request contains no paper data or user credentials. Older inventories work offline after the public Observatory files have been installed by the site's service worker.

Share-safe applies to repeated query parameters, history navigation and outgoing workspace links. Leaving a document clears its rendered private inventory while retaining the original file in that page's memory for a private return.

File imports are validated and previewed before explicit replacement. Invalid/unsupported data leaves the opened dataset untouched. Exact-original export uses the original File/Blob, preserving a UTF-8 BOM and original bytes. Current JSON is compact and round-trips through the same validator within its declared budget. CSV cells with formula prefixes are escaped; JSON retains literal text.

Imports never execute imported HTML, URLs or instructions. Strings use text nodes/native controls. The page's CSP restricts scripts/styles/connect sources to itself and denies objects, base changes and form submission. No PHP or third-party runtime was introduced. This is targeted hardening, not a claim of complete security certification.

Share-safe hides imported values and export/import controls, clears previews and invalidates pending asynchronous reads. Handlers check current privacy state again before acting. An import started before a private→shared→private transition cannot reappear as a later preview. Returning to private mode can restore the already opened in-memory dataset. Nothing automatically transfers to Command Centre or Atlas.

## V19: private locator practice packets

The same page can prepare 1–20 exact question references from its current subject/year/medium/variant filters, further restricted by named primary unit and conservative source/question review status. A planned 5–120 minute timebox is a user choice, not an official allowance or running timer. Aggregate summaries cannot supply question numbers. Held labels remain separate; missing years and incomplete classifications remain visible. Original rationale/answer-like fields are not copied into an attempt packet.

The packet retains exact source/page/Q/sitting/hash metadata and provides closed-book attempt, strict marking, diagnosis, repair, transfer and delayed-retest guidance without creating academic records. It is held only in memory, cleared by dataset/filter changes or Share-safe, and export/print handlers recheck current dataset/control identity. Printed/Markdown/compact JSON packets are private user-directed exports; the export-only `al-paper-practice-packet-v1` schema is not an academic backup importer. Every supplied Markdown field is literal indented text.

`packetInventory`, `practicePacket` and `packetMarkdown` are the model entry points. The existing dataset schema, exact-original File/Blob export and CSV safeguards remain. No source papers, new private research packages, answer keys or personal outcomes were added to the seed. See `RELEASE-V19.md` for validation and limitations.

## V20: blank attempt and review worksheets

After preparing an exact-reference packet, choose the closed-book attempt sheet or the separate strict-marking/one-error repair sheet, then prepare its private text preview. Download Markdown or a standalone printable HTML file; open the downloaded HTML and use the browser's Print command. No response is typed into this page. Existing packet JSON v1, locator Markdown and locator printing are unchanged.

The sheets reuse exactly the selected questions and planned timebox. Each source group retains the exact paper ID, sitting, year, medium, variant, source label/locator/hash and declared review. Original Q numbers, page locators and conservative question review remain attached. Neither phase copies supplied topic, primary-unit or rationale fields. Arbitrary supplied source labels/locators can themselves contain cues; the tool cannot authenticate or redact their academic meaning.

The attempt sheet has blank answer, pre-marking confidence, guess and excessive-time fields. The separate review sheet is explicitly **Unverified**. It asks for an independently checked scheme, actual earned/available marks, one observed error, a correction source, prevention rule, closed-book reattempt and deliberately checked transfer/delayed work. It supplies no answer, predicted result, automatic total, date, freshness judgment, completed attempt or mastery credit. Enter real completed evidence manually in the existing ledger/verification desk; no packet identity is automatically remapped into a legacy topic.

`packetWorksheetMarkdown(packet, phase)` and `packetWorksheetHTML(packet, phase)` accept only `attempt` or `review` and derive export strings from a supported packet. No new import schema, persistent store or runtime dependency is introduced. The original dataset and packet stay unchanged. Worksheet readiness is tied to the current packet and phase; all downloads recheck those identities, privacy and pending-import guards. Filter/data changes and Share-safe clear references and preview text. A phase change clears only the derived worksheet and must be prepared again.

Standalone HTML escapes every supplied value, keeps separate trusted field labels, encodes tabs/CR/LF/Unicode separators as text entities and contains no scripts, links, forms or external resources. Its CSP denies network/resource loads, base changes and form submission while permitting its embedded print styles. Markdown uses separate indented literal blocks and explicitly normalizes CR/CRLF/Unicode separators. Both printable formats display unpaired UTF-16 code units as visible `\uXXXX` escapes to avoid silent UTF-8 replacement; original packet JSON remains the exact string representation. A generated download is not proof of a saved or printed copy. See `RELEASE-V20.md` for verification and limits.

## Continued research and verification

The release report records model, real-browser, import, byte-preservation, Share-safe, keyboard and mobile checks. Synthetic fixtures establish implementation behavior; they cannot authenticate a national paper, marking key or scientific classification. Additional privately researched Biology and Chemistry datasets remain separate until deliberately reviewed. Before adding them to the public seed, verify redistribution rights, actual paper headers/medium, complete question ranges, duplicate/variant identity, era mapping and unresolved unit boundaries. Preserve rejected source evidence and never turn OCR citation counts into verified topic counts.
