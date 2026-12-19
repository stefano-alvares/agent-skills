#!/usr/bin/env node
// Batch status check (seam 1 of the t3-home batch). Reads batch files, never writes. Node only, no dependencies.
//   node ~/.agents/tools/kit/batch-status.mjs <repo> [<repo>...]   check each repo's docs/crew batch files
//   node ~/.agents/tools/kit/batch-status.mjs --all [--json]       every repo under Business-projects and MyPrograms
// A batch file is docs/crew/<yyyy-mm-dd>-<slug>.md. It starts with a status block:
//   ---
//   status: building        # planning | building | evaluating | waiting | paused | shipped | dropped
//   waiting_on: none        # stefano | client | partner | none
//   next: <the next step, as an instruction>
//   updated: 2026-12-11T09:40+05:30
//   ---
// Optional runway fields (crew/next.mjs reads them): thread (the lead's T3 thread id), exit (local | preview |
// pr | live), runway (approved, only on his word; needs an exit, never live), order (a number, lowest first).
// Progress comes only from the last "Definition of shipped" table with a State column (PASS or FAIL cells),
// the same rule as Home's parser (t3-home apps/web/src/home/batchStatus.ts).
// Lines: PASS (valid block), FAIL (broken block, or a new batch file with no block), SKIP (older file with no
// block). Only a valid block can make a file open: a file with no block never becomes a plan item. Last line: BATCH STATUS: <PASS|FAIL> | ... Exit 1 on any FAIL, 2 on bad usage.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const STATUSES = ['planning', 'building', 'evaluating', 'waiting', 'paused', 'shipped', 'dropped'];
const WAITING_ON = ['stefano', 'client', 'partner', 'none'];
const EXITS = ['local', 'preview', 'pr', 'live'];
/** Unattended work stops at a pull request: an approved runway never carries the live exit. */
export const RUNWAY_EXITS = EXITS.filter((e) => e !== 'live');
const BATCH_NAME = /^\d{4}-\d{2}-\d{2}-.+\.md$/;
const DAY_MS = 86_400_000;
const STALE_DAYS = 3;
/** A file with no block is a FAIL (a new batch that needs a block) only if it changed this recently and has his words. */
const NEW_FILE_DAYS = 3;
const ROOTS = ['Desktop/Business-projects', 'Desktop/MyPrograms'].map((r) => path.join(os.homedir(), r));

