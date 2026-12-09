---
name: falsify
description: >-
  Use when about to call work done, green or passing: especially when the only evidence is tests you
  wrote yourself or tests on mocks, after adding a guard or invariant at one call site, or when checking
  another agent's completion claim. The one done-gate: get a real signal, scan siblings, break each
  test, report verified and unverified surface.
---

# Falsify

Passing tests prove the code matches the mental model that wrote it. They do not prove the model is
right. Self-review with no external signal makes answers worse; review against a real signal (a run, a
render, a fresh reviewer) makes them better. So this skill is not "reflect harder". It is: get a real
signal, then try to break the work against it.

**The rule:** nothing is done until it has survived one pass against external evidence with no open
must-fix finding. "Looks right" and "should work" are not passes.

Misses cluster on the undo path, the negative path and the second file. Check those first.

## 1. Get a real signal

Take the strongest one available:

1. **Run it.** Tests, build, typecheck, the endpoint from a shell, the page rendered (Hermes:
   `node ~/.agents/tools/shots/shots.cjs <url> <out> <routes>`; Claude Code: a browser screenshot at
   desktop and phone width).
2. **A fresh-context check.** For anything substantial, hand the spec and the diff to someone who did
   not write it (the evaluator subagent: read-only, fresh context) and ask what breaks.
3. **A hand trace, only if you cannot run or dispatch.** Take a concrete input and predict the output
   line by line along the critical path. This is the weakest form. Mark it as a trace in the report.

Always try the edges: empty, null, the off-by-one boundary, the error branch, the concurrent case.

## 2. Sibling scan

Every invariant you applied at one site, apply to its siblings or say why it does not belong there.

1. List what you wrote: functions, guards, migration statements, route handlers, copy strings.
2. For each, list its siblings: same file, same table, same resource, same verb family
   (`create`/`delete`, `confirm`/`dismiss`, `open`/`close`). Grep every caller of what you changed.
3. Fill the table. A row you cannot fill is a finding.

| invariant | applied at | sibling | applied there? / N-A because |
|---|---|---|---|

Idempotency, uniqueness, rate limits, auth checks, `if exists` guards, timezones, caps on input size and
null handling are the invariants most often applied once and dropped twenty lines below.

## 3. Break each test

For every test the claim rests on:

1. **Mutate.** Name the one-line source change that should make it fail. Where that is cheap, apply it,
   run the test, confirm it goes red, and revert. A test that stays green under the mutation asserts
   the call you made, not the behaviour you meant. Rewrite it.
   Read-only role (checker or evaluator): `cp -cR <repo> "$TMPDIR/mut-<slug>"` (APFS clone, fast,
   node_modules included), apply the mutation there, run the test, delete the clone.
   Never mutate the repo under review. A git worktree's `.git` is a file that points at the shared gitdir, so
   never run `git` inside a clone of a worktree: it reads and refreshes the real worktree's index. Builders mutating in place: `cp <file> <scratch>/<name>.orig`,
   mutate, run, `cp` it back (git restore and checkout are denied), then confirm `git diff --stat`
   matches what it was before.
2. **Doubles.** If it uses a mock, stub, fake or in-memory store, name one real behaviour the double
   does not model (constraints, ordering, transactions, partial failure, error shapes). That is
   unverified surface.

| test | mutation | ran red? (yes / named only) | what the double cannot model |
|---|---|---|---|

## 4. Check the usual failure classes

- **Superficially correct:** hardcoded expected values, swallowed errors, stubs returned as results.
- **Drift:** re-read the original request and the brief or batch file. Tick each requirement against
  the output.
- **Scope creep:** machinery nobody asked for. Cut it or list it. Splitting a unit the change touched so it
  stays inside the limits is not scope creep; a new option, wrapper or layer is.
- **Shape:** in a repo with `docs/crew/health-floor.json`, run
  `node ~/.agents/tools/health/health.mjs . --check-floor --only=shape,duplication` and paste the FLOOR lines.
  A WORSE line is a must-fix: the change made the code harder to read than it found it.
- **Docs versus source:** every string or value the output documents must match the file that emits
  it. Cite file:line.
- **The check itself:** a grep or test can pass while proving nothing. Anchor the exact expected string
  and read the matches. Count the steps a sequence test asserts.
- **Coverage claims** ("all 17 repos", "every file"): recount with a second, independent method before
  saying "all". The method that did the work shares its blind spot: a shell `$(find ...)` loop splits
  paths with spaces and skips them without an error.

## 5. Findings, ranked

Write each finding as a reviewer's report ("The check shows the retry path skips the cap"), then answer
it. Findings framed as someone else's report get fixed more readily than doubts about your own work.

```
MUST FIX:   <finding, file:line, the evidence>
SHOULD FIX: <finding>
ACCEPTED:   <finding, and why it is out of scope or safe>
```

## 6. Fix, then re-run

Apply the must-fixes and re-run the signal from step 1. A fix you did not re-run is a new unreviewed
change. Re-run once after fixes. If a must-fix remains, report it; do not start a third pass. In a
read-only role (a checker or evaluator), report the repair instead of making it.

## Required completion report

Never report "done", "green" or a test count on its own. A count is valid only for the files as they were when it ran: any
edit after the run (even test data or a seed) voids it, so run again before you quote it. Fill all three:

- **Verified:** each command you ran, with the lines of output that matter (counts, the red-then-green
  mutation results).
- **Unverified surface:** column 4 from step 3, traces, and anything deliberately not tested.
- **Not run:** checks you skipped, and why.

An empty Unverified line is a claim that the doubles model reality completely. Write that claim out or
fill the line. Report in the `brutal-honesty` register: failures first.

In Stefano's report (Result / Checks run / Not verified / Blockers / Learned), Verified fills **Checks
run**, and Unverified surface plus Not run fill **Not verified**.

## Calibrate

Break only the tests for behaviour this change touched: one mutation per changed rule, not one per test in
the suite. Stop break-runs at about 10 minutes and list the rest as "named only". A suite that grows faster
than the code it covers is scope creep: say so in the report.

A throwaway script gets one run and a sibling glance. Auth, payments, data and anything a client sees
get the full pass, with a fresh-context check. Never skip to zero on anything that ships.

## When not to use

One-line changes with no siblings and no new tests, pure formatting, reading tasks.
