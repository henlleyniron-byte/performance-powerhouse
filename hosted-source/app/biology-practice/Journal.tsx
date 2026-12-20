"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { flushSync } from "react-dom";
import { useSearchParams } from "next/navigation";
import {
  COMPLETIONS,
  ERROR_FAMILIES,
  KINDS,
  SOURCE_TYPES,
  createBlankRecord,
  elapsedAttemptTime,
  measuredAttemptMinutes,
  quickRetestTimestamp,
  retestTimeChoices,
  reviewRevision,
  colomboDate,
  parseUtcIso,
  retestWindow,
  summarise,
  validateRecord,
} from "./model.mjs";
import type {
  AttemptTimer,
  BiologyPracticeError,
  BiologyPracticeErrorFamily,
  BiologyPracticeRecord,
  StoredBiologyPracticeRecord,
  ValidationIssue,
} from "./model.mjs";
import styles from "./journal.module.css";

type StoredRow = StoredBiologyPracticeRecord;
const followUpViews = {
  "needs-marks": ["awaiting-mark", "partial-mark"],
  "due-retests": ["retest-due", "retest-overdue"],
  "unfinished-retests": ["retest-draft"],
} as const;
type FollowUpView = keyof typeof followUpViews;
type ReviewField = keyof BiologyPracticeRecord;
type ReviewChoice = "draft" | "saved";
type RevisionReview = { latest: StoredRow; draftVersion: number; privacyVersion: number; plan: ReturnType<typeof reviewRevision> };
type ApiProblem = { error?: string; errors?: ValidationIssue[] };
type ApiPayload = {
  records?: unknown[];
  now?: string;
  preservedCount?: number;
} & ApiProblem;
type LoadResult = { rows: StoredRow[]; invalidCount: number };
type JournalStatus = "loading" | "ready" | "failed" | "redacted";
type UnsavedShareDraft = { id: string; draft: BiologyPracticeRecord; base: BiologyPracticeRecord | null; revision: number; elapsedMs: number };

const reviewLabels: Record<ReviewField, string> = {
  kind: "Record type", sourceType: "Source", paperYear: "Paper year", topic: "Topic",
  reference: "Question reference", attemptedAt: "Attempt time", durationMinutes: "Measured minutes",
  completion: "Completion", earned: "Marks earned", possible: "Marks possible", errors: "Marking-point errors",
  firstLostMark: "First lost mark", attemptAnswer: "Original answer", rewrite: "Closed-book rewrite",
  transferQuestion: "Fresh transfer question", transferAnswer: "Transfer answer", repairAt: "Repair time",
  retestDueAt: "Retest due time", retestedAt: "Retest attempt time", retestResult: "Retest result",
};

function revisionValue(key: ReviewField, value: BiologyPracticeRecord[ReviewField]): string {
  if (Array.isArray(value)) return value.map((item) =>
    [familyLabel(item.family), item.point, item.repaired ? "Repaired" : "Open"].join(" · ")).join("\n") || "No errors";
  if (value === "") return "Blank";
  if (key === "attemptedAt" || key === "repairAt" || key === "retestDueAt" || key === "retestedAt") return displayDate(value);
  return value;
}

const endpoint = "/api/biology-practice";
const privateHeaders = { "X-Powerhouse-View": "biology-practice" };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function normalizeRows(input: unknown, now: string): LoadResult {
  if (!Array.isArray(input)) throw new Error("The private journal response was not a record list.");
  const rows: StoredRow[] = [];
  let invalidCount = 0;
  for (const value of input) {
    if (!isPlainObject(value) || typeof value.id !== "string" || !Number.isSafeInteger(value.revision) || Number(value.revision) < 1) {
      invalidCount += 1;
      continue;
    }
    let record: unknown;
    if (Object.hasOwn(value, "record")) {
      if (Object.keys(value).some((key) => !["id", "revision", "record"].includes(key))) {
        invalidCount += 1;
        continue;
      }
      record = value.record;
    } else {
      const fields: Record<string, unknown> = {};
      for (const [key, item] of Object.entries(value)) if (key !== "id" && key !== "revision") fields[key] = item;
      record = fields;
    }
    if (!validateRecord(record, now).valid) {
      invalidCount += 1;
      continue;
    }
    rows.push({ id: value.id, revision: Number(value.revision), record: record as BiologyPracticeRecord });
  }
  return { rows, invalidCount };
}

function localDateTime(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.filter((part) => part.type !== "literal").map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
}

function fromLocalDateTime(value: string): string {
  if (!value) return "";
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return "";
  // The form explicitly uses Sri Lanka time (UTC+05:30), independent of device zone.
  const date = new Date(`${value}:00+05:30`);
  return Number.isFinite(date.getTime()) ? date.toISOString() : "";
}

function makeId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function cloneRecord(record: BiologyPracticeRecord): BiologyPracticeRecord {
  return JSON.parse(JSON.stringify(record)) as BiologyPracticeRecord;
}

function displayDate(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Colombo",
  }).format(date);
}

function stateLabel(record: BiologyPracticeRecord): string {
  if (record.kind === "preparation") return record.completion === "finished" ? "Preparation complete" : "Preparation in progress";
  if (record.completion === "unfinished") return "Unfinished attempt";
  if (record.earned === "") return "Finished · awaiting mark";
  if (record.possible === "") return `Partial mark · ${record.earned} earned · denominator unknown`;
  return `Scored ${record.earned}/${record.possible}`;
}

function familyLabel(value: string): string {
  return value.split("-").join(" ");
}

function issueMessage(issues: ValidationIssue[]): string {
  if (!issues.length) return "Check the highlighted fields and keep your draft open.";
  return issues.map((issue) => `${issue.path}: ${issue.message}`).join(" ");
}

function emptySummary(now: string) {
  return summarise([], { now });
}

