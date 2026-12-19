# agent-skills

My own [Agent Skills](https://code.claude.com/docs/en/skills) for Claude Code, Hermes and pi: 16 skills for
building software and frontends with an agent. Skills I use only for my studio's client work stay private.
Third-party skills are not vendored here (see [Third-party skills](#third-party-skills)).

Most of them are forcing functions. They make a model do what a careful engineer does without being asked:
define what ships, plan from evidence, test against reality, and refuse to call work done on a guess.

## Skills

| Moment | Skill | What it does |
|---|---|---|
| Before code | **idea-gate** | Gates a new idea before anything is built: six forcing questions, a scorecard, and a build / narrow / shelve verdict. |
| | **ship-spec** | What ships and how you will know: the owner's words numbered, a definition of shipped as 3 to 5 checkable lines that stay FAIL until evidence turns them PASS. |
| | **logic-map** | Maps wanted outcomes into scenarios, the rules each part must guarantee and who owns each. For new apps and anything that touches a database, auth, payments or personal data. |
| | **plan-forge** | How and in what order, after ship-spec. Riskiest first, vertical slices, chunks a cheaper model can finish. Light, standard and high-risk modes. |
| Debugging | **diagnose** | For bugs that span files or services: a red loop first, then a logic map to find the broken link by contradiction, then a fix with a regression test. |
| | **mission-debug** | For behaviour that "feels wrong" rather than crashes. Traces the symptom to the contract, prompt, schema or state rule that forces it. |
| Before calling it done | **falsify** | The done-gate: get a real signal, scan siblings, break each test, report what is verified and what is not. |
| | **raze-review** | Architecture review of a finished batch, or an audit of an app that has grown too wide. Review-only, never edits. |
| | **brutal-honesty** | Anti-sycophancy register for verdicts, reviews and brainstorms: verdict first, every claim labelled, no flips without new evidence. |
| Design and frontend | **brand-idiom** | Replaces generic web components with ones derived from the brand's native idiom (physical object, editorial, instrument, archival, terminal, architectural). |
| | **colour-wheel** | Judges and picks colours on a measured OKLCH wheel, with scripts for boards, contrast and pixel diffs. |
| | **design-ban-audit** | Mechanical grep audit for generic-AI design tells, plus a project's own bans. Returns file:line hits and a PASS/FAIL verdict. |
| | **fidelity-critique** | Grades UI on a low-fi to high-fi ladder with cited evidence, and names the next commitment. |
| The system itself | **skill-intake** | Evaluates a proposed change to the agent harness before it lands. |
| Running a feature | **feature-loop** | Opt-in. Takes one approved feature from request through a working slice, Crew execution, evidence and the furthest release step it is allowed. Resumes an open batch. |
| | **crew** | Opt-in. Dispatches independent plan-forge tasks in parallel, recovers interrupted workers and folds their evidence into the Feature Loop batch. |

Each skill's own `description` says when it fires.

## What is here

| Path | What it is |
|---|---|
| `skills/` | The 16 skills above. |
| `tools/design-ban-audit/audit.sh` | The grep audit that `design-ban-audit` runs. |
| `tools/crew/`, `tools/kit/batch-status.mjs`, `tools/ledger/append.mjs`, `scheduled/runner.md` | The checks and the runner that `crew` and `feature-loop` call: task checks, the next-action decider, batch status blocks and ledger lines. |
| `archive/` | Retired skills. Nothing loads from here. |
| `docs/` | Older batch notes and skill evaluations. |

Some skills point at files from my private setup: an always-loaded rules file (`CORE.md`), an evaluator
subagent, a few private skills, and helper tools under `~/.agents/tools/` (screenshots, health checks, a
palette tool). Those are not in this repo. The skills still read on their own; treat those steps as optional.

## Install

Claude Code loads skills from `~/.claude/skills`. Clone the repo, then link each skill. Do not link the whole
folder: `~/.claude/skills` usually holds skills from other sources too.

```bash
git clone https://github.com/stefano-alvares/agent-skills ~/.agents
for s in ~/.agents/skills/*/; do ln -sfn "$s" ~/.claude/skills/"$(basename "$s")"; done
```

Hermes: `hermes config set skills.external_dirs '["~/.agents/skills"]'`. Pi loads `~/.agents/skills` by itself.

## Third-party skills

Skills from other authors live on my machines but are listed in `.gitignore` and are not part of this repo.
Their sources are in `.skill-lock.json` or in each skill's frontmatter.

Two skills here include third-party work, with its licence next to it:

- `colour-wheel`: the method, `scripts/color.py`, `scripts/dom_colors.js`, `scripts/ocr.swift` and
  `references/principles.md` are Charles Liu's ([charles-skills](https://github.com/LemonFace0309/charles-skills),
  MIT). See `LICENSE-charles-skills.txt`.
- `plan-forge`: the high-risk review is adapted from gstack's plan-eng-review (Garry Tan, MIT; see
  `references/LICENSE-gstack`). "Design twice" and its red flags derive from pstack's architect skill
  (Lauren Tan, MIT).

Commits before 2026-08-21 did vendor third-party skills into `skills/`, without their licenses
attached. They came from [mattpocock/skills](https://github.com/mattpocock/skills) (MIT),
[Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) (MIT),
[UditAkhourii/adhd](https://github.com/UditAkhourii/adhd) (MIT) and
[Graphify-Labs/graphify](https://github.com/Graphify-Labs/graphify) (Apache-2.0). Copyright stays
with those authors under their respective licenses. Go to the upstream repos for current versions.

## License

MIT, see [LICENSE](LICENSE). It applies to my own work here. The third-party parts above keep their own
licences.
