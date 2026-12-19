// The crew runner's decision core: Seam S, revision seam5, in docs/crew/2026-12-17-loop-runway.md.
// Pure: no file, clock or process access. `now` is epoch milliseconds. Inputs are never mutated.
// Every doubt ends in no action: a value this file does not recognise is a reason to stop, idle or skip.
import { RUNWAY_EXITS } from '../kit/batch-status.mjs';

export const DEFAULT_CAPS = Object.freeze({ maxLaunches: 4, maxResumesPerBatch: 2, maxTakeoversPerBatch: 1,
  takeoverAfterMinutes: 15, claimMinutes: 20, maxLeads: 1 });
const CAP_KEYS = Object.keys(DEFAULT_CAPS);
const MAX_CAP = 10_000;
const MINUTE = 60_000;
/** T3 thread ids: a UUID, `mcp:launch:<hex>`, `thread:project:<uuid>:<uuid>`, or a delegated-task id with %3A in it.
 * Anything else is never printed as a thread to act on. */
export const THREAD_ID = /^[A-Za-z0-9][A-Za-z0-9_:%.-]{0,255}$/;
export const ARM_ID = /^[A-Za-z0-9]{1,40}$/;
const ACTION_ID = /^runner-[A-Za-z0-9]{1,40}-\d{1,9}$/;
/** An absolute batch file path with no character a shell could read as syntax. His folders may hold spaces;
 * the file name itself may not: an agent writes it, and the runner prints it. */
const SAFE_BATCH = /^\/[\p{L}\p{N} _.+@()/-]+\/[A-Za-z0-9._-]+\.md$/u;
const RUNWAY_STATUSES = new Set(['planning', 'building', 'evaluating']);
const PEOPLE = new Set(['stefano', 'client', 'partner']);
const BUSY = new Set(['preparing', 'queued', 'starting', 'running', 'waiting']);
const STOPPED = new Set(['interrupted', 'cancelled', 'rolled_back']);
const RESTED = new Set(['idle', 'completed']);
const SWAP = { claudeAgent: 'codex', codex: 'claudeAgent' };

export const isPlain = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)
  && Object.getPrototypeOf(v) === Object.prototype;
