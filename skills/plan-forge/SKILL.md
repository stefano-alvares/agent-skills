---
name: plan-forge
description: >-
  Use when a batch, feature, refactor or repair wave touches more than one file and needs a plan before
  building, usually right after ship-spec defined what ships; or when the owner hands over a brief or an
  approved design. Three modes: light (design batches), standard (multi-file code), high-risk (checkout,
  payments, auth, personal data, a database, 8+ code files).
---

# Plan Forge

Step two of two. `ship-spec` says what ships and when it is done; plan-forge says how, and in what order.
It turns the spec into a locked plan ordered by dependency and risk. Standing rules: evidence only,
done-checks runnable, every ask lands in a bucket, deviations said out loud.

A creative concept, new composition or change to the visitor journey is substantial even in one file. Route the brief by judgment before estimating file count.

Skip it for a small change (CORE.md: 1 to 3 files, one obvious design, no data, auth or payments): do it
and show the check. A plan for that is theatre.

## Pick the mode

| Mode | When | Output |
|---|---|---|
| **Light** | Design, page, copy and polish batches: anything his eye judges on a preview | The batch file: his words, Decided, Defaults, Definition of shipped, chunks split by file |
| **Standard** | A multi-file code change | Light, plus the evidence pass, steps with FILES / CHANGE / PROOF / RISK, and the build contract |
| **High-risk** | Checkout, payments, auth, personal data, a database, 8+ code files or 2+ new services | Standard, plus the high-risk review in `references/high-risk-review.md` |

Page, copy and polish batches stay Light however many files they touch; a form that only posts to an
existing endpoint does not make a batch high-risk.

## 1. Start from the ship spec (light, standard, high-risk)

The batch file's **Ship spec** section (`ship-spec`) is the contract: his words numbered, the mission,
the Definition of shipped and the ask ledger (TASK, DONE, DEFERRED, REFUTED). Read it and plan only the
TASK rows; do not redo it. With no spec yet, run `ship-spec` first for standard and high-risk work; for a
light batch write the Ship spec section inline by its rules. The skeleton for the whole batch file is
`ship-spec`'s `references/batch-file.md`. A gated task is not briefed to a builder until he has answered.

## 2. Decide before dividing (all modes)

The ship spec asked his calls. Sweep for the ones it could not see (forks the evidence pass or the
decomposition surfaces: taste, sitemap, scope, spend, architecture, new dependencies) and ask them in one
round, recommendation first. Record the answers in the batch file under
Decided; lasting taste calls also go to `docs/crew/decided.md`. A fork that cannot be closed yet is
scoped out of the plan explicitly. A builder subagent that meets an undecided fork mid-chunk either stalls
or decides something it does not own.

## 3. Evidence pass (standard, high-risk)

No plan before evidence. Read the code the change touches, trace the real flow end to end, grep the
callers of anything you will modify. Probe instead of quoting: re-check every claim about state (DB
rows, branches, files, checks passing) against the live system, and check every work branch when
"merged" or "landed" matters. A doc that disagrees with reality is a finding and a task, not an
embarrassment.

## 4. Definition of shipped (all modes)

It comes from the ship spec. Every step's PROOF must serve one of its lines; a line no step serves is a
gap in the plan.

Standard and high-risk: write the trace as a table in the batch file before any builder is briefed: each
Definition-of-shipped line, the chunk that owns its proof, the check that chunk runs. A line with no owner
blocks the dispatch. Prose is not enough.

## 5. Decompose by dependency and risk

- Order by what blocks what and what is riskiest, never by category ("types, then components, then
  tests" is filing, not planning). The riskiest or least-known step goes first, as a spike.
- **Vertical slices.** A unit is a narrow, complete path someone can see or a check can prove: one page
  with its signature idea, or one feature through schema, API, UI and its test. Never a layer.
- **A first-preview bound gets its own small unit.** When the plan promises him something to judge within a
  time (for example 60 minutes), cut the thinnest slice that renders it (one state of the page on demo data,
  read-only) as its own unit with its own builder, and deploy it before the full feature lands. One builder
  carrying the whole page is the long pole: the bound slips to that builder's full time.
- **Partition by file ownership.** List the files each unit touches (grep, do not guess). Units whose
  files overlap are one unit. Parallel units share zero files, or one named file with disjoint hunks
  assigned to each. Every cross-dependency names a fallback. Balance units by risk, not size. A merge
  conflict between units with disjoint files means ownership broke: stop and say so.
- **Shared seam.** When two or more units depend on one contract (a type, schema, API or state shape),
  write it as a one-page spec in the batch file and give it to one unit, or build it yourself as the
  prefactor. Fixed interfaces are a precondition for briefing builders on code.
- **Trace the picked design into the seam.** When he picks a design option, list every element on the picked
  screen (each picture, number, label, state and action) beside the field, source or rule that feeds it. An
  element with no source is a seam change or a question to him, settled before builders start. A seam drawn
  before the pick is checked again after it: a build that cannot show what he picked fails its page review.
- **Prefactor before features.** Run `node ~/.agents/tools/health/shape.mjs <repo>` and list the units over a
  limit that the plan's files contain. A step that will change one starts by splitting it (behaviour
  unchanged, tests green), as its own save-point. A plan that adds to an 800-line function without splitting it
  is how the function got to 800 lines.
