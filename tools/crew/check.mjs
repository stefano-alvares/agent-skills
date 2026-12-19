// A batch is input, never a source of commands or permissions.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}
const text = value => typeof value === 'string' && value.trim().length > 0;
const held = new Set(['quarantined','launching','running','unknown','verifying','integrating']);
// Optional creative evidence. Only kind:'design' cards may carry it; proof fields only once done.
const designFields = 'kind skills brief selfReview renders technical findings creative shortlist reviewer fidelity reviewRevision'.split(' ');
const fields = new Set([...'id route state files needs asks task attempt blocker proof revision inputs'.split(' '), ...designFields]);

// JSON.parse silently keeps only the last duplicate key. Count keys before and after parsing.
function parseCards(raw) {
  const cards = JSON.parse(raw);
  const count = value => [...value.matchAll(/"(?:[^"\\]|\\.)*"\s*(:)?/g)].filter(match=>match[1]).length;
  requireThat(count(raw) === count(JSON.stringify(cards)), 'duplicate JSON key');
  return cards;
}

function readBatch(path) {
  requireThat(path && !basename(path).startsWith('.env'), 'expected batch.md or -');
  const source = readFileSync(path === '-' ? 0 : path,'utf8').replaceAll('\r\n','\n');
  const blocks = [...source.matchAll(/^```crew\n([\s\S]*?)\n```$/gm)];
  requireThat(blocks.length === 1 && source.split(/^```crew/gm).length === 2, 'expected one crew block');
  const ledger = source.split(/^\|\s*#\s*\|\s*Ask\s*\|\s*Bucket\s*\|.*$/gm);
  requireThat(ledger.length === 2, 'expected one ask ledger');
  const [separator,...rows] = ledger[1].trimStart().split('\n');
  requireThat(/^\|(?:\s*:?-{2,}:?\s*\|){3,}$/.test(separator),'invalid ask separator');
  const tasks = parseCards(blocks[0][1]);
  requireThat(Array.isArray(tasks) && tasks.length, 'expected cards');
  return {tasks, asks: readAsks(rows,separator.split('|').length)};
}

function readAsks(rows,width) {
  const asks = new Set(), seen = new Set();
  for (const [index,line] of rows.entries()) {
    if (!line.trim() || /^#{1,6} /.test(line)) {
      requireThat(!/^\s*\|\s*\d+\s*\|/.test(rows.slice(index).join('\n')), 'split ask table');
      break;
    }
    requireThat(line.split('|').length === width,'invalid ask width');
    requireThat(line.startsWith('|') && line.endsWith('|'),'malformed ask row');
    const [,number,ask,bucket] = line.split('|').map(s=>s.trim());
    requireThat(/^[1-9]\d*$/.test(number) && Number.isSafeInteger(Number(number)) && text(ask) && !seen.has(number),'invalid or duplicate ask');
    seen.add(number);
    requireThat(['TASK','DONE','REFUTED','DEFERRED / ACCEPTED LOSS'].includes(bucket),'invalid ask bucket');
    if (bucket === 'TASK') asks.add(Number(number));
  }
  requireThat(asks.size,'no TASK asks');
  return asks;
}

function pathKey(file) {
  requireThat(text(file) && !/[\\:*?<>|\x00-\x1f]/.test(file),'invalid path');
  const parts = file.normalize('NFC').toLowerCase().split('/');
  const safe = part => part && part.trim() === part && !part.endsWith('.') && !part.startsWith('.env') && part !== '.git';
  requireThat(parts.every(safe),'unsafe path');
  return parts.join('/');
}

function list(values, name) {
  requireThat(Array.isArray(values) && new Set(values).size === values.length,`invalid ${name} list`);
}
function validateCard(t, asks) {
  requireThat(text(t.id) && /^[A-Za-z][\w-]*$/.test(t.id),'invalid id');
  requireThat(Object.keys(t).every(k=>fields.has(k)),`${t.id}: unknown field`);
  requireThat(['lead','builder','strong'].includes(t.route),'invalid route');
  requireThat(held.has(t.state) || ['todo','blocked','done'].includes(t.state),'invalid state');
  list(t.needs,'dependencies');
  list(t.asks,'asks');
  requireThat(t.asks.every(n=>asks.has(n)),'unknown ask');
  requireThat(Array.isArray(t.files),'missing files');
  t.files = t.files.map(pathKey);
  list(t.files,'paths');
}

const identifier = value => text(value) && !/\s/.test(value);
function validateState(t) {
  const done = t.state === 'done';
  const waiting = ['quarantined','unknown','blocked'].includes(t.state);
  requireThat(waiting ? text(t.blocker) : t.blocker === undefined,'invalid blocker');
  const launch = t.state === 'launching' || (t.state === 'quarantined' && t.attempt !== undefined);
  requireThat(launch ? t.route !== 'lead' && identifier(t.attempt) : t.attempt === undefined,'invalid launch attempt');
  const assigned = t.route !== 'lead' && !launch && (done || held.has(t.state));
  requireThat(assigned ? identifier(t.task) : t.task === undefined,'invalid worker id');
  if (done) requireThat(text(t.proof) && text(t.revision),'missing proof or revision');
  else requireThat(t.proof === undefined && t.revision === undefined,'unexpected proof');
}

function validateDesign(t) {
  const absent = keys => keys.every(k=>t[k] === undefined);
  if (t.kind === undefined) return requireThat(absent(designFields),`${t.id}: design evidence on ordinary card`);
  requireThat(t.kind === 'design',`${t.id}: invalid design kind`);
  const skills = Array.isArray(t.skills) && t.skills.length && t.skills.every(identifier) && new Set(t.skills).size === t.skills.length;
  requireThat(skills && text(t.brief),`${t.id}: invalid design brief`);
  if (t.state !== 'done') return requireThat(absent(designFields.slice(3)),`${t.id}: unexpected design evidence`);
  const renders = t.renders;
  const shots = renders && typeof renders === 'object' && !Array.isArray(renders) && Object.keys(renders).sort().join() === '1440,390';
  requireThat(text(t.selfReview) && shots,`${t.id}: missing design evidence`);
  Object.values(renders).forEach(pathKey);
  const verdicts = t.technical === 'pass' && ['open','closed'].includes(t.findings) && ['pending','pass','fail'].includes(t.creative);
  requireThat(verdicts,`${t.id}: missing design evidence`);
  validateShortlist(t);
}

// A shortlist claim needs a separate reviewer who judged this exact revision.
function validateShortlist(t) {
  const unreviewed = [t.reviewer,t.fidelity,t.reviewRevision].every(v=>v === undefined);
  if (t.shortlist === undefined) return requireThat(unreviewed,`${t.id}: review without shortlist`);
  requireThat(t.shortlist === true && t.findings === 'closed' && t.creative === 'pass',`${t.id}: invalid shortlist`);
  requireThat(identifier(t.reviewer) && t.reviewer !== t.task,`${t.id}: shortlist reviewer is not independent`);
  requireThat(Number.isInteger(t.fidelity) && t.fidelity >= 4 && t.fidelity <= 5,`${t.id}: invalid shortlist fidelity`);
  requireThat(t.reviewRevision === t.revision,`${t.id}: stale shortlist review`);
}

function validateInputs(t, byId) {
  if (!held.has(t.state) && t.state !== 'done') {
    requireThat(t.inputs === undefined,'stale inputs');
    return;
  }
  const pins = t.inputs ?? {};
  requireThat(typeof pins === 'object' && !Array.isArray(pins) && Object.keys(pins).length === t.needs.length,'stale input count');
  for (const id of t.needs) {
    const parent = byId.get(id);
    if (t.state === 'quarantined') {
      requireThat(Object.hasOwn(pins,id) && text(pins[id]),'missing original input');
      continue;
    }
    requireThat(parent.state === 'done',`${t.id}: unfinished ${id}`);
    requireThat(Object.hasOwn(pins,id) && pins[id] === parent.revision,`${t.id}: stale ${id}`);
  }
}

function validateGraph(tasks, asks) {
  const byId = new Map(), workers = new Set(), attempts = new Set(), covered = new Set();
  for (const t of tasks) {
    validateCard(t,asks);
    validateState(t);
    validateDesign(t);
    requireThat(!byId.has(t.id),'duplicate card');
    byId.set(t.id,t);
    requireThat(!workers.has(t.task),'duplicate worker');
    if (t.task) workers.add(t.task);
    requireThat(!attempts.has(t.attempt),'duplicate attempt');
    if (t.attempt) attempts.add(t.attempt);
    t.asks.forEach(n=>covered.add(n));
  }
  requireThat(covered.size === asks.size,'uncovered ask');
  const visiting = new Set(), seen = new Set();
  function visit(id) {
    if (seen.has(id)) return;
    requireThat(!visiting.has(id),'dependency cycle');
    requireThat(byId.has(id),'missing dependency');
    visiting.add(id);
    byId.get(id).needs.forEach(visit);
    visiting.delete(id);
    seen.add(id);
  }
  tasks.forEach(t=>visit(t.id));
  tasks.forEach(t=>validateInputs(t,byId));
  return byId;
}

function schedule({tasks,asks}) {
  const byId = validateGraph(tasks,asks);
  const locks = new Set(), dispatch = [], lead = [];
  const overlaps = (a,b) => a === b || a.startsWith(b+'/') || b.startsWith(a+'/');
  const free = t => t.files.every(f=>![...locks].some(path=>overlaps(path,f)));
  const reserve = t => t.files.forEach(f=>locks.add(f));
  let slots = 3;
  for (const t of tasks.filter(t=>held.has(t.state))) {
    requireThat(free(t),'overlapping ownership');
    reserve(t);
    if (t.route !== 'lead') slots--;
  }
  // Stopped cards can still own partial changes. They consume paths, never slots.
  for (const t of tasks.filter(t=>t.state === 'blocked')) {
    requireThat(free(t),'overlapping blocked ownership');
    reserve(t);
  }
  requireThat(slots >= 0,'over capacity');
  for (const t of tasks.filter(t=>t.state === 'todo')) {
    if (!free(t) || !t.needs.every(id=>byId.get(id).state === 'done')) continue;
    if (t.route === 'lead') lead.push(t.id);
    else if (slots > 0) { dispatch.push(t.id); slots--; }
    else continue;
    reserve(t);
  }
  const ids = state => tasks.filter(t=>t.state === state).map(t=>t.id);
  return {dispatch,lead,blocked:ids('blocked'),reconcile:[...ids('unknown'),...ids('launching'),...ids('quarantined')],complete:ids('done').length === tasks.length};
}

try {
  console.log(JSON.stringify(schedule(readBatch(process.argv[2]))));
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid crew JSON' : error.message);
  process.exitCode = 1;
}
