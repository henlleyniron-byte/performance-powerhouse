export type BiologyPracticeKind = 'essay' | 'structured' | 'mcq' | 'preparation';
export type BiologyPracticeSourceType = 'original' | 'official' | 'other';
export type BiologyPracticeCompletion = 'unfinished' | 'finished';
export type BiologyPracticeErrorFamily =
  | 'content-recall'
  | 'concept-understanding'
  | 'question-reading'
  | 'application'
  | 'method-selection'
  | 'calculation'
  | 'units-and-significant-figures'
  | 'terminology'
  | 'diagram-or-graph'
  | 'experimental-reasoning'
  | 'time-management'
  | 'exam-technique'
  | 'other';

export type BiologyPracticeError = {
  family: BiologyPracticeErrorFamily;
  point: string;
  repaired: boolean;
};

/** Domain record only. The storage layer owns id and revision. */
export type BiologyPracticeRecord = {
  kind: BiologyPracticeKind;
  sourceType: BiologyPracticeSourceType;
  paperYear: string;
  topic: string;
  reference: string;
  attemptedAt: string;
  durationMinutes: string;
  completion: BiologyPracticeCompletion;
  earned: string;
  possible: string;
  errors: BiologyPracticeError[];
  firstLostMark: string;
  attemptAnswer: string;
  rewrite: string;
  transferQuestion: string;
  transferAnswer: string;
  repairAt: string;
  retestDueAt: string;
  retestedAt: string;
  retestResult: string;
};

export type ValidationIssue = { path: string; code: string; message: string };
export type ValidationResult = { valid: boolean; errors: ValidationIssue[] };
export type StoredBiologyPracticeRecord = {
  id: string;
  revision: number;
  record: BiologyPracticeRecord;
};

export type BiologyPracticeAttention = {
  id: string | null;
  priority: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  code: 'retest-overdue' | 'retest-due' | 'retest-draft' | 'retest-unscheduled' | 'awaiting-mark' | 'partial-mark' | 'unfinished-attempt' | 'recurring-error-family';
  dueAt: string;
  topic: string;
  kind: BiologyPracticeKind | '';
  reference: string;
  family?: BiologyPracticeErrorFamily;
  recordIds?: string[];
};

export type BiologyPracticeSummary = {
  totalCount: number;
  practiceCount: number;
  preparationCount: number;
  unfinishedCount: number;
  finishedCount: number;
  finishedPreparationCount: number;
  awaitingMarkCount: number;
  partialMarkCount: number;
  scoredCount: number;
  finishedTimedCount: number;
  retest: {
    unscheduledCount: number;
    scheduledCount: number;
    dueCount: number;
    overdueCount: number;
    completedCount: number;
    draftCount: number;
  };
  recurringErrorFamilies: Array<{ family: BiologyPracticeErrorFamily; recordCount: number; ids: string[] }>;
  recurringMarkingPoints: Array<{ family: BiologyPracticeErrorFamily; point: string; recordCount: number; ids: string[] }>;
  attention: BiologyPracticeAttention[];
  invalidRecords: Array<{ id: string; errors: ValidationIssue[] }>;
};

export declare const BIOLOGY_PRACTICE_SCHEMA: 'biology-practice-record-v1';
export declare const KINDS: readonly BiologyPracticeKind[];
export declare const SOURCE_TYPES: readonly BiologyPracticeSourceType[];
export declare const COMPLETIONS: readonly BiologyPracticeCompletion[];
export declare const ERROR_FAMILIES: readonly BiologyPracticeErrorFamily[];
export declare const dateHelpers: Readonly<{
  validColomboDate: typeof validColomboDate;
  parseUtcIso: typeof parseUtcIso;
  colomboDate: typeof colomboDate;
  official2026Blocked: typeof official2026Blocked;
  retestWindow: typeof retestWindow;
}>;

export declare function validColomboDate(value: unknown): value is string;
export declare function parseUtcIso(value: unknown): number | null;
export declare function colomboDate(value: Date | string): string;
export declare function official2026Blocked(now: Date | string): boolean;
export declare function retestWindow(repairAt: string): {
  earliestAt: string;
  latestAt: string;
  earliestColomboDate: string;
  latestColomboDate: string;
};
export declare function reviewRevision(
  base: BiologyPracticeRecord | null,
  draft: BiologyPracticeRecord,
  saved: BiologyPracticeRecord,
): {
  record: BiologyPracticeRecord;
  conflicts: Array<{
    key: keyof BiologyPracticeRecord;
    mine: BiologyPracticeRecord[keyof BiologyPracticeRecord];
    saved: BiologyPracticeRecord[keyof BiologyPracticeRecord];
  }>;
  savedFields: Array<keyof BiologyPracticeRecord>;
};
export type AttemptTimer = { startedAt: number | null; elapsedMs: number };
export declare function elapsedAttemptTime(timer: AttemptTimer, now: number): number;
export declare function measuredAttemptMinutes(elapsedMs: number): string;
export declare function quickRetestTimestamp(action: 'repairAt' | 'retestedAt', attemptedAt: string, repairAt: string, now: string): string;
export declare function retestTimeChoices(repairAt: string, attemptedAt: string, now: string): Array<{hours: number; time: string}>;
export declare function createBlankRecord(now: Date | string): BiologyPracticeRecord;
export declare function validateRecord(record: unknown, now: Date | string): ValidationResult;
export declare function summarise(
  records: unknown[],
  filters: { now: Date | string; topic?: string; from?: string; to?: string },
): BiologyPracticeSummary;