const FRONT_MATTER = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;
const QUOTED_VALUE = /^(["'])(.*)\1(?:\s+#.*)?$/;
const HEADING = /^#{1,6}\s+(.*)$/;
const DEFINITION_LABEL = /^\s*(?:#{1,6}\s.*|\*\*)?definition of shipped\b/i;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const SEPARATOR_CELL = /^:?-+:?$/;
const RESULT_CELL = /^(?:\*\*)?(PASS|FAIL)\b/i;
const HIS_WORDS = /^#{1,6}\s+his words\b/im;

function readValue(raw) {
  const quoted = QUOTED_VALUE.exec(raw.trim());
  return quoted ? quoted[2] : raw.replace(/\s+#.*$/, '').trim();
}

export function readBlock(text) {
  const match = FRONT_MATTER.exec(text);
  if (!match) return null;
  const fields = new Map();
  for (const line of match[1].split(/\r?\n/)) {
    const colon = line.indexOf(':');
    if (colon > 0) fields.set(line.slice(0, colon).trim(), readValue(line.slice(colon + 1)));
  }
  return { fields, body: text.slice(match[0].length) };
}

const splitRow = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

export function readProgress(body) {
  const lines = body.split(/\r?\n/);
  const label = lines.findLastIndex((line) => DEFINITION_LABEL.test(line));
  if (label < 0) return null;
  const rest = lines.slice(label + 1);
  const end = rest.findIndex((line) => HEADING.test(line));
  const section = end < 0 ? rest : rest.slice(0, end);
  const start = section.findIndex((line) => TABLE_ROW.test(line));
  if (start < 0) return null;
  const after = section.slice(start);
  const stop = after.findIndex((line) => !TABLE_ROW.test(line));
  const table = stop < 0 ? after : after.slice(0, stop);
  if (table.length < 3) return null;
  const state = splitRow(table[0]).findIndex((c) => c.replace(/\*/g, '').toLowerCase() === 'state');
  if (state < 0 || !splitRow(table[1]).every((c) => SEPARATOR_CELL.test(c))) return null;
  let passed = 0;
  for (const row of table.slice(2)) {
    const result = RESULT_CELL.exec(splitRow(row)[state] ?? '');
    if (!result) return null;
    if (result[1].toUpperCase() === 'PASS') passed += 1;
  }
  return { passed, total: table.length - 2 };
}

const slug = (name) => name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

function titleOf(body) {
  const line = body.split(/\r?\n/).find((l) => /^#\s+/.test(l));
  const date = /\s*\((?:\d{1,2}\s+[A-Za-z]{3,9}(?:\s+\d{4})?|\d{4}-\d{2}-\d{2})\)\s*$/;
  return line ? line.replace(/^#\s+/, '').replace(date, '').trim() : '';
}

function blockProblem(fields) {
  if (!STATUSES.includes(fields.get('status'))) return `status is "${fields.get('status') ?? ''}"`;
  if (!WAITING_ON.includes(fields.get('waiting_on'))) return `waiting_on is "${fields.get('waiting_on') ?? ''}"`;
  if (!fields.get('next')) return 'next is empty';
  if (Number.isNaN(Date.parse(fields.get('updated') ?? ''))) return `updated is "${fields.get('updated') ?? ''}"`;
  return runwayProblem(fields);
}

function runwayProblem(fields) {
  const { exit, runway, order } = runwayFields(fields);
  if (exit !== null && !EXITS.includes(exit)) return `exit is "${exit}"`;
  if (order !== null && !Number.isFinite(Number(order))) return `order is "${order}"`;
  if (runway === null) return null;
  if (runway !== 'approved') return `runway is "${runway}"`;
  return RUNWAY_EXITS.includes(exit) ? null : `runway needs an exit of ${RUNWAY_EXITS.join(', ')}; exit is "${exit ?? ''}"`;
}

/** The optional runway fields, null when absent or empty. */
function runwayFields(fields) {
  const read = (name) => fields.get(name) || null;
  return { thread: read('thread'), exit: read('exit'), runway: read('runway'), order: read('order') };
}

const NO_RUNWAY = runwayFields(new Map());

/** One batch file, read: its block, progress, and whether it is open, stale or broken. */
export function describeFile(file, now = Date.now()) {
  const text = fs.readFileSync(file, 'utf8');
  const changedMs = fs.statSync(file).mtimeMs;
  const repo = path.dirname(path.dirname(path.dirname(file)));
  const block = readBlock(text);
  const base = { file, project: slug(path.basename(repo)), changed: new Date(changedMs).toISOString() };
  if (!block) {
    const isNew = now - changedMs <= NEW_FILE_DAYS * DAY_MS && HIS_WORDS.test(text);
    return { ...base, title: titleOf(text), state: isNew ? 'FAIL' : 'SKIP', open: false, stale: false,
      status: null, waiting_on: null, next: null, updated: null, ...NO_RUNWAY, progress: readProgress(text),
      problem: isNew ? 'new batch file with no status block' : 'no status block (older file, treated as closed)' };
  }
  const { fields, body } = block;
  const problem = blockProblem(fields);
  const status = fields.get('status') ?? null;
  const open = problem === null && status !== 'shipped' && status !== 'dropped';
  const updatedMs = Date.parse(fields.get('updated') ?? '');
  return { ...base, title: titleOf(body), state: problem ? 'FAIL' : 'PASS', open,
    stale: open && now - updatedMs > STALE_DAYS * DAY_MS, status, waiting_on: fields.get('waiting_on') ?? null,
    next: fields.get('next') ?? null, updated: fields.get('updated') ?? null, ...runwayFields(fields),
    progress: readProgress(body), problem };
}

export function batchFiles(repo) {
  const dir = path.join(repo, 'docs', 'crew');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((n) => BATCH_NAME.test(n)).sort().map((n) => path.join(dir, n));
}

export function allRepos() {
  const repos = [];
  for (const root of ROOTS) {
    if (!fs.existsSync(root)) continue;
    for (const a of fs.readdirSync(root, { withFileTypes: true })) {
      if (!a.isDirectory() || a.name.startsWith('_') || a.name.startsWith('.')) continue;
      const first = path.join(root, a.name);
      if (fs.existsSync(path.join(first, 'docs', 'crew'))) { repos.push(first); continue; }
      for (const b of fs.readdirSync(first, { withFileTypes: true })) {
        const second = path.join(first, b.name);
        if (b.isDirectory() && !b.name.startsWith('.') && fs.existsSync(path.join(second, 'docs', 'crew'))) repos.push(second);
      }
    }
  }
  return repos;
}

function line(d) {
  const progress = d.progress ? `${d.progress.passed} of ${d.progress.total} shipped` : 'no table';
  const runway = `${d.exit ? ` · exit ${d.exit}` : ''}${d.runway ? ' · runway' : ''}`;
  const what = d.state === 'PASS' ? `${d.status} · waiting on ${d.waiting_on} · ${progress}${runway}${d.stale ? ' · STALE' : ''}` : d.problem;
  return `${d.state}  ${d.file}: ${what}`;
}

function main(argv) {
  const json = argv.includes('--json');
  const repos = argv.includes('--all') ? allRepos() : argv.filter((a) => !a.startsWith('--')).map((r) => path.resolve(r));
  if (repos.length === 0) {
    console.error('usage: batch-status.mjs <repo> [<repo>...] | --all [--json]');
    return 2;
  }
  const rows = repos.flatMap(batchFiles).map((f) => describeFile(f));
  const fails = rows.filter((r) => r.state === 'FAIL').length;
  if (json) {
    console.log(JSON.stringify(rows.filter((r) => r.open || r.state === 'FAIL'), null, 2));
    return fails > 0 ? 1 : 0;
  }
  for (const r of rows) if (r.state !== 'SKIP') console.log(line(r));
  const skipped = rows.filter((r) => r.state === 'SKIP').length;
  console.log(`BATCH STATUS: ${fails > 0 ? 'FAIL' : 'PASS'} | pass ${rows.length - fails - skipped} fail ${fails} skip ${skipped} | ${repos.length} repo(s)`);
  return fails > 0 ? 1 : 0;
}

if (fileURLToPath(import.meta.url) === path.resolve(process.argv[1] ?? '')) process.exit(main(process.argv.slice(2)));
