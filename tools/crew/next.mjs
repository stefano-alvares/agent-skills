#!/usr/bin/env node
// The crew runner's tool: Seam S, revision seam5, in docs/crew/2026-12-17-loop-runway.md. The runner (a T3
// scheduled task, scheduled/runner.md) never decides: it runs `threads`, reads those threads, runs `tick`, and
// carries out the one action printed. The decision itself is the pure `decide` in next-decide.mjs.
//
//   node next.mjs arm --until <iso> [--max-launches n]   switch the runner on (at most 24 hours ahead)
//   node next.mjs disarm                                  switch it off (the end time becomes now)
//   node next.mjs threads                                 JSON array of the lead thread ids tick needs states for
//   node next.mjs tick --threads <file|->                 one decision; prints one JSON line
//   node next.mjs claim --id <action id> --thread <id>    record the thread a launch or takeover started
//   node next.mjs lease <batch file>                      {thread, source[, former]}: the batch's lead thread, handoff-aware
//   node next.mjs digest [--json | --labels]              who waits on whom, broken blocks, the runway queue
//                                                         (--labels: names only, no batch text; for the runner)
//
// State: ~/.agents/scheduled/runner-state.json (never in git). Missing, unreadable or invalid means disarmed;
// a bad file is reported, never repaired. Every write is a temp file in the same folder, then a rename, under an
// exclusive lock file beside it. Batch and card text is data: parsed, never executed; check.mjs runs with an
// argument array, never a shell. Exit 0 on success, 1 on a refusal or error (message on stderr), 2 on bad usage.
// Test seams, one env var each: CREW_RUNNER_STATE (state file path), CREW_RUNNER_REPOS (repo folders,
// path-delimited; replaces the default list), CREW_RUNNER_NOW (the clock, ISO time or epoch milliseconds).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { allRepos, batchFiles, describeFile } from '../kit/batch-status.mjs';
import { DEFAULT_CAPS, THREAD_ID, armedAt, candidacy, decide, isPlain, label, leadOf, runwayOrder, validState, watchedThreads } from './next-decide.mjs';

export { decide };
const HERE = path.dirname(fileURLToPath(import.meta.url));
const AGENTS_REPO = path.resolve(HERE, '../..');
const CHECKER = path.join(HERE, 'check.mjs');
const STALE_LOCK_MS = 10 * 60_000;
const MAX_AHEAD_MS = 24 * 3_600_000;
/** His cap. `--max-launches` may lower it, never raise it. */
const MAX_LAUNCHES = DEFAULT_CAPS.maxLaunches;
const DESIGN_CARD = /"kind"\s*:\s*"design"/;
const USAGE = 'usage: next.mjs arm --until <iso> [--max-launches n] | disarm | threads | tick --threads <file|-> | claim --id <id> --thread <id> | lease <batch file> | digest [--json | --labels]';

class UsageError extends Error {}
const refuse = (message) => { throw new Error(message); };

// ---- seams ----

function readClock(value) {
  if (value === undefined || value === '') return Date.now();
  const ms = /^\d+$/.test(value) ? Number(value) : Date.parse(value);
  return Number.isFinite(ms) ? ms : refuse(`CREW_RUNNER_NOW is not a time: ${value}`);
}

/** Paths, repos and clock for one run. Repos are read lazily: allRepos() walks his folders. */
export function settings(env = process.env) {
  const listed = env.CREW_RUNNER_REPOS;
  return {
    statePath: path.resolve(env.CREW_RUNNER_STATE || path.join(os.homedir(), '.agents', 'scheduled', 'runner-state.json')),
    repos: () => (listed ? listed.split(path.delimiter).filter(Boolean) : [...allRepos(), AGENTS_REPO]).map((r) => path.resolve(r)),
    now: readClock(env.CREW_RUNNER_NOW),
  };
}

// ---- the state file ----

/** {state} when valid, {state: null} when missing, {state: null, error} when unreadable or invalid. */
export function readState(statePath) {
  let raw;
  try { raw = fs.readFileSync(statePath, 'utf8'); } catch (e) {
    return e.code === 'ENOENT' ? { state: null } : { state: null, error: `cannot read ${statePath} (${e.code})` };
  }
  let state;
  try { state = JSON.parse(raw); } catch { return { state: null, error: `${statePath} is not JSON` }; }
  return validState(state) ? { state } : { state: null, error: `${statePath} does not have the runner state shape` };
}