const isCount = (v, min = 0) => Number.isSafeInteger(v) && v >= min && v <= MAX_CAP;
const isTime = (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const exactKeys = (o, keys) => isPlain(o) && Object.keys(o).length === keys.length && keys.every((k) => Object.hasOwn(o, k));
const own = (o, k) => (Object.hasOwn(o, k) ? o[k] : undefined);
const threadOrNull = (v) => v === null || (typeof v === 'string' && THREAD_ID.test(v));

// ---- the state file ----

const countMap = (m) => isPlain(m) && Object.entries(m).every(([k, v]) => SAFE_BATCH.test(k) && isCount(v));
const handoffOk = (h) => exactKeys(h, ['id', 'at', 'from', 'thread']) && typeof h.id === 'string'
  && ACTION_ID.test(h.id) && isTime(h.at) && threadOrNull(h.from) && threadOrNull(h.thread);

/** True only for a state object with exactly the Seam S shape and sane values. */
export function validState(s) {
  if (!exactKeys(s, ['armId', 'until', 'caps', 'counters', 'handoffs'])) return false;
  if (typeof s.armId !== 'string' || !ARM_ID.test(s.armId) || !isTime(s.until)) return false;
  if (!exactKeys(s.caps, CAP_KEYS) || !CAP_KEYS.every((k) => isCount(s.caps[k], k === 'maxLeads' ? 1 : 0))) return false;
  const c = s.counters;
  if (!exactKeys(c, ['issued', 'launches', 'resumes', 'takeovers']) || !isCount(c.issued) || !isCount(c.launches)) return false;
  if (!countMap(c.resumes) || !countMap(c.takeovers)) return false;
  return isPlain(s.handoffs) && Object.entries(s.handoffs).every(([k, h]) => SAFE_BATCH.test(k) && handoffOk(h));
}

export const armedAt = (state, now) => validState(state) && now < Date.parse(state.until);

// ---- batch rows ----

/** A short name for a batch that is safe to put in a sentence. */
export function label(row) {
  const clean = (v) => String(v ?? '').replace(/[^\p{L}\p{N}._-]/gu, '?').slice(0, 80);
  return `${clean(row.project)}/${clean(String(row.file ?? '').split('/').pop())}`;
}

/** null when the row is a runway batch; 'none' when it never asked to be one; else why it is not one. */
export function candidacy(row) {
  if (!isPlain(row) || row.runway !== 'approved') return 'none';
  if (row.state !== 'PASS') return 'its status block does not pass batch-status';
  if (row.open !== true) return 'none';
  if (row.waiting_on !== 'none') return `it waits on ${PEOPLE.has(row.waiting_on) ? row.waiting_on : 'a person'}`;
  if (!RUNWAY_STATUSES.has(row.status)) return `its status is ${['waiting', 'paused'].includes(row.status) ? row.status : 'not runnable'}`;
  if (!RUNWAY_EXITS.includes(row.exit)) return `its exit is not ${RUNWAY_EXITS.join(', ')}`;
  if (row.design === true && row.exit === 'pr') return 'it has design cards, so its unattended exit is preview at most';
  if (typeof row.file !== 'string' || !SAFE_BATCH.test(row.file)) return 'its file name has characters the runner will not print';
  return null;
}

const repoOf = (file) => String(file).split('/').slice(0, -3).join('/');
/** One batch is one file name in one repo. Worktrees of a repo share `repoKey` (its git folder). */
const batchKey = (row) => `${row.repoKey ?? repoOf(row.file)}\n${String(row.file).split('/').pop()}`;

/** The runway batches, in order. A row that asked for the runway and may not have it gets a digest line. */
function runwayRows(rows, digest) {
  const copies = new Map();
  for (const row of rows) if (typeof row.file === 'string') copies.set(batchKey(row), (copies.get(batchKey(row)) ?? 0) + 1);
  const refusal = (row) => {
    const why = candidacy(row);
    if (why !== null) return why;
    const n = copies.get(batchKey(row));
    return n > 1 ? `it exists in ${n} checkouts of one repo and the runner will not choose one` : null;
  };
  const runway = rows.filter((row) => {
    const why = refusal(row);
    if (why !== null && why !== 'none') digest.push(`${label(row)} has runway approved, but ${why}.`);
    return why === null;
  });
  return runway.sort(runwayOrder);
}

/** The lead thread of a batch, handoff-aware. source: batch, handoff, pending (launched, not claimed) or none.
 * `former` is the lead a takeover took the batch from. It can be reopened and take the lease back (Feature
 * Loop, Lease); the batch file then names it again, so it is watched for as long as the handoff applies. */
export function leadOf(row, handoffs) {
  const h = isPlain(handoffs) ? own(handoffs, row.file) : undefined;
  const thread = row.thread ?? null;
  if (h && thread === h.from) return { thread: h.thread, source: h.thread ? 'handoff' : 'pending', handoff: h, former: h.from };
  return { thread, source: thread ? 'batch' : 'none', handoff: null, former: null };
}

const orderOf = (row) => {
  const n = row.order === null || row.order === undefined || row.order === '' ? NaN : Number(row.order);
  return Number.isFinite(n) ? n : null;
};
/** Runway order: a batch with `order` first (lowest first), then the oldest `updated`, then the file name. */
export function runwayOrder(a, b) {
  const [x, y] = [orderOf(a), orderOf(b)];
  if (x !== y) return x === null ? 1 : y === null ? -1 : x < y ? -1 : 1;
  const [u, v] = [Date.parse(a.updated), Date.parse(b.updated)].map((t) => (Number.isNaN(t) ? Infinity : t));
  if (u !== v) return u < v ? -1 : 1;
  return String(a.file) < String(b.file) ? -1 : String(a.file) > String(b.file) ? 1 : 0;
}

// ---- threads and cards ----

const absentOr = (v, type) => v === undefined || v === null || typeof v === type;
/** The fields a thread state may carry, each with the type T3 gives it. */
const threadShapeOk = (t) => isPlain(t) && typeof t.status === 'string' && absentOr(t.waitingForInput, 'boolean')
  && absentOr(t.pendingRequestCount, 'number') && absentOr(t.blockedOnThreadWait, 'boolean')
  && (absentOr(t.pendingBackgroundTasks, 'number') || Array.isArray(t.pendingBackgroundTasks));
const hasBackground = (bg) => (Array.isArray(bg) ? bg.length > 0 : bg > 0);

function threadClass(t) {
  if (!threadShapeOk(t)) return 'unknown';
  if (BUSY.has(t.status) || t.blockedOnThreadWait === true || hasBackground(t.pendingBackgroundTasks)) return 'busy';
  if (t.waitingForInput === true || t.pendingRequestCount > 0) return 'needsHim';
  if (STOPPED.has(t.status)) return 'stopped';
  if (t.status === 'failed') return 'failed';
  return RESTED.has(t.status) ? 'rested' : 'unknown';
}

/** ready, blocked, held (only running cards) or error. null cards means the file has no crew block. */
function cardsWork(cards) {
  if (cards === null) return 'ready';
  if (!isPlain(cards) || Object.hasOwn(cards, 'error')) return 'error';
  const lists = ['dispatch', 'lead', 'blocked', 'reconcile'].map((k) => own(cards, k));
  if (!lists.every(Array.isArray) || typeof cards.complete !== 'boolean') return 'error';
  const [dispatch, lead, blocked, reconcile] = lists;
  if (dispatch.length || lead.length || reconcile.length || cards.complete) return 'ready';
  return blocked.length ? 'blocked' : 'held';
}

// ---- one running batch ----

const minutesSince = (iso, now) => (now - Date.parse(iso)) / MINUTE;

function pendingLead(row, handoff, caps, now) {
  if (minutesSince(handoff.at, now) < caps.claimMinutes) return { kind: 'claiming', busy: true };
  return { kind: 'unclaimed', line: `${label(row)} was launched at ${handoff.at} but no thread claimed it; the runner will not launch it again in this arming.` };
}

function failedLead(row, t, caps, now) {
  const age = isTime(t.updatedAt) ? minutesSince(t.updatedAt, now) : NaN;
  if (!Number.isFinite(age)) return { kind: 'unknown', busy: true, line: `${label(row)} has a failed lead with no valid updatedAt.` };
  return age < caps.takeoverAfterMinutes ? { kind: 'failing', busy: true } : { kind: 'failed', age };
}

/** After a takeover the earlier lead may be back. At work, or with no readable state, it is this batch's busy
 * lead: nothing may go to the new one. */
function formerLead(row, former, thread, threads) {
  const cls = former === null ? null : threadClass(own(threads, former));
  if (cls !== 'busy' && cls !== 'unknown') return null;
  const what = cls === 'busy' ? 'is at work again' : 'has no readable state';
  return { thread: thread ?? former, kind: cls, busy: true, line: `${label(row)}: the earlier lead thread ${former} ${what}; the runner sends nothing to this batch.` };
}

/** Classify one running batch: kind, whether it counts as a busy lead, and a digest line when a person must look. */
function assess(row, state, threads, now) {
  const { thread, handoff, former } = leadOf(row, state.handoffs);
  const back = formerLead(row, former, thread, threads);
  if (back) return back;
  if (!thread) return pendingLead(row, handoff, state.caps, now);
  const name = label(row);
  if (!THREAD_ID.test(thread)) return { kind: 'unknown', busy: true, line: `${name} names a lead thread that is not a valid thread id.` };
  const t = own(threads, thread);
  const cls = threadClass(t);
  const base = { thread, cards: cardsWork(row.cards) };
  if (cls === 'unknown') return { ...base, kind: 'unknown', busy: true, line: `${name} has no readable state for lead thread ${thread}.` };
  if (cls === 'busy') return { ...base, kind: 'busy', busy: true };
  if (cls === 'needsHim') return { ...base, kind: 'held', line: `${name}: lead thread ${thread} waits for Stefano's input.` };
  if (cls === 'stopped') return { ...base, kind: 'held', line: `${name}: lead thread ${thread} was stopped by hand (${t.status}).` };
  if (base.cards === 'error') return { ...base, kind: 'held', line: `${name}: check.mjs cannot read its crew block.` };
  if (cls === 'failed') return { ...base, ...failedLead(row, t, state.caps, now), provider: SWAP[t.providerInstanceId] ?? 'claudeAgent' };
  return { ...base, kind: 'rested' };
}

// ---- leads outside the runway queue ----

const SETTLE_MINUTES = 30;

const threadIds = (ids) => ids.filter((id) => typeof id === 'string' && THREAD_ID.test(id));
/** Every thread that may hold a batch's lease: its lead, and after a takeover the earlier lead. */
const leadThreads = (row, handoffs) => { const { thread, former } = leadOf(row, handoffs); return threadIds([thread, former]); };

/** The lead threads of a batch outside the runway queue whose lead may still be at work in its checkout: any
 * open or broken batch that names one, and a closed batch whose file changed in the last 30 minutes (the lead
 * may still commit and report). The file time is used, not `updated`: a lead can forget that field. */
function holderThreads(row, handoffs, now) {
  if (typeof row.file !== 'string') return [];
  const live = row.open === true || row.state === 'FAIL';
  return live || (isTime(row.changed) && minutesSince(row.changed, now) < SETTLE_MINUTES) ? leadThreads(row, handoffs) : [];
}

/** The rows outside the queue with a lead that is busy or has no readable state (the safe side). Each holds its
 * repo; one that was a runway batch also counts as a busy lead. */
function holders(outside, ctx, threads) {
  return outside.filter((row) => {
    const classes = holderThreads(row, ctx.state.handoffs, ctx.now).map((id) => [id, threadClass(own(threads, id))]);
    for (const [id, cls] of classes) if (cls === 'unknown') ctx.digest.push(`${label(row)}: lead thread ${id} has no readable state; its repo is held.`);
    return classes.some(([, cls]) => cls === 'busy' || cls === 'unknown');
  });
}

/** Every thread id a tick needs a state for: each runway batch's leads, then each lead outside the queue. */
export function watchedThreads(rows, handoffs, now) {
  const plain = rows.filter(isPlain);
  const queued = plain.filter((row) => candidacy(row) === null);
  return [...new Set([...queued.flatMap((row) => leadThreads(row, handoffs)),
    ...plain.filter((row) => !queued.includes(row)).flatMap((row) => holderThreads(row, handoffs, now))])];
}

// ---- issuing an action ----

/** A copy of the state with the counters raised and, for launch and takeover, a handoff opened. */
function issue(state, kind, row, now) {
  const next = structuredClone(state);
  const c = next.counters;
  c.issued += 1;
  const id = `runner-${next.armId}-${c.issued}`;
  if (kind === 'resume') c.resumes[row.file] = (own(c.resumes, row.file) ?? 0) + 1;
  if (kind === 'takeover') c.takeovers[row.file] = (own(c.takeovers, row.file) ?? 0) + 1;
  if (kind !== 'resume') {
    c.launches += 1;
    next.handoffs[row.file] = { id, at: new Date(now).toISOString(), from: row.thread ?? null, thread: null };
  }
  return { id, state: next };
}

const blank = { id: null, batch: null, thread: null, provider: null };
const quiet = (action, reason, digest, state) => ({ action, ...blank, reason, digest, state });

function act(action, { row, thread = null, provider = null, reason }, ctx) {
  const { id, state } = issue(ctx.state, action, row, ctx.now);
  return { action, id, batch: row.file, thread, provider, reason, digest: ctx.digest, state };
}

/** True, with a digest line, when a lead outside the queue holds the repo this batch's lead would work in. */
function heldElsewhere(row, ctx) {
  if (!ctx.heldRepos.has(repoOf(row.file))) return false;
  ctx.digest.push(`${label(row)}: another lead is at work in its repo; the runner keeps one lead per repo.`);
  return true;
}

function tryTakeover(running, ctx) {
  const { caps, counters } = ctx.state;
  for (const { row, a } of running.filter((r) => r.a.kind === 'failed')) {
    if (heldElsewhere(row, ctx)) continue;
    const taken = own(counters.takeovers, row.file) ?? 0;
    if (taken >= caps.maxTakeoversPerBatch || counters.launches >= caps.maxLaunches) {
      ctx.digest.push(`${label(row)}: lead thread ${a.thread} failed and the takeover cap or launch cap is reached.`);
      continue;
    }
    const reason = `${label(row)}: lead thread ${a.thread} failed ${Math.floor(a.age)} minutes ago; hand the batch to a ${a.provider} lead.`;
    return act('takeover', { row, thread: a.thread, provider: a.provider, reason }, ctx);
  }
  return null;
}

function tryResume(running, ctx) {
  const { caps, counters } = ctx.state;
  for (const { row, a } of running.filter((r) => r.a.kind === 'rested')) {
    const name = label(row);
    if (heldElsewhere(row, ctx)) continue;
    if (a.cards === 'blocked') { ctx.digest.push(`${name}: the record says nobody is waiting, but every open card is blocked.`); continue; }
    if (a.cards === 'held') { ctx.digest.push(`${name}: the lead is idle while cards are still held; nothing is ready to resume.`); continue; }
    if ((own(counters.resumes, row.file) ?? 0) >= caps.maxResumesPerBatch) { ctx.digest.push(`${name}: the lead is idle with ready work, and the resume cap is reached.`); continue; }
    return act('resume', { row, thread: a.thread, reason: `${name} has ready work and its lead thread is idle; resume it.` }, ctx);
  }
  return null;
}

/** Why a queued batch may not launch now, or null. One lead per repo: two leads in one checkout collide. */
function launchBar(row, leadRepos) {
  if (cardsWork(row.cards) === 'error') return 'check.mjs cannot read its crew block';
  return leadRepos.has(repoOf(row.file)) ? 'its repo already has a runway batch with a lead; the runner keeps one lead per repo' : null;
}

function tryLaunch(queued, ctx) {
  const { caps, counters } = ctx.state;
  const ready = queued.filter((row) => {
    const bar = launchBar(row, ctx.leadRepos);
    if (bar) ctx.digest.push(`${label(row)} is queued, but ${bar}.`);
    return !bar;
  });
  if (!ready.length) return null;
  if (counters.launches >= caps.maxLaunches) {
    ctx.digest.push(`The launch cap of ${caps.maxLaunches} is reached; ${ready.length} queued batch(es) wait.`);
    return null;
  }
  const row = ready[0];
  return act('launch', { row, provider: 'claudeAgent', reason: `${label(row)} is next in the runway queue; launch a claudeAgent lead.` }, ctx);
}

/** Seam S: one action per tick. Returns {action, id, batch, thread, provider, reason, digest, state}. */
export function decide({ now, state, batches, threads }) {
  if (!Number.isFinite(now) || !validState(state)) return quiet('stop', 'The runner is not armed, or its state file is not valid.', [], null);
  if (now >= Date.parse(state.until)) return quiet('stop', `The arming ended at ${state.until}.`, [], structuredClone(state));
  const ctx = { now, state, digest: [] };
  const known = isPlain(threads) ? threads : {};
  const rows = (Array.isArray(batches) ? batches : []).filter(isPlain);
  const runway = runwayRows(rows, ctx.digest);
  const isRunning = (row) => leadOf(row, state.handoffs).source !== 'none';
  const running = runway.filter(isRunning).map((row) => ({ row, a: assess(row, state, known, now) }));
  running.forEach(({ a }) => a.line && ctx.digest.push(a.line));
  const holding = holders(rows.filter((row) => !runway.includes(row)), ctx, known);
  ctx.heldRepos = new Set(holding.map((row) => repoOf(row.file)));
  ctx.leadRepos = new Set([...running.filter(({ a }) => a.thread).map(({ row }) => repoOf(row.file)), ...ctx.heldRepos]);
  const busy = running.filter(({ a }) => a.busy).length + holding.filter((row) => row.runway === 'approved').length;
  if (busy >= state.caps.maxLeads) return quiet('idle', `${busy} lead(s) are busy; the cap is ${state.caps.maxLeads}.`, ctx.digest, structuredClone(state));
  const chosen = tryTakeover(running, ctx) ?? tryResume(running, ctx) ?? tryLaunch(runway.filter((r) => !isRunning(r)), ctx);
  if (chosen) return chosen;
  if (busy > 0) return quiet('idle', `${busy} lead(s) are busy; nothing else to do.`, ctx.digest, structuredClone(state));
  return quiet('stop', 'Nothing is left for the runner to do.', ctx.digest, structuredClone(state));
}
