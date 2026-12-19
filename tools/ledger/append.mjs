// The one way a line goes into ~/.agents/ledger.jsonl. It refuses a wrong shape.
//
//   node tools/ledger/append.mjs '<json>'      append one line, print "LEDGER: appended line <n>"
//   node tools/ledger/append.mjs -             the same, JSON on stdin
//   node tools/ledger/append.mjs --check '<json>'   validate, print the normalised line, write nothing
//   --allow-duplicate                          a reopened batch gets a new line with the same repo + batch
//
// Exit 0: done. Exit 1: the entry is invalid (each problem on stderr, nothing written).
// Exit 2: bad usage, unparseable JSON, or the ledger file cannot be read or written.
//
// Test seam: env LEDGER_FILE replaces the ledger path (the tests use a temp file).
// Old lines stay as they are. This tool only appends. `n` in the output is the line's place as
// verdicts.py counts it (blank lines are skipped), so `verdicts.py --set <n>` finds the same line.
import { appendFileSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_TEXT = 1000;
const MAX_NOTE = 300;
const USAGE = "usage: node tools/ledger/append.mjs [--check] [--allow-duplicate] '<json>' | -";

// ---- the shape ------------------------------------------------------------------------------

const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value);
const isCount = value => Number.isSafeInteger(value) && value >= 0;
const isAmount = value => Number.isFinite(value) && value >= 0;

function textProblem(value, max = MAX_TEXT) {
  if (typeof value !== 'string' || !value.trim()) return 'must be a non-empty string';
  return value.length > max ? `must be at most ${max} characters` : null;
}

const oneOf = (...values) => value =>
  values.includes(value) ? null : `must be one of: ${values.join(', ')}`;

function repoProblem(value) {
  const problem = textProblem(value);
  if (problem) return problem;
  return /[/\\]/.test(value) ? 'must be the repo folder name, not a path: pass "my-site", not "/Users/.../my-site"' : null;
}

function batchProblem(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/.test(value)
    ? null
    : 'must look like 2026-12-17-short-slug (date, then lowercase letters, digits and dashes)';
}

const ISO = /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/;

// Milliseconds for an ISO date-time with an offset; NaN for anything else (also 31 Feb).
function isoMs(value) {
  const match = typeof value === 'string' ? ISO.exec(value) : null;
  if (!match) return NaN;
  const [year, month, day] = match.slice(1, 4).map(Number);
  const calendar = new Date(Date.UTC(year, month - 1, day));
  return calendar.getUTCMonth() === month - 1 && calendar.getUTCDate() === day ? Date.parse(value) : NaN;
}

const timeOr = (...words) => value =>
  words.includes(value) || !Number.isNaN(isoMs(value))
    ? null
    : `must be an ISO date-time with an offset (2026-12-17T14:10+05:30) or one of: ${words.join(', ')}`;

const numberOrUnknown = (value, what) =>
  value === 'unknown' || isAmount(value) ? null : `must be ${what} or "unknown"`;

function waitsProblem(value) {
  if (!isObject(value)) return 'must be an object of reason -> hours';
  const bad = Object.entries(value).some(([reason, hours]) => !reason.trim() || !isAmount(hours));
  return bad ? 'every reason must be a non-empty string and every value a number of hours >= 0' : null;
}

function linesProblem(value) {
  if (value === 'unknown') return null;
  const exact = isObject(value) && Object.keys(value).sort().join() === 'added,removed';
  return exact && isCount(value.added) && isCount(value.removed)
    ? null
    : 'must be {"added": n, "removed": n} (integers >= 0) or "unknown"';
}

function skillsProblem(value) {
  if (!Array.isArray(value)) return 'must be an array of skill names';
  return value.every(skill => !textProblem(skill)) ? null : 'every skill must be a non-empty string';
}

const floorProblem = value =>
  typeof value === 'string' && value.length <= MAX_TEXT && /^(held|none)$|^(better|worse)\b/.test(value)
    ? null
    : 'must be "held", "none", or start with "better" or "worse"';

// Required keys, in the order a line is written. Each checker returns a problem text or null.
const REQUIRED = [
  ['agent', textProblem],
  ['harness', oneOf('hermes', 'claude-code', 'pi', 'codex')],
  ['repo', repoProblem],
  ['batch', batchProblem],
  ['size', oneOf('small', 'substantial')],
  ['started', timeOr('unknown')],
  ['first_usable', timeOr('unknown', 'none')],
  ['first_preview', timeOr('unknown', 'none')],
  ['release_ready', timeOr('unknown', 'none')],
  ['exit', oneOf('local', 'preview', 'pr', 'live')],
  ['feedback_rounds', value => (isCount(value) ? null : 'must be an integer >= 0')],
  ['reopened', value => (typeof value === 'boolean' ? null : 'must be true or false')],
  ['hours_waiting_on_person', value => numberOrUnknown(value, 'a number of hours >= 0')],
  ['waits', waitsProblem],
  ['evaluator_verdict', textProblem],
  ['his_verdict', textProblem],
  ['skills', skillsProblem],
  ['lines', linesProblem],
  ['floor', floorProblem],
  ['spend', value => numberOrUnknown(value, 'a number of US dollars >= 0')],
];
const NOTE = ['note', value => textProblem(value, MAX_NOTE)];
const CHECKERS = new Map([...REQUIRED, NOTE]);
const TIMES_AFTER_START = ['first_usable', 'first_preview', 'release_ready'];

