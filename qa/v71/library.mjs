// The public storage tests in hosted-source/tests/study-library-storage.test.mjs
// use this same minimal science package shape. No external files are needed.
export function exampleLibrary(title) {
  const units = {};
  const records = [];
  const diagnostics = [];
  for (const [subject, count] of Object.entries({ biology: 10, chemistry: 14, physics: 11 })) {
    units[subject] = Array.from({ length: count }, (_, i) => ({
      code: 'U' + (i + 1), name: 'Example unit', periods: 0,
    }));
    for (let n = 1; n <= 50; n++) {
      const identity = {
        subject, exam_year: 2020, sitting_year: null, paper_part: 'I', question_number: n,
        stable_id: subject + ':2020:I:' + n + ':',
        principal_unit: units[subject][(n - 1) % count].code,
        answer_status: 'WITHHELD', official_paper_verified: false,
      };
      records.push({
        ...identity, subpart: '', classification_status: 'PROVISIONAL',
        concept_focus_paraphrase: 'Fictional practice data',
      });
      if (n <= 2 * count) {
        const set = n <= count ? 'A' : 'B';
        const position = (n - 1) % count + 1;
        diagnostics.push({ ...identity, set, position, position_id: subject + ':' + set + ':' + position });
      }
    }
  }
  const date = '2025-01-01';
  return {
    schema: 'henlley-study-library', schema_version: 1, captured_at: date,
    title: 'Example library', scope: 'Practice', heatmaps: [], review_notes: [],
    resources: [{
      id: 'sample', title, subject: 'all', kind: 'document', status: 'synthetic',
      text: '', modified_at: '', captured_at: date, sha256: '', url: 'https://nie.lk/', tables: [],
    }],
    science_package: {
      schema: 'powerhouse-science-package', schema_version: 1, dataset_version: 'synthetic',
      units, records, diagnostics, counts: { biology: 50, chemistry: 50, physics: 50 },
      merge_decisions: [], source_register: [], paper2: [], original_practice: [], limitations: [],
    },
  };
}