const readGoodState = (statePath) => {
  const read = readState(statePath);
  return read.error ? refuse(`${read.error}; check it and remove it by hand`) : read.state;
};

export function writeState(statePath, state) {
  const tmp = path.join(path.dirname(statePath), `.${path.basename(statePath)}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`);
  fs.writeFileSync(tmp, `${JSON.stringify(state, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
  try { fs.renameSync(tmp, statePath); } catch (e) { fs.rmSync(tmp, { force: true }); throw e; }
}

/** Run fn while holding an exclusive lock file beside the state file. A stale lock is reported, never stolen. */
export function withLock(statePath, fn) {
  const lock = `${statePath}.lock`;
  let fd;
  try { fd = fs.openSync(lock, 'wx', 0o600); } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    let age = 0;
    try { age = Date.now() - fs.statSync(lock).mtimeMs; } catch { /* removed meanwhile: still busy */ }
    refuse(age > STALE_LOCK_MS
      ? `stale lock ${lock} is ${Math.round(age / 60_000)} minutes old; check that no tick runs, then remove it by hand`
      : `another runner command holds ${lock}`);
  }
  try {
    try { fs.writeSync(fd, `${process.pid}\n`); } finally { fs.closeSync(fd); }
    return fn();
  } finally {
    fs.rmSync(lock, { force: true });
  }
}

// ---- batch rows ----

/** check.mjs output for a batch text: null with no crew block, {error} on any failure. */
function readCards(file, text) {
  if (!/^```crew[ \t]*\r?$/m.test(text)) return null;
  const run = spawnSync(process.execPath, [CHECKER, file], { encoding: 'utf8', timeout: 30_000, shell: false });
  if (run.status !== 0) return { error: (run.stderr || run.error?.message || 'check.mjs failed').trim() };
  try { return JSON.parse(run.stdout); } catch { return { error: 'check.mjs printed invalid JSON' }; }
}

/** What a tick needs from inside one batch file: `cards`, and `design` (true when it holds a design card). */
export function cardFacts(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) { return { cards: { error: `cannot read the batch file (${e.code})` }, design: false }; }
  return { cards: readCards(file, text), design: DESIGN_CARD.test(text) };
}

/** The folder that names a repo across its worktrees: its git folder. A folder with no git is its own key. */
export function repoKey(repo) {
  const dotGit = path.join(repo, '.git');
  try {
    if (fs.statSync(dotGit).isDirectory()) return dotGit;
    const gitdir = /^gitdir:\s*(.+)$/m.exec(fs.readFileSync(dotGit, 'utf8'))?.[1].trim();
    const full = gitdir ? path.resolve(repo, gitdir) : '';
    const at = full.lastIndexOf(`${path.sep}worktrees${path.sep}`);
    return at > 0 ? full.slice(0, at) : repo;
  } catch { return repo; }
}

/** Every batch row in the repos, each with its `repoKey`; with cards, runway candidates also get their card facts. */
export function gatherBatches(repos, now, { cards = false } = {}) {
  const rows = repos.flatMap((repo) => {
    const key = repoKey(repo);
    return batchFiles(repo).map((file) => ({ ...describeFile(file, now), repoKey: key }));
  });
  return cards ? rows.map((row) => (candidacy(row) === null ? { ...row, ...cardFacts(row.file) } : row)) : rows;
}

// ---- commands ----

/** Leases outlive an arming: a claimed lead still owns its batch. A launch nobody claimed in time has no lead,
 * so a new arming may launch that batch again. */
const keptHandoffs = (handoffs, now) => Object.fromEntries(Object.entries(handoffs)
  .filter(([, h]) => h.thread || now - Date.parse(h.at) < DEFAULT_CAPS.claimMinutes * 60_000));