- **Wide refactors** (a rename or retype across the codebase): expand first, migrate in batches, then
  contract once every migration has landed.
- Light mode stops here: chunks by file, each with Goal, Done when and what makes it differ from its
  siblings. Standard and high-risk give every step a contract:

```
FILES:  exact paths; anything unlisted needs a stated reason (a new file that splits an oversized unit the step owns is always allowed)
CHANGE: the behaviour contract, what and why, not keystrokes
PROOF:  a runnable check or observable fact; for logic, the test and the seam it runs at; never "looks right"
RISK:   what breaks if wrong, and a one-line rollback (omit for trivial steps)
```

Green after every step: build passes, tests pass, nothing half-wired.

## 6. Build contract (standard, high-risk)

```
VALUE:        one line: the user or app value this creates
SYSTEM:       where the logic lives and why there (one authority per domain decision)
REUSE:        existing helpers, patterns and infra this builds on, grep'd, not assumed
SHAPE:        the oversized units this plan touches and the step that splits each; the floor today
              (`health.mjs --check-floor`); files and lines the plan expects to add, so a diff far past it stops
FILES:        the exhaustive list across all steps
NOT BUILDING: what is deliberately skipped, and when to add it
CHECK:        the one runnable check that fails if the core logic breaks
```

If VALUE does not fit one plain line, the design is not understood yet.

## 7. High-risk review (high-risk mode)

Load `references/high-risk-review.md` and run it inside a 20-minute box: REALITY lines on the plan's
premises, the four review sections (architecture with a second design, code quality, tests with a
coverage map, performance), and a decision ledger asked in one round.

## 8. Kill-test, then lock

State the strongest case that this plan is wrong: the assumption that, if false, breaks the sequence,
and the step most likely to surprise. If it lands, replan. If it does not, record it as the plan's
weakest point. Then lock the plan in one sentence, and write the weakest point into the batch file's Plan section.
Deviations during the build are announced with a
reason, never silent.

A plan creates no new permission gate: if the work is authorised, continue into it or hand it off in
the same turn. The one exception he chose: the map gate, owned by `logic-map`. The lead owns the plan; builder subagents may propose narrow, evidence-backed amendments.

## 9. Working memory and hand-off

For anything longer than about three steps, write the plan into the batch file
(`docs/crew/<date>-<slug>.md`) before building. Log locked decisions and failed approaches with the
reason as they happen; re-read the file on every resume. Git and folders: CORE.md, "Subagents and git". Install the main guard
(`~/.agents/tools/main-guard/install.sh <repo>`) in a repo that lacks it.

Where it goes next: the lead orchestrates subagents, freely and in parallel.
- Turn the units from step 5 into chunks that share no files and run the independent ones at once. The
  lead keeps direction, shared seams, integration, commits and the final checks.
- Each brief is readable with zero context: role, model, the repo path (the subagent must `cd` there and
  read `AGENTS.md` first: it starts with neither that file nor CORE), the skills to load, the files it
  owns, its done-check, his standing rules verbatim ("Never merge to main, deploy to production, or read .env files."),
  and the subagent limits: no pushes, no commits, no deploys, no spend, database read-only,
  migrations written but never run, nobody contacted. Servers: the one port the brief names; stop only the pid on
  that port (`lsof -tiTCP:<port> -sTCP:LISTEN`), never `pkill -f` a pattern (it stops other projects' servers).
- Roles: researcher and checker (read-only), builder (owned files only), evaluator (read-only, fresh
  context, never the builder). Model routes (Hermes, a trial since 10 Nov 2026; protocol and measures in
  `~/.agents/docs/crew/2026-11-10-fable-review.md`): every task names its route. `builder` (Sonnet) for code
  chunks with owned files and a done-check, mechanical edits and research. `strong` (Opus, high effort) for
  the evaluator and every review, design options, and chunks that touch auth, database rules, payments or
  concurrency. A builder chunk that fails its done-check twice is redone on `strong`, and the batch file
  says so. A task with no route runs on `builder`.
- Delegate by efficiency. A chunk goes to a subagent when its brief is shorter than the work. The lead does
  chunks under about 15 minutes, fixes to code it just read, and integration. At most three subagents run
  at once (four hit the rate limit). After builder chunks land, the lead reads the whole diff and cleans up
  code and architecture before the evaluator runs. A fix round briefs only the findings to close.
- Subagents edit separate files in the same working folder; only the lead commits. A subagent's summary
  is a claim: read its files and rerun its check before integrating.
- Parallel Claude Code sessions still work: one goal file per session with the same brief contents; the
  planning session integrates and commits.