export default function Journal() {
  const searchParams = useSearchParams();
  const shareSafe = searchParams.getAll("share").includes("1");
  const [status, setStatus] = useState<JournalStatus>("loading");
  const [shareHidden, setShareHidden] = useState(false);
  const [rows, setRows] = useState<StoredRow[]>([]);
  const [serverNow, setServerNow] = useState("");
  const [trustedNow, setTrustedNow] = useState("");
  const [preservedCount, setPreservedCount] = useState(0);
  const [invalidCount, setInvalidCount] = useState(0);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState<BiologyPracticeRecord | null>(null);
  const [baseRecord, setBaseRecord] = useState<BiologyPracticeRecord | null>(null);
  const [baseRevision, setBaseRevision] = useState(0);
  const [message, setMessage] = useState("");
  const [fieldIssues, setFieldIssues] = useState<ValidationIssue[]>([]);
  const [saving, setSaving] = useState(false);
  const [conflicted, setConflicted] = useState(false);
  const [review, setReview] = useState<RevisionReview | null>(null);
  const [reviewChoices, setReviewChoices] = useState<Partial<Record<ReviewField, ReviewChoice>>>({});
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewMessage, setReviewMessage] = useState("");
  const [topicFilter, setTopicFilter] = useState("");
  const [viewFilter, setViewFilter] = useState("all");
  const [search, setSearch] = useState("");
  const recordsHeading = useRef<HTMLHeadingElement>(null);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [, setTimerTick] = useState(0);
  const timerRef = useRef<AttemptTimer>({ startedAt: null, elapsedMs: 0 });
  const serverClockStart = useRef(0);
  const serverClockPerf = useRef(0);
  const readTrustedInstant = useCallback(() => {
    if (!serverClockStart.current) return "";
    const elapsed = Math.max(0, performance.now() - serverClockPerf.current);
    return new Date(serverClockStart.current + elapsed).toISOString();
  }, []);
  const dirtyVersion = useRef(0);
  const redactedRef = useRef(false);
  const shareHiddenRef = useRef(false);
  const shareDraftRef = useRef<UnsavedShareDraft | null>(null);
  const loadedRef = useRef(false);
  const viewRef = useRef({ draft, baseRecord, baseRevision, activeId, dirty: false });
  const abortRef = useRef<AbortController | null>(null);
  const requestId = useRef(0);
  const privacyRevision = useRef(0);
  const reviewAbortRef = useRef<AbortController | null>(null);
  const inFlightSave = useRef(false);

  const privateAvailable = useCallback(() => {
    if (redactedRef.current || shareHiddenRef.current) return false;
    if (typeof window === "undefined") return false;
    return !new URL(window.location.href).searchParams.getAll("share").includes("1") && !document.body.classList.contains("share-safe");
  }, []);

  const clearReviewState = useCallback(() => {
    reviewAbortRef.current?.abort();
    reviewAbortRef.current = null;
    setReview(null);
    setReviewChoices({});
    setReviewLoading(false);
    setReviewMessage("");
  }, []);

  const clearPrivateView = useCallback((reason: string) => {
    if (redactedRef.current) return;
    redactedRef.current = true;
    privacyRevision.current += 1;
    shareHiddenRef.current = false;
    shareDraftRef.current = null;
    viewRef.current = { draft: null, baseRecord: null, baseRevision: 0, activeId: null, dirty: false };
    requestId.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    timerRef.current = { startedAt: null, elapsedMs: 0 };
    inFlightSave.current = false;
    flushSync(() => {
      setStatus("redacted");
      setShareHidden(false);
      setRows([]);
      setServerNow("");
      setTrustedNow("");
      setPreservedCount(0);
      setInvalidCount(0);
      setActiveId(null);
      setDraft(null);
      setBaseRecord(null);
      setBaseRevision(0);
      setFieldIssues([]);
      setSaving(false);
      setConflicted(false);
      clearReviewState();
      setMessage(reason);
      setTimerTick((value) => value + 1);
    });
  }, [clearReviewState]);

  const hideForShare = useCallback((reason: string, synchronous = true) => {
    if (redactedRef.current || shareHiddenRef.current) return;
    const current = viewRef.current;
    const elapsedMs = elapsedAttemptTime(timerRef.current, performance.now());
    const preserveDraft = current.draft ? cloneRecord(current.draft) : null;
    if (preserveDraft && current.activeId && (current.dirty || elapsedMs > 0)) {
      shareDraftRef.current = {
        id: current.activeId,
        draft: preserveDraft,
        base: current.baseRecord ? cloneRecord(current.baseRecord) : null,
        revision: current.baseRevision,
        elapsedMs,
      };
    }
    shareHiddenRef.current = true;
    privacyRevision.current += 1;
    requestId.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    timerRef.current = { startedAt: null, elapsedMs: 0 };
    viewRef.current = { draft: null, baseRecord: null, baseRevision: 0, activeId: null, dirty: false };
    const clear = () => {
      setShareHidden(true);
      setRows([]);
      setServerNow("");
      setTrustedNow("");
      setPreservedCount(0);
      setInvalidCount(0);
      setActiveId(null);
      setDraft(null);
      setBaseRecord(null);
      setBaseRevision(0);
      setFieldIssues([]);
      setSaving(false);
      setConflicted(false);
      clearReviewState();
      setMessage(reason);
      setTimerTick((value) => value + 1);
    };
    if (synchronous) flushSync(clear);
    else clear();
  }, [clearReviewState]);

  const load = useCallback(async () => {
    if (!privateAvailable()) {
      hideForShare("This private journal is closed in Share-safe views. Leave this page and reopen it privately.", false);
      return;
    }
    const currentRequest = ++requestId.current;
    const controller = new AbortController();
    abortRef.current?.abort();
    abortRef.current = controller;
    setStatus("loading");
    setMessage("");
    try {
      const response = await fetch(endpoint, {
        method: "GET",
        headers: privateHeaders,
        credentials: "same-origin",
        cache: "no-store",
        mode: "same-origin",
        signal: controller.signal,
      });
      if (currentRequest !== requestId.current || !privateAvailable()) return;
      if (response.status === 401 || response.status === 403) {
        clearPrivateView("This private journal is no longer available. Return to Powerhouse and sign in again if needed.");
        return;
      }
      const payload = await response.json() as ApiPayload;
      if (currentRequest !== requestId.current || !privateAvailable()) return;
      if (!response.ok) throw new Error(payload.error || "The journal could not be loaded. Your saved records were not changed.");
      if (typeof payload.now !== "string" || !Number.isFinite(Date.parse(payload.now))) {
        throw new Error("The private journal did not provide a trusted time. Nothing was changed.");
      }
      const normalized = normalizeRows(payload.records, payload.now);
      setRows(normalized.rows);
      setInvalidCount(normalized.invalidCount);
      setPreservedCount(Number.isSafeInteger(payload.preservedCount) && Number(payload.preservedCount) > 0 ? Number(payload.preservedCount) : 0);
      setServerNow(payload.now);
      setTrustedNow(payload.now);
      serverClockStart.current = Date.parse(payload.now);
      serverClockPerf.current = performance.now();
      setStatus("ready");
      setMessage("");
      if (shareDraftRef.current) {
        const saved = shareDraftRef.current;
        const latest = normalized.rows.find((row) => row.id === saved.id);
        const revisionMatches = saved.revision === 0 ? !latest : latest?.revision === saved.revision;
        setActiveId(saved.id);
        setDraft(cloneRecord(saved.draft));
        setBaseRecord(saved.base ? cloneRecord(saved.base) : null);
        setBaseRevision(saved.revision);
        timerRef.current = { startedAt: null, elapsedMs: saved.elapsedMs };
        setTimerTick((value) => value + 1);
        setConflicted(!revisionMatches);
        setMessage(revisionMatches ? "Your unsaved draft was restored from this tab's private memory." : "Your draft was restored, but a newer revision exists. Keep this draft open and compare in another private tab.");
        shareDraftRef.current = null;
      }
    } catch (error) {
      if ((error as Error).name === "AbortError") return;
      if (!privateAvailable()) return;
      setStatus("failed");
      setMessage(error instanceof Error ? error.message : "The journal could not be loaded. Your saved records were not changed.");
    }
  }, [privateAvailable, hideForShare, clearPrivateView]);

  const dirty = useMemo(() => Boolean(draft && (!baseRecord || JSON.stringify(draft) !== JSON.stringify(baseRecord))), [draft, baseRecord]);
  viewRef.current = { draft, baseRecord, baseRevision, activeId, dirty };
  const timerRunning = timerRef.current.startedAt !== null;
  const timerHasWork = timerRunning || timerRef.current.elapsedMs > 0;
  const elapsedMs = elapsedAttemptTime(timerRef.current, typeof performance === "undefined" ? 0 : performance.now());
  const measuredMinutes = measuredAttemptMinutes(elapsedMs);
  const canSave = dirty || Boolean(draft && draft.durationMinutes === "" && measuredMinutes);
  const retestChoices = useMemo(() => draft && !draft.retestedAt ? retestTimeChoices(draft.repairAt, draft.attemptedAt, trustedNow) : [],
    [draft, trustedNow]);

  const syncPrivacy = useCallback((synchronous = true) => {
    const shared = typeof window !== "undefined" && (new URL(window.location.href).searchParams.getAll("share").includes("1") || document.body.classList.contains("share-safe"));
    if (shared) {
      hideForShare("This private journal is closed in Share-safe views. Leave this page and reopen it privately.", synchronous);
      return;
    }
    if (redactedRef.current) return;
    if (shareHiddenRef.current) {
      shareHiddenRef.current = false;
      if (synchronous) flushSync(() => { setShareHidden(false); setStatus("loading"); });
      else { setShareHidden(false); setStatus("loading"); }
      void load();
      return;
    }
    if (!loadedRef.current) {
      loadedRef.current = true;
      void load();
    }
  }, [hideForShare, load]);

  useEffect(() => {
    const onLocation = () => syncPrivacy(true);
    const onHide = () => hideForShare("This journal is hidden while the page is away. Reopen the private page to continue.", true);
    const onShow = () => syncPrivacy(true);
    const originalPush = window.history.pushState;
    const originalReplace = window.history.replaceState;
    const announce = () => window.dispatchEvent(new Event("biology-journal:locationchange"));
    const wrappedPush: History["pushState"] = function (this: History, ...args: Parameters<History["pushState"]>) { const result = originalPush.apply(this, args); announce(); return result; };
    const wrappedReplace: History["replaceState"] = function (this: History, ...args: Parameters<History["replaceState"]>) { const result = originalReplace.apply(this, args); announce(); return result; };
    window.history.pushState = wrappedPush;
    window.history.replaceState = wrappedReplace;
    window.addEventListener("biology-journal:locationchange", onLocation);
    window.addEventListener("popstate", onLocation);
    window.addEventListener("pagehide", onHide);
    window.addEventListener("pageshow", onShow);
    const observer = new MutationObserver(onLocation);
    observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    syncPrivacy(false);
    return () => {
      observer.disconnect();
      window.removeEventListener("biology-journal:locationchange", onLocation);
      window.removeEventListener("popstate", onLocation);
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("pageshow", onShow);
      if (window.history.pushState === wrappedPush) window.history.pushState = originalPush;
      if (window.history.replaceState === wrappedReplace) window.history.replaceState = originalReplace;
      requestId.current += 1;
      abortRef.current?.abort();
      reviewAbortRef.current?.abort();
      reviewAbortRef.current = null;
    };
  }, [syncPrivacy, hideForShare]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      const now = readTrustedInstant();
      if (now) setTrustedNow(now);
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [readTrustedInstant]);

  useEffect(() => {
    if (!dirty && !timerHasWork) return;
    const preventLoss = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", preventLoss);
    return () => window.removeEventListener("beforeunload", preventLoss);
  }, [dirty, timerHasWork]);

  const topicOptions = useMemo(() => [...new Set(rows.map((row) => row.record.topic))].sort((a, b) => a.localeCompare(b)), [rows]);
  const dateRangeError = Boolean(fromDate && toDate && fromDate > toDate);
  const dueAndRepairSummary = useMemo(() => {
    if (!trustedNow) return null;
    try { return summarise(rows, { now: trustedNow }); } catch { return null; }
  }, [rows, trustedNow]);
  const filteredRows = useMemo(() => {
    if (dateRangeError) return [];
    const needle = search.trim().toLocaleLowerCase();
    const recurringIds = new Set(dueAndRepairSummary?.recurringMarkingPoints.flatMap((item) => item.ids) ?? []);
    const codes: readonly string[] | undefined = followUpViews[viewFilter as FollowUpView];
    const followUpIds = codes ? new Set(dueAndRepairSummary?.attention.filter((item) => codes.includes(item.code)).map((item) => item.id)) : null;
    return rows.filter(({ id, record }) => {
      if (topicFilter && record.topic !== topicFilter) return false;
      const date = colomboDate(record.attemptedAt);
      if (fromDate && date < fromDate) return false;
      if (toDate && date > toDate) return false;
      if (viewFilter === "unfinished-essays" && !(record.kind === "essay" && record.completion === "unfinished")) return false;
      if (followUpIds && !followUpIds.has(id)) return false;
      if (viewFilter === "repair-follow-up" && !(record.repairAt || record.retestDueAt || record.retestedAt || record.retestResult.trim() || record.errors.some((item) => item.repaired))) return false;
      if (viewFilter === "recurring-errors" && !recurringIds.has(id)) return false;
      if (viewFilter === "completed-exam-work" && !(record.kind !== "preparation" && record.completion === "finished")) return false;
      if (viewFilter === "preparation" && record.kind !== "preparation") return false;
      if (!needle) return true;
      return [record.topic, record.reference, record.paperYear, record.firstLostMark, record.attemptAnswer,
        ...record.errors.map((item) => `${item.family} ${item.point}`)].join(" ").toLocaleLowerCase().includes(needle);
    });
  }, [rows, topicFilter, fromDate, toDate, dateRangeError, search, viewFilter, dueAndRepairSummary]);
  const currentSummary = useMemo(() => {
    if (!trustedNow) return null;
    try {
      return summarise(filteredRows, { now: trustedNow, topic: topicFilter, from: fromDate, to: toDate });
    } catch {
      return emptySummary(trustedNow);
    }
  }, [filteredRows, trustedNow, topicFilter, fromDate, toDate]);

  const resetTimer = useCallback(() => {
    timerRef.current = { startedAt: null, elapsedMs: 0 };
    setTimerTick((value) => value + 1);
  }, []);

  const setRecord = useCallback((row: StoredRow) => {
    setActiveId(row.id);
    setDraft(cloneRecord(row.record));
    setBaseRecord(cloneRecord(row.record));
    setBaseRevision(row.revision);
    setFieldIssues([]);
    setConflicted(false);
    clearReviewState();
    setMessage("");
    dirtyVersion.current += 1;
    resetTimer();
  }, [resetTimer, clearReviewState]);

  const beginNew = useCallback(() => {
    if (!privateAvailable() || !serverNow || saving || inFlightSave.current) return;
    if ((dirty || timerHasWork) && !window.confirm("Discard this record’s unsaved changes and timer reading and start a new record?")) return;
    setActiveId(makeId());
    const now = readTrustedInstant() || serverNow;
    setDraft(createBlankRecord(now));
    setBaseRecord(null);
    setBaseRevision(0);
    setFieldIssues([]);
    setConflicted(false);
    clearReviewState();
    setMessage("");
    dirtyVersion.current += 1;
    resetTimer();
  }, [privateAvailable, serverNow, dirty, timerHasWork, saving, resetTimer, readTrustedInstant, clearReviewState]);

  const selectRow = useCallback((row: StoredRow) => {
    if (saving || inFlightSave.current || !privateAvailable()) return;
    if (activeId !== row.id || !draft) {
      if ((dirty || timerHasWork) && !window.confirm("Discard this record’s unsaved changes and timer reading and open the selected record?")) return;
      setRecord(row);
    }
    document.getElementById("journal-editor")?.focus();
  }, [activeId, draft, dirty, timerHasWork, saving, setRecord, privateAvailable]);

  const updateField = useCallback(<K extends keyof BiologyPracticeRecord>(key: K, value: BiologyPracticeRecord[K]) => {
    setDraft((current) => current ? { ...current, [key]: value } : current);
    setFieldIssues((current) => current.filter((issue) => issue.path !== String(key)));
    dirtyVersion.current += 1;
    setMessage("");
  }, []);

  const updateError = useCallback((index: number, key: keyof BiologyPracticeError, value: string | boolean) => {
    setDraft((current) => {
      if (!current) return current;
      const errors = [...current.errors];
      errors[index] = { ...errors[index], [key]: value } as BiologyPracticeError;
      return { ...current, errors };
    });
    dirtyVersion.current += 1;
    setMessage("");
  }, []);

  const addError = useCallback(() => {
    setDraft((current) => current ? { ...current, errors: [...current.errors, { family: "other", point: "", repaired: false }] } : current);
    dirtyVersion.current += 1;
  }, []);

  const removeError = useCallback((index: number) => {
    setDraft((current) => current ? { ...current, errors: current.errors.filter((_, itemIndex) => itemIndex !== index) } : current);
    dirtyVersion.current += 1;
  }, []);

  const elapsedSeconds = Math.floor(elapsedMs / 1000);
  const timerLabel = `${Math.floor(elapsedSeconds / 60)}:${String(elapsedSeconds % 60).padStart(2, "0")}`;

  useEffect(() => {
    if (!timerRunning) return;
    const interval = window.setInterval(() => setTimerTick((value) => value + 1), 1000);
    return () => window.clearInterval(interval);
  }, [timerRunning]);

  const toggleTimer = useCallback(() => {
    if (!privateAvailable() || !draft || inFlightSave.current) return;
    const timer = timerRef.current;
    const now = performance.now();
    timerRef.current = timer.startedAt === null
      ? { ...timer, startedAt: now }
      : { startedAt: null, elapsedMs: elapsedAttemptTime(timer, now) };
    setTimerTick((value) => value + 1);
  }, [privateAvailable, draft]);

  const useTimerReading = () => {
    if (!privateAvailable() || !draft || inFlightSave.current) return;
    const timer = timerRef.current;
    const elapsedMs = elapsedAttemptTime(timer, performance.now());
    const minutes = measuredAttemptMinutes(elapsedMs);
    if (!minutes) return;
    timerRef.current = { startedAt: null, elapsedMs };
    updateField("durationMinutes", minutes);
    setMessage(`Measured time added to this draft: ${minutes} minutes.`);
    setTimerTick((value) => value + 1);
  };

  const saveDraft = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!privateAvailable() || !draft || !activeId || inFlightSave.current || conflicted) return;
    const currentId = activeId;
    const versionAtStart = dirtyVersion.current;
    const privateRevisionAtStart = privacyRevision.current;
    const durationMinutes = draft.durationMinutes === "" ? measuredAttemptMinutes(elapsedAttemptTime(timerRef.current, performance.now())) : "";
    const outgoing = cloneRecord(draft);
    if (durationMinutes) outgoing.durationMinutes = durationMinutes;
    const clientNow = readTrustedInstant() || serverNow;
    const clientValidation = validateRecord(outgoing, clientNow);
    if (!clientValidation.valid) {
      const issues = clientValidation.errors;
      setFieldIssues(issues);
      setMessage(issueMessage(issues));
      return;
    }
    inFlightSave.current = true;
    setSaving(true);
    setMessage("Saving this private record…");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { ...privateHeaders, "Content-Type": "application/json", Accept: "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        mode: "same-origin",
        body: JSON.stringify({ id: currentId, revision: baseRevision, record: outgoing }),
      });
      if (!privateAvailable() || privateRevisionAtStart !== privacyRevision.current) return;
      if (response.status === 401 || response.status === 403) {
        clearPrivateView("This private journal is no longer available. Your page was cleared; return to Powerhouse and sign in again if needed.");
        return;
      }
      const payload = await response.json() as ApiPayload & { id?: string; revision?: number; record?: BiologyPracticeRecord };
      if (!privateAvailable() || privateRevisionAtStart !== privacyRevision.current) return;
      if (response.status === 409) {
        setConflicted(true);
        setMessage(payload.error || "A newer saved revision exists. Your draft is still open and unchanged. Keep this page open while you review it.");
        return;
      }
      if (response.status === 422) {
        setFieldIssues(payload.errors || []);
        setMessage(issueMessage(payload.errors || []));
        return;
      }
      if (!response.ok || typeof payload.id !== "string" || !Number.isSafeInteger(payload.revision) || !payload.record) {
        throw new Error(payload.error || "Save did not complete. Your draft remains open; retry when ready.");
      }
      const checked = validateRecord(payload.record, typeof payload.now === "string" ? payload.now : serverNow);
      if (!checked.valid) throw new Error("The saved response did not match the journal schema. Your visible draft was kept.");
      const savedRow: StoredRow = { id: payload.id, revision: Number(payload.revision), record: payload.record };
      setRows((current) => {
        const exists = current.some((row) => row.id === savedRow.id);
        return exists ? current.map((row) => row.id === savedRow.id ? savedRow : row) : [savedRow, ...current];
      });
      setBaseRevision(savedRow.revision);
      setBaseRecord(cloneRecord(savedRow.record));
      if (dirtyVersion.current === versionAtStart && activeId === currentId) setDraft(cloneRecord(savedRow.record));
      setServerNow(typeof payload.now === "string" ? payload.now : serverNow);
      if (typeof payload.now === "string" && Number.isFinite(Date.parse(payload.now))) {
        serverClockStart.current = Date.parse(payload.now);
        serverClockPerf.current = performance.now();
        setTrustedNow(payload.now);
      }
      setFieldIssues([]);
      setConflicted(false);
      setMessage("Saved. This revision was added to your private Biology journal.");
      resetTimer();
    } catch (error) {
      if (!privateAvailable() || privateRevisionAtStart !== privacyRevision.current) return;
      setMessage(error instanceof Error ? error.message : "Save did not complete. Your draft remains open; retry when ready.");
    } finally {
      inFlightSave.current = false;
      if (!redactedRef.current && !shareHiddenRef.current) setSaving(false);
    }
  }, [privateAvailable, draft, activeId, conflicted, readTrustedInstant, serverNow, baseRevision, clearPrivateView, resetTimer]);

  const loadRevisionReview = async () => {
    if (!privateAvailable() || !activeId || !draft || !conflicted || reviewAbortRef.current) return;
    const currentDraftVersion = dirtyVersion.current;
    const currentPrivacyVersion = privacyRevision.current;
    const controller = new AbortController();
    reviewAbortRef.current = controller;
    setReview(null);
    setReviewChoices({});
    setReviewMessage("");
    setReviewLoading(true);
    try {
      const response = await fetch(endpoint, {
        headers: privateHeaders, credentials: "same-origin", mode: "same-origin",
        cache: "no-store", signal: controller.signal,
      });
      if (reviewAbortRef.current !== controller || !privateAvailable()) return;
      if (response.status === 401 || response.status === 403) {
        clearPrivateView("This private journal is no longer available. Return to Powerhouse and sign in again.");
        return;
      }
      if (!response.ok) throw new Error("The saved revision could not be loaded. Your draft remains open.");
      const payload = await response.json() as ApiPayload;
      if (reviewAbortRef.current !== controller || !privateAvailable()) return;
      const now = payload.now;
      if (typeof now !== "string" || !Number.isFinite(Date.parse(now))) throw new Error("The journal did not provide a trusted time. Your draft remains open.");
      const latest = normalizeRows(payload.records, now).rows.find((row) => row.id === activeId);
      if (!latest || latest.revision <= baseRevision) throw new Error("A newer readable revision is unavailable. Your draft remains open.");
      setReview({ latest, plan: reviewRevision(baseRecord, draft, latest.record), draftVersion: currentDraftVersion, privacyVersion: currentPrivacyVersion });
    } catch (error) {
      if (reviewAbortRef.current === controller && privateAvailable()) {
        setReviewMessage(error instanceof Error ? error.message : "Comparison is unavailable. Your draft remains open.");
      }
    } finally {
      if (reviewAbortRef.current === controller) {
        reviewAbortRef.current = null;
        if (privateAvailable()) setReviewLoading(false);
      }
    }
  };

  const reviewStale = Boolean(review && review.draftVersion !== dirtyVersion.current);
  const reviewIncomplete = review?.plan.conflicts.some(({ key }) => !reviewChoices[key]) ?? false;
  function applyRevisionReview() {
    if (!privateAvailable() || !conflicted || !review || reviewIncomplete ||
        review.draftVersion !== dirtyVersion.current || review.privacyVersion !== privacyRevision.current ||
        review.latest.id !== viewRef.current.activeId || inFlightSave.current || reviewAbortRef.current) return;
    const { latest, plan } = review;
    const combined = cloneRecord(plan.record);
    for (const { key, saved } of plan.conflicts) {
      if (reviewChoices[key] === "saved") Object.assign(combined, { [key]: saved });
    }
    const now = readTrustedInstant() || serverNow;
    const issues = validateRecord(combined, now).errors;
    setRows((current) => current.some((row) => row.id === latest.id)
      ? current.map((row) => row.id === latest.id ? latest : row)
      : [latest, ...current]);
    setBaseRevision(latest.revision);
    setBaseRecord(cloneRecord(latest.record));
    setDraft(combined);
    dirtyVersion.current += 1;
    clearReviewState();
    setConflicted(false);
    setFieldIssues(issues);
    setMessage(issues.length ? "Review the combined fields before saving. No revision has been written." :
      "Comparison applied to this draft. Save this revision to record any remaining changes.");
    document.getElementById("journal-editor")?.focus();
  }

  if (shareSafe || shareHidden || status === "redacted") {
    return <main className={styles.locked} aria-labelledby="journal-locked-title">
      <h1 id="journal-locked-title">Private Biology practice is closed</h1>
      <p>{message || "Leave this shared view and reopen the journal privately."}</p>
      <Link href="/?share=1" prefetch={false} target="_top">Return to Powerhouse</Link>
    </main>;
  }

  const selected = rows.find((row) => row.id === activeId) ?? null;
  const issuesFor = (path: string) => fieldIssues.filter((issue) => issue.path === path || issue.path.startsWith(`${path}.`));
  const issueId = (path: string) => `biology-journal-issue-${path.replace(/[^a-z0-9]+/gi, "-")}`;
  const currentFilterSummary = currentSummary;
  function openFollowUp(view: FollowUpView) {
    if (!privateAvailable()) return;
    setViewFilter(view);
    recordsHeading.current?.focus();
  }

  function clearFilters() {
    if (!privateAvailable()) return;
    setViewFilter("all");
    setTopicFilter("");
    setSearch("");
    setFromDate("");
    setToDate("");
    recordsHeading.current?.focus();
  }

  const repairMs = draft?.repairAt ? parseUtcIso(draft.repairAt) : null;
  let repairWindow: ReturnType<typeof retestWindow> | null = null;
  if (draft?.repairAt && repairMs !== null) {
    try { repairWindow = retestWindow(draft.repairAt); } catch { repairWindow = null; }
  }
  const canLogDelayedRetestNow = Boolean(draft && quickRetestTimestamp("retestedAt", draft.attemptedAt, draft.repairAt, trustedNow));
  function recordQuickRetestTime(action: "repairAt" | "retestedAt") {
    if (!draft || !privateAvailable() || !serverNow || inFlightSave.current) return;
    const now = readTrustedInstant() || serverNow;
    const instant = quickRetestTimestamp(action, draft.attemptedAt, draft.repairAt, now);
    if (!instant) return;
    setTrustedNow(now);
    updateField(action, instant);
  }

  const loopSteps = draft ? [
    { label: "1. Attempt", done: Boolean(draft.topic.trim() && draft.reference.trim()) },
    { label: "2. Mark & first lost mark", done: Boolean(draft.earned !== "" || draft.firstLostMark.trim() || draft.errors.length > 0) },
    { label: "3. Repair & rewrite", done: Boolean(draft.rewrite.trim() || draft.repairAt || draft.errors.some((item) => item.repaired)) },
    { label: "4. Fresh transfer", done: Boolean(draft.transferQuestion.trim() && draft.transferAnswer.trim()) },
    { label: "5. Delayed retest (24–72h)", done: Boolean(draft.retestedAt && draft.retestResult.trim()) },
  ] : [];
  const attentionMessage = (code: string, topic: string, family?: string) => {
    if (code === "retest-overdue") return `Retest overdue · ${topic}`;
    if (code === "retest-due") return `Retest due · ${topic}`;
    if (code === "retest-draft") return `Finish the delayed retest record · ${topic}`;
    if (code === "retest-unscheduled") return `Schedule a retest after repair · ${topic}`;
    if (code === "awaiting-mark") return `Mark this finished attempt · ${topic}`;
    if (code === "partial-mark") return `Complete the missing mark value · ${topic}`;
    if (code === "unfinished-attempt") return `Continue unfinished work · ${topic}`;
    return `Review the recurring ${familyLabel(family || "other")} error family`;
  };

  return <main className={styles.shell}>
    <a className={styles.skipLink} href="#journal-editor">Skip to the record form</a>
    <header className={styles.header}>
      <div>
        <p className={styles.eyebrow}>PRIVATE · BIOLOGY · POWERHOUSE</p>
        <h1>Exam work journal</h1>
        <p className={styles.lede}>Record the attempt, identify the first lost mark, repair it, then schedule a fresh retest.</p>
      </div>
      <div className={styles.headerActions}>
        <Link className={styles.backLink} href="/" prefetch={false} target="_top">Back to Powerhouse</Link>
        <button type="button" className={styles.secondary} onClick={beginNew} disabled={status !== "ready" || !serverNow || saving}>New record</button>
      </div>
    </header>

    {preservedCount > 0 && <p className={styles.preservation} role="status" aria-live="polite">
      {preservedCount} records need recovery. Their originals and saved revisions are preserved.
    </p>}
    {invalidCount > 0 && <p className={styles.preservation} role="status">
      {invalidCount} returned {invalidCount === 1 ? "record was" : "records were"} not editable because its saved shape needs review. No changes were made to it.
    </p>}

    {status === "loading" && <p className={styles.notice} role="status">Opening your private journal…</p>}
    {status === "failed" && <section className={styles.notice} role="alert">
      <p>{message}</p>
      <button type="button" className={styles.secondary} onClick={() => void load()}>Retry loading</button>
    </section>}

    {status === "ready" && <>
      <section className={styles.summary} aria-label="Journal summary">
        <div className={styles.summaryHeading}><div><p className={styles.eyebrow}>WHAT NEEDS ATTENTION</p><h2>Your next useful step</h2></div><span className={styles.count}>{currentFilterSummary?.totalCount ?? 0} records in view</span></div>
        <div className={styles.metricGrid}>
          <div><strong>{currentFilterSummary?.unfinishedCount ?? 0}</strong><span>unfinished attempts</span></div>
          <div><strong>{currentFilterSummary?.awaitingMarkCount ?? 0}</strong><span>finished, awaiting marks</span></div>
          <div><strong>{currentFilterSummary?.partialMarkCount ?? 0}</strong><span>partial marks</span></div>
          <div><strong>{currentFilterSummary?.scoredCount ?? 0}</strong><span>scored practice</span></div>
          <div><strong>{currentFilterSummary?.retest.dueCount ?? 0}</strong><span>retests due</span></div>
          <div><strong>{currentFilterSummary?.retest.draftCount ?? 0}</strong><span>unfinished retest records</span></div>
          <div><strong>{currentFilterSummary?.preparationCount ?? 0}</strong><span>preparation records</span></div>
          <div><strong>{currentFilterSummary?.finishedTimedCount ?? 0}</strong><span>completed timed attempts</span></div>
        </div>
        <div className={styles.queue}>
          <h3>Action queue</h3>
          <div className={styles.queueViews} aria-label="Follow-up views" role="group">
            <button type="button" className={styles.secondary} aria-pressed={viewFilter === "needs-marks"}
              onClick={() => openFollowUp("needs-marks")}>Finish marking</button>
            <button type="button" className={styles.secondary} aria-pressed={viewFilter === "due-retests"}
              onClick={() => openFollowUp("due-retests")}>Due retests</button>
            <button type="button" className={styles.secondary} aria-pressed={viewFilter === "unfinished-retests"}
              onClick={() => openFollowUp("unfinished-retests")}>Unfinished retest records</button>
          </div>
          {!currentFilterSummary?.attention.length ? <p className={styles.muted}>No follow-up is due in this filtered view.</p> : <ol>
            {currentFilterSummary.attention.slice(0, 8).map((item, index) => {
              const targetId = item.id || item.recordIds?.[0];
              const target = targetId ? rows.find((row) => row.id === targetId) : undefined;
              return <li key={`${item.code}-${item.id ?? item.family}-${index}`}>
                <span>{attentionMessage(item.code, item.topic, item.family)}{item.reference && <small>{item.reference}</small>}</span>
                {target && <button type="button" className={styles.textButton} onClick={() => selectRow(target)}>Open record</button>}
              </li>;
            })}
          </ol>}
        </div>
        {Boolean(currentFilterSummary?.recurringErrorFamilies.length) && <div className={styles.patternReview}>
          <h3>Repeated error families</h3>
          <p className={styles.muted}>A shared family is a broad pattern; it does not mean the same marking point was missed.</p>
          <ul>{currentFilterSummary?.recurringErrorFamilies.map((item) => <li key={item.family}>{familyLabel(item.family)} · {item.recordCount} attempts</li>)}</ul>
        </div>}
        {Boolean(currentFilterSummary?.recurringMarkingPoints.length) && <div className={styles.patternReview}>
          <h3>Same marking point missed again</h3>
          {currentFilterSummary?.recurringMarkingPoints.map((item) => <section className={styles.patternCard} key={`${item.family}-${item.point}`}>
            <strong>{familyLabel(item.family)} · {item.recordCount} attempts</strong>
            <p>{item.point}</p>
            <div className={styles.affectedRecords} aria-label={`Affected Biology attempts for ${item.point}`}>
              {item.ids.map((id) => {
                const row = rows.find((candidate) => candidate.id === id);
                return row && <button type="button" className={styles.textButton} key={id} onClick={() => selectRow(row)} disabled={saving}>Open {row.record.topic} — {row.record.reference}</button>;
              })}
            </div>
          </section>)}
        </div>}
      </section>

      <section className={styles.workspace} aria-label="Biology journal records and editor">
        <aside className={styles.recordsPane} aria-labelledby="records-title">
          <div className={styles.paneHeading}><div><p className={styles.eyebrow}>YOUR RECORDS</p><h2 id="records-title" ref={recordsHeading} tabIndex={-1}>Find an attempt</h2></div><span className={styles.count}>{filteredRows.length}</span></div>
          <div className={styles.filters}>
            <label>Search records<input value={search} onChange={(event) => setSearch(event.target.value)} type="search" placeholder="Topic, reference, or first lost mark" /></label>
            <label>Show records<select aria-label="Show records" value={viewFilter} onChange={(event) => setViewFilter(event.target.value)}>
              <option value="all">All work</option>
              <option value="unfinished-essays">Unfinished essays</option>
              <option value="needs-marks">Awaiting or partial marks</option>
              <option value="due-retests">Due retests</option>
              <option value="unfinished-retests">Unfinished retest records</option>
              <option value="repair-follow-up">Repair and retest follow-up</option>
              <option value="recurring-errors">Recurring marking-point errors</option>
              <option value="completed-exam-work">Completed exam work</option>
              <option value="preparation">Preparation</option>
            </select></label>
            <label>Exact topic<select value={topicFilter} onChange={(event) => setTopicFilter(event.target.value)}><option value="">All topics</option>{topicOptions.map((topic) => <option key={topic} value={topic}>{topic}</option>)}</select></label>
            <div className={styles.dateFilters}>
              <label>From · Colombo date<input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /></label>
              <label>Through · Colombo date<input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} /></label>
            </div>
            {dateRangeError && <p className={styles.inlineError} role="alert">Start date must be on or before end date.</p>}
            {(viewFilter !== "all" || topicFilter || search || fromDate || toDate) && <div>
              <button type="button" className={styles.textButton} onClick={clearFilters}>Clear filters</button>
            </div>}
          </div>
          <div className={styles.recordList} aria-live="polite">
            {filteredRows.length === 0 ? <div className={styles.emptyList}><p>{rows.length ? "No records match these filters." : "Your journal is ready for your first Biology attempt."}</p></div> : filteredRows.map((row) => <article key={row.id} className={`${styles.recordCard} ${activeId === row.id ? styles.recordCardActive : ""}`}>
              <button type="button" className={styles.recordButton} onClick={() => selectRow(row)} disabled={saving} aria-current={activeId === row.id ? "true" : undefined}>
                <span className={styles.recordMeta}>{row.record.kind} · {row.record.sourceType === "official" ? "official source" : row.record.sourceType === "original" ? "original practice" : "other source"}</span>
                <strong>{row.record.topic}</strong>
                <span>{row.record.reference}{row.record.paperYear ? ` · ${row.record.paperYear}` : ""}</span>
                <span className={styles.recordStatus}>{stateLabel(row.record)}</span>
                <span className={styles.recordDate}>{displayDate(row.record.attemptedAt)}</span>
              </button>
            </article>)}
          </div>
        </aside>

        <section className={styles.editorPane} id="journal-editor" aria-labelledby="editor-title" tabIndex={-1}>
          {!draft ? <div className={styles.editorEmpty}>
            <p className={styles.eyebrow}>ATTEMPT → MARK → REPAIR → RETEST</p>
            <h2 id="editor-title">Start with a real question</h2>
            <p>Record only what you attempted. You can save unfinished work without marks, then return after checking the marking scheme.</p>
            <button type="button" className={styles.primary} onClick={beginNew}>Create a Biology record</button>
          </div> : <form onSubmit={saveDraft} noValidate>
            <div className={styles.editorHeading}>
              <div><p className={styles.eyebrow}>{baseRecord ? `SAVED REVISION ${baseRevision}` : "NEW PRIVATE RECORD"}</p><h2 id="editor-title">Attempt and diagnosis</h2></div>
              <span className={`${styles.saveBadge} ${dirty ? styles.saveBadgeDirty : ""}`}>{saving ? "Saving…" : conflicted ? "Revision conflict" : dirty ? "Unsaved changes" : "Saved"}</span>
            </div>
            <p className={styles.formHint}>Blank marks stay blank; zero is a score you enter deliberately. Unfinished work can be saved before marking. Biology Academy practice inputs remain transient; only this form is saved when you press the button.</p>
            <ol className={styles.loopStepper} aria-label="Attempt to delayed retest progress">
              {loopSteps.map((step) => <li key={step.label} className={step.done ? styles.loopStepDone : styles.loopStepPending}>
                <span aria-hidden="true">{step.done ? "✓" : "○"}</span>
                <span>{step.label}</span>
              </li>)}
            </ol>

            <fieldset className={styles.fieldset}>
              <legend>Attempt details</legend>
              <div className={styles.formGrid}>
                <label>Record type<select value={draft.kind} onChange={(event) => updateField("kind", event.target.value as BiologyPracticeRecord["kind"])}>{KINDS.map((kind) => <option key={kind} value={kind}>{kind === "mcq" ? "MCQ" : kind[0].toUpperCase() + kind.slice(1)}</option>)}</select></label>
                <label>Source<select value={draft.sourceType} onChange={(event) => updateField("sourceType", event.target.value as BiologyPracticeRecord["sourceType"])}>{SOURCE_TYPES.map((source) => <option key={source} value={source}>{source === "official" ? "Official paper" : source === "original" ? "My own practice" : "Other"}</option>)}</select></label>
                <label>Paper year <span className={styles.optional}>{draft.sourceType === "official" ? "required for official papers" : "optional"}</span><input required={draft.sourceType === "official"} inputMode="numeric" maxLength={4} value={draft.paperYear} onChange={(event) => updateField("paperYear", event.target.value)} placeholder="e.g. 2024" aria-invalid={issuesFor("paperYear").length > 0} aria-describedby={issuesFor("paperYear").length ? issueId("paperYear") : undefined} /></label>
                <label>Attempt date and time · Sri Lanka<input type="datetime-local" value={localDateTime(draft.attemptedAt)} onChange={(event) => updateField("attemptedAt", fromLocalDateTime(event.target.value))} aria-invalid={issuesFor("attemptedAt").length > 0} aria-describedby={issuesFor("attemptedAt").length ? issueId("attemptedAt") : undefined} /></label>
                <label className={styles.wide}>Topic<input required maxLength={160} value={draft.topic} onChange={(event) => updateField("topic", event.target.value)} placeholder="e.g. Transport in plants" aria-invalid={issuesFor("topic").length > 0} aria-describedby={issuesFor("topic").length ? issueId("topic") : undefined} /></label>
                <label className={styles.wide}>Paper / question reference<input required maxLength={240} value={draft.reference} onChange={(event) => updateField("reference", event.target.value)} placeholder="e.g. 2024 Paper II, Question 3(b)" aria-invalid={issuesFor("reference").length > 0} aria-describedby={issuesFor("reference").length ? issueId("reference") : undefined} /></label>
                <label className={styles.wide}>Original answer <span className={styles.optional}>optional; unfinished responses are welcome</span><textarea rows={5} maxLength={30000} value={draft.attemptAnswer} onChange={(event) => updateField("attemptAnswer", event.target.value)} placeholder="Keep your first attempt here before checking the marking scheme." /></label>
                <label>Completion<select value={draft.completion} onChange={(event) => updateField("completion", event.target.value as BiologyPracticeRecord["completion"])}>{COMPLETIONS.map((value) => <option key={value} value={value}>{value === "finished" ? "Finished attempt" : "Unfinished work"}</option>)}</select></label>
                <label>Measured time · minutes<input type="number" min="0.1" step="0.1" value={draft.durationMinutes} onChange={(event) => updateField("durationMinutes", event.target.value)} placeholder="Leave blank if unknown" /></label>
              </div>
              <div className={styles.timer}>
                <button type="button" className={styles.secondary} onClick={toggleTimer} disabled={saving}>{timerRunning ? "Pause timer" : timerHasWork ? "Resume timer" : "Start timer"}</button>
                <span role="timer" aria-label="Elapsed attempt time" aria-live="off">{timerLabel}</span>
                <button type="button" className={styles.secondary} onClick={useTimerReading} disabled={saving || !measuredMinutes}>{draft.durationMinutes ? "Replace entered time" : "Use timer reading"}</button>
                <span className={styles.muted}>Pausing retains elapsed time. Saving uses the timer reading when measured minutes is blank.</span>
              </div>
              {(issuesFor("paperYear").length > 0 || issuesFor("attemptedAt").length > 0 || issuesFor("topic").length > 0 || issuesFor("reference").length > 0) && <ul className={styles.fieldIssues}>{[...issuesFor("paperYear"), ...issuesFor("attemptedAt"), ...issuesFor("topic"), ...issuesFor("reference")].map((issue, index) => <li id={issueId(issue.path)} key={`${issue.path}-${index}`}>{issue.message}</li>)}</ul>}
            </fieldset>

            <fieldset className={styles.fieldset}>
              <legend>First mark and diagnosis</legend>
              <div className={styles.formGrid}>
                <label className={styles.wide}>First lost mark / first point where the answer broke <span className={styles.optional}>optional while drafting</span><textarea rows={3} maxLength={4000} value={draft.firstLostMark} onChange={(event) => updateField("firstLostMark", event.target.value)} placeholder="What was the first mark or reasoning step you lost?" /></label>
                <label>Marks earned <span className={styles.optional}>leave blank if not marked</span><input type="number" min="0" step="any" value={draft.earned} onChange={(event) => updateField("earned", event.target.value)} placeholder="Unknown" /></label>
                <label>Marks possible <span className={styles.optional}>leave blank if unknown</span><input type="number" min="0.1" step="any" value={draft.possible} onChange={(event) => updateField("possible", event.target.value)} placeholder="Unknown" /></label>
              </div>
              <div className={styles.diagnosisHeading}><div><h3>Marking-point errors</h3><p>Describe the missed point, classify its cause, then mark it repaired only after targeted practice.</p></div><button type="button" className={styles.secondary} onClick={addError}>Add diagnosis</button></div>
              {draft.errors.length === 0 ? <p className={styles.muted}>No error recorded yet. Add one after strict marking identifies a real lost point.</p> : <div className={styles.errorList}>{draft.errors.map((item, index) => <fieldset className={styles.errorCard} key={`error-${index}`}>
                <legend>Diagnosis {index + 1}</legend>
                <label>Error family<select value={item.family} onChange={(event) => updateError(index, "family", event.target.value as BiologyPracticeErrorFamily)}>{ERROR_FAMILIES.map((family) => <option value={family} key={family}>{familyLabel(family)}</option>)}</select></label>
                <label>Missed marking point<textarea rows={2} maxLength={1000} value={item.point} onChange={(event) => updateError(index, "point", event.target.value)} placeholder="What exact point did the scheme require?" /></label>
                <label className={styles.checkboxLabel}><input type="checkbox" checked={item.repaired} onChange={(event) => updateError(index, "repaired", event.target.checked)} /> Repaired through targeted practice</label>
                <button type="button" className={styles.removeButton} onClick={() => removeError(index)} aria-label={`Remove diagnosis ${index + 1}`}>Remove diagnosis</button>
              </fieldset>)}</div>}
            </fieldset>

            <details className={styles.disclosure} open={Boolean(draft.firstLostMark.trim() || draft.errors.length > 0 || draft.rewrite || draft.transferQuestion || draft.transferAnswer)}>
              <summary>Closed-book rewrite and fresh transfer</summary>
              <div className={styles.formGrid}>
                <label className={styles.wide}>Closed-book rewrite<textarea rows={4} maxLength={12000} value={draft.rewrite} onChange={(event) => updateField("rewrite", event.target.value)} placeholder="Rewrite from memory using precise marking-scheme language." /></label>
                <label className={styles.wide}>Fresh transfer question<textarea rows={3} maxLength={12000} value={draft.transferQuestion} onChange={(event) => updateField("transferQuestion", event.target.value)} placeholder="Record a new question that tests the repaired idea." /></label>
                <label className={styles.wide}>Closed-book transfer answer<textarea rows={4} maxLength={12000} value={draft.transferAnswer} onChange={(event) => updateField("transferAnswer", event.target.value)} placeholder="Attempt the transfer without notes, then mark it." /></label>
              </div>
            </details>

            <details className={styles.disclosure} open={Boolean(draft.firstLostMark.trim() || draft.errors.length > 0 || draft.repairAt || draft.retestDueAt || draft.retestedAt || draft.retestResult)}>
              <summary>Repair and delayed retest</summary>
              <p className={styles.formHint}>Schedule a retest 24–72 hours after repair. Keep the result blank until you have attempted the retest.</p>
              <div className={styles.quickSchedule} role="group" aria-label="Quick Sri Lanka repair and retest scheduling">
                <button type="button" className={styles.secondary} onClick={() => recordQuickRetestTime("repairAt")} disabled={!serverNow || saving}>Set repair = now (Colombo)</button>
                {retestChoices.map(({ hours, time }) => <button type="button" className={styles.secondary} key={hours}
                  disabled={saving} aria-pressed={draft.retestDueAt === time}
                  onClick={() => { if (privateAvailable() && !inFlightSave.current) updateField("retestDueAt", time); }}>
                  {hours} hours · {displayDate(time)}
                </button>)}
                <button type="button" className={styles.secondary} onClick={() => recordQuickRetestTime("retestedAt")} disabled={!canLogDelayedRetestNow || saving}>Log retest = now</button>
              </div>
              {repairWindow && <p className={styles.muted}>24–72h window in Sri Lanka: {displayDate(repairWindow.earliestAt)} through {displayDate(repairWindow.latestAt)}.</p>}
              <div className={styles.formGrid}>
                <label>Repair completed at · Sri Lanka<input type="datetime-local" value={localDateTime(draft.repairAt)} onChange={(event) => updateField("repairAt", fromLocalDateTime(event.target.value))} /></label>
                <label>Retest due at · Sri Lanka<input type="datetime-local" value={localDateTime(draft.retestDueAt)} onChange={(event) => updateField("retestDueAt", fromLocalDateTime(event.target.value))} /></label>
                <label>Retest attempted at · Sri Lanka<input type="datetime-local" value={localDateTime(draft.retestedAt)} onChange={(event) => updateField("retestedAt", fromLocalDateTime(event.target.value))} /></label>
                <label className={styles.wide}>Retest result<textarea rows={3} maxLength={12000} value={draft.retestResult} onChange={(event) => updateField("retestResult", event.target.value)} placeholder="Record the actual result after the delayed attempt." /></label>
              </div>
            </details>

            {fieldIssues.length > 0 && <div className={styles.validation} role="alert" aria-live="assertive"><strong>Review before saving</strong><ul>{fieldIssues.map((issue, index) => <li key={`${issue.path}-${index}`}><span>{issue.path}: </span>{issue.message}</li>)}</ul></div>}
            {message && <p className={conflicted ? styles.conflict : styles.saveMessage} role={conflicted ? "alert" : "status"} aria-live="polite">{message}</p>}
            {conflicted && <section className={styles.conflictHelp} aria-labelledby="revision-review-title">
              <h3 id="revision-review-title">Review the newer saved revision</h3>
              <button type="button" className={styles.secondary} onClick={() => void loadRevisionReview()} disabled={reviewLoading}>
                {reviewLoading ? "Loading comparison…" : review ? "Refresh comparison" : "Compare saved revision"}
              </button>
              {reviewMessage && <p role="status">{reviewMessage}</p>}
              {review && (reviewStale ? <p role="status">This draft changed. Refresh the comparison before applying it.</p> : <>
                <p>Saved revision {review.latest.revision}. Changes made in just one tab are kept. Choose a value for fields changed differently in both tabs.</p>
                {review.plan.savedFields.length > 0 && <p>Changes from the saved revision to retain: {review.plan.savedFields.map((key) => reviewLabels[key]).join(", ")}.</p>}
                {review.plan.conflicts.map(({ key, mine, saved }) => <fieldset className={styles.revisionChoice} key={key}>
                  <legend>{reviewLabels[key]}</legend>
                  <label><input type="radio" name={`revision-${key}`} checked={reviewChoices[key] === "draft"}
                    onChange={() => setReviewChoices((current) => ({ ...current, [key]: "draft" }))} />
                    <span>Keep my draft <span className={styles.revisionValue}>{revisionValue(key, mine)}</span></span>
                  </label>
                  <label><input type="radio" name={`revision-${key}`} checked={reviewChoices[key] === "saved"}
                    onChange={() => setReviewChoices((current) => ({ ...current, [key]: "saved" }))} />
                    <span>Use saved value <span className={styles.revisionValue}>{revisionValue(key, saved)}</span></span>
                  </label>
                </fieldset>)}
                <button type="button" className={styles.secondary} onClick={applyRevisionReview} disabled={reviewIncomplete}>Apply comparison to draft</button>
              </>)}
            </section>}
            <div className={styles.saveActions}>
              <button type="submit" className={styles.primary} disabled={saving || conflicted || !canSave || !privateAvailable()}>{saving ? "Saving…" : "Save this revision"}</button>
              {selected && <span className={styles.muted}>This updates the same record as a new saved revision; it does not create a duplicate.</span>}
            </div>
          </form>}
        </section>
      </section>
    </>}
  </main>;
}