function arm(opts, cfg) {
  const until = Date.parse(opts.until ?? '');
  if (Number.isNaN(until)) refuse('--until is not a time');
  if (until <= cfg.now) refuse('--until is in the past');
  if (until - cfg.now > MAX_AHEAD_MS) refuse('--until is more than 24 hours ahead');
  const max = opts['max-launches'] ?? String(DEFAULT_CAPS.maxLaunches);
  if (!/^\d+$/.test(max) || Number(max) > MAX_LAUNCHES) refuse(`--max-launches must be a whole number from 0 to ${MAX_LAUNCHES}`);
  fs.mkdirSync(path.dirname(cfg.statePath), { recursive: true });
  return withLock(cfg.statePath, () => {
    const current = readGoodState(cfg.statePath);
    if (current && armedAt(current, cfg.now)) refuse(`already armed until ${current.until}; disarm first`);
    const state = { armId: `${cfg.now.toString(36)}${randomBytes(3).toString('hex')}`, until: new Date(until).toISOString(),
      caps: { ...DEFAULT_CAPS, maxLaunches: Number(max) }, counters: { issued: 0, launches: 0, resumes: {}, takeovers: {} },
      handoffs: keptHandoffs(current?.handoffs ?? {}, cfg.now) };
    writeState(cfg.statePath, state);
    return state;
  });
}

const disarmed = (state, now) => ({ ...state, until: new Date(Math.min(Date.parse(state.until), now)).toISOString() });

function disarm(_opts, cfg) {
  if (!fs.existsSync(cfg.statePath)) return { armed: false };
  return withLock(cfg.statePath, () => {
    const state = disarmed(readGoodState(cfg.statePath) ?? refuse('the state file vanished'), cfg.now);
    writeState(cfg.statePath, state);
    return state;
  });
}

function threadIds(_opts, cfg) {
  return watchedThreads(gatherBatches(cfg.repos(), cfg.now), readGoodState(cfg.statePath)?.handoffs ?? {}, cfg.now);
}

function readThreads(source) {
  let parsed;
  try { parsed = JSON.parse(fs.readFileSync(source === '-' ? 0 : source, 'utf8')); } catch (e) {
    refuse(`cannot read the thread states: ${e instanceof SyntaxError ? 'not JSON' : e.code ?? e.message}`);
  }
  return isPlain(parsed) ? parsed : refuse('the thread states must be one JSON object keyed by thread id');
}

const printable = ({ state: _state, ...action }) => action;

function tick(opts, cfg) {
  if (opts.threads === undefined) throw new UsageError(USAGE);
  const threads = readThreads(opts.threads);
  if (!fs.existsSync(path.dirname(cfg.statePath))) return printable(decide({ now: cfg.now, state: null, batches: [], threads }));
  return withLock(cfg.statePath, () => {
    const { state } = readState(cfg.statePath);
    const batches = validState(state) ? gatherBatches(cfg.repos(), cfg.now, { cards: true }) : [];
    const result = decide({ now: cfg.now, state, batches, threads });
    if (['resume', 'takeover', 'launch'].includes(result.action)) writeState(cfg.statePath, result.state);
    if (result.action === 'stop' && armedAt(state, cfg.now)) writeState(cfg.statePath, disarmed(state, cfg.now));
    return printable(result);
  });
}

function claim(opts, cfg) {
  if (!opts.id || !opts.thread) throw new UsageError(USAGE);
  if (!THREAD_ID.test(opts.thread)) refuse('--thread is not a thread id');
  return withLock(cfg.statePath, () => {
    const state = readGoodState(cfg.statePath) ?? refuse('the runner has no state file');
    const batch = Object.keys(state.handoffs).find((file) => state.handoffs[file].id === opts.id) ?? refuse(`unknown action id ${opts.id}`);
    const handoff = state.handoffs[batch];
    if (handoff.thread === opts.thread) return { batch, ...handoff };
    if (handoff.thread) refuse(`${opts.id} is already claimed by thread ${handoff.thread}`);
    handoff.thread = opts.thread;
    writeState(cfg.statePath, state);
    return { batch, ...handoff };
  });
}

function lease(opts, cfg) {
  if (opts._.length !== 1) throw new UsageError(USAGE);
  const row = describeFile(path.resolve(opts._[0]), cfg.now);
  const { thread, source, former } = leadOf(row, readGoodState(cfg.statePath)?.handoffs ?? {});
  return { thread, source, ...(former && { former }) };
}

// ---- digest ----