// Old spellings the ledger already holds, and the key each one means now.
const MEANS = {
  lines_added: 'lines', lines_removed: 'lines', waiting_hours: 'hours_waiting_on_person',
  hours_waiting: 'hours_waiting_on_person', evaluator: 'evaluator_verdict', evaluator_vs_his: 'evaluator_verdict',
  verdict: 'his_verdict', his: 'his_verdict', first_usable_result: 'first_usable', production: 'exit',
};

function editDistance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

function nearestKey(key) {
  if (Object.hasOwn(MEANS, key)) return MEANS[key];
  const close = [...CHECKERS.keys()].filter(known => editDistance(key, known) <= 2);
  return close[0];
}

// ---- validate and normalise -----------------------------------------------------------------

function unknownKeyProblems(entry) {
  return Object.keys(entry).filter(key => !CHECKERS.has(key)).map(key => {
    const short = key.slice(0, 60); // a hostile key must not flood stderr or the distance loop
    const shown = JSON.stringify(short);
    const near = nearestKey(short);
    return `unknown key ${shown}` + (near ? `: did you mean "${near}"?` : ': no such key in the ledger shape');
  });
}

function fieldProblems(entry) {
  const problems = [];
  for (const [key, check] of CHECKERS) {
    if (!Object.hasOwn(entry, key)) {
      if (key !== 'note') problems.push(`${key}: required key is missing`);
      continue;
    }
    const problem = entry[key] === null ? 'null is not allowed, use "unknown"' : check(entry[key]);
    if (problem) problems.push(`${key}: ${problem}`);
  }
  return problems;
}

function orderProblems(entry) {
  const started = isoMs(entry.started);
  if (Number.isNaN(started)) return [];
  return TIMES_AFTER_START.filter(key => isoMs(entry[key]) < started)
    .map(key => `${key}: is earlier than started`);
}

// Pure. Returns a list of problems; an empty list means the entry is valid.
export function validate(entry) {
  if (!isObject(entry)) return ['entry must be one JSON object'];
  return [...unknownKeyProblems(entry), ...fieldProblems(entry), ...orderProblems(entry)];
}

// The entry with its keys in the fixed order. Call it on a valid entry only.
export function normalise(entry) {
  const ordered = Object.fromEntries(REQUIRED.map(([key]) => [key, entry[key]]));
  if (entry.lines !== 'unknown') ordered.lines = { added: entry.lines.added, removed: entry.lines.removed };
  if (Object.hasOwn(entry, 'note')) ordered.note = entry.note;
  return ordered;
}

// ---- the ledger file ------------------------------------------------------------------------

const ledgerPath = () => process.env.LEDGER_FILE || join(homedir(), '.agents', 'ledger.jsonl');

function readLedger(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return '';
    throw new Error(`cannot read the ledger: ${error.code ?? error.message}`);
  }
}

const filledLines = ledger => ledger.split('\n').filter(line => line.trim());

// Old lines hold the repo as a folder name or as a full path; the last segment is the folder either way.
const folderOf = repo => String(repo ?? '').split(/[/\\]/).filter(Boolean).pop();

function isDuplicate(entry, ledger) {
  return filledLines(ledger).some(line => {
    try {
      const old = JSON.parse(line);
      return old?.batch === entry.batch && folderOf(old?.repo) === entry.repo;
    } catch {
      return false; // a broken old line is verdicts.py's business, not a reason to refuse a new one
    }
  });
}

// One write. If the file does not end in a newline, the same write starts with one.
function appendLine(path, ledger, line) {
  const joint = ledger && !ledger.endsWith('\n') ? '\n' : '';
  try {
    appendFileSync(path, `${joint}${line}\n`);
  } catch (error) {
    throw new Error(`cannot write the ledger: ${error.code ?? error.message}`);
  }
}

// ---- the command line -----------------------------------------------------------------------

class UsageError extends Error {}

function parseArgs(argv) {
  const flags = argv.filter(arg => arg.startsWith('--'));
  const rest = argv.filter(arg => !arg.startsWith('--'));
  const unknown = flags.find(flag => flag !== '--check' && flag !== '--allow-duplicate');
  if (unknown) throw new UsageError(`unknown option ${JSON.stringify(unknown.slice(0, 40))}`);
  if (rest.length !== 1) throw new UsageError('give exactly one JSON entry, or - for stdin');
  return { check: flags.includes('--check'), allowDuplicate: flags.includes('--allow-duplicate'), source: rest[0] };
}

function parseEntry(source) {
  try {
    return JSON.parse(source === '-' ? readFileSync(0, 'utf8') : source);
  } catch {
    throw new UsageError('input is not valid JSON');
  }
}

function run(argv) {
  const { check, allowDuplicate, source } = parseArgs(argv);
  const entry = parseEntry(source);
  const problems = validate(entry);
  const path = ledgerPath();
  const ledger = readLedger(path);
  if (!problems.length && !allowDuplicate && isDuplicate(entry, ledger)) {
    problems.push(`${entry.repo} + ${entry.batch} is already in the ledger: add --allow-duplicate if this is a reopened batch`);
  }
  if (problems.length) {
    problems.forEach(problem => console.error(`LEDGER: ${problem}`));
    return 1;
  }
  const line = JSON.stringify(normalise(entry));
  if (check) {
    console.log(line);
    return 0;
  }
  appendLine(path, ledger, line);
  console.log(`LEDGER: appended line ${filledLines(ledger).length + 1}`);
  return 0;
}

function main(argv) {
  try {
    process.exitCode = run(argv);
  } catch (error) {
    console.error(`LEDGER: ${error.message}`);
    if (error instanceof UsageError) console.error(USAGE);
    process.exitCode = 2;
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2));
}