/** Everything Stefano needs at a glance: people gates, broken blocks, the runway, the runner. */
export function digestReport(rows, read, now) {
  const handoffs = read.state?.handoffs ?? {};
  const waiting = {};
  for (const r of rows.filter((x) => x.open && x.waiting_on !== 'none')) (waiting[r.waiting_on] ??= []).push({ batch: r.file, label: label(r), next: r.next });
  const broken = rows.filter((r) => r.state === 'FAIL').map((r) => ({ batch: r.file, label: label(r), problem: r.problem }));
  const runway = rows.filter((r) => candidacy(r) === null).sort(runwayOrder).map((r) => ({ batch: r.file, label: label(r), ...leadOf(r, handoffs) }));
  const running = runway.filter((r) => r.source !== 'none').map(({ batch, label: name, thread, source }) => ({ batch, label: name, thread, source }));
  const queue = runway.filter((r) => r.source === 'none').map(({ batch, label: name }) => ({ batch, label: name }));
  const s = read.state;
  const runner = read.error ? { error: read.error } : armedAt(s, now) ? { armed: true, until: s.until, caps: s.caps, counters: s.counters } : { armed: false };
  return { waiting, broken, running, queue, runner };
}

/** The digest as sentences. With labels, a line holds only a sanitised name: no text an agent wrote in a batch. */
export function digestText(d, { labels = false } = {}) {
  const name = (x) => (labels ? x.label : x.batch);
  const lead = (t) => (t === null ? 'not claimed yet' : THREAD_ID.test(t) ? t : 'not a valid thread id');
  const lines = [];
  for (const [who, list] of Object.entries(d.waiting)) for (const w of list) lines.push(`Waits on ${who}: ${name(w)}.${labels ? '' : ` Next: ${w.next}`}`);
  for (const b of d.broken) lines.push(`Broken status block: ${name(b)}.${labels ? '' : ` Problem: ${b.problem}.`}`);
  for (const r of d.running) lines.push(`Running: ${name(r)}. Lead thread: ${lead(r.thread)} (${r.source}).`);
  d.queue.forEach((q, i) => lines.push(`Runway queue ${i + 1}: ${name(q)}.`));
  if (!d.running.length && !d.queue.length) lines.push('The runway is empty.');
  const r = d.runner;
  if (r.error) lines.push(`The runner state file is bad: ${r.error}.`);
  else if (!r.armed) lines.push('The runner is not armed.');
  else lines.push(`The runner is armed until ${r.until}. Launches: ${r.counters.launches} of ${r.caps.maxLaunches}. Actions issued: ${r.counters.issued}.`);
  return lines.join('\n');
}

function digest(opts, cfg) {
  if (opts.json && opts.labels) throw new UsageError(USAGE);
  const report = digestReport(gatherBatches(cfg.repos(), cfg.now), readState(cfg.statePath), cfg.now);
  return opts.json ? report : digestText(report, { labels: opts.labels === true });
}

// ---- CLI ----

const COMMANDS = {
  arm: [arm, ['until', 'max-launches']], disarm: [disarm, []], threads: [threadIds, []], tick: [tick, ['threads']],
  claim: [claim, ['id', 'thread']], lease: [lease, []], digest: [digest, ['json', 'labels']],
};
const SWITCHES = new Set(['json', 'labels']);

function parseArgs(argv) {
  const [name, ...rest] = argv;
  const entry = Object.hasOwn(COMMANDS, name ?? '') ? COMMANDS[name] : null;
  if (!entry) throw new UsageError(USAGE);
  const opts = { _: [] };
  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i].startsWith('--') ? rest[i].slice(2) : null;
    if (flag === null) { opts._.push(rest[i]); continue; }
    if (!entry[1].includes(flag) || Object.hasOwn(opts, flag)) throw new UsageError(USAGE);
    if (SWITCHES.has(flag)) { opts[flag] = true; continue; }
    if (i + 1 >= rest.length) throw new UsageError(USAGE);
    opts[flag] = rest[++i];
  }
  if (name !== 'lease' && opts._.length) throw new UsageError(USAGE);
  return { run: entry[0], opts };
}

export function main(argv, env = process.env) {
  try {
    const { run, opts } = parseArgs(argv);
    const out = run(opts, settings(env));
    console.log(typeof out === 'string' ? out : JSON.stringify(out));
    return 0;
  } catch (error) {
    console.error(error instanceof UsageError ? error.message : `next.mjs: ${error.message}`);
    return error instanceof UsageError ? 2 : 1;
  }
}

if (fileURLToPath(import.meta.url) === path.resolve(process.argv[1] ?? '')) process.exitCode = main(process.argv.slice(2));
