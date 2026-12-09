# Whole-harness audit: probes and design evidence

For rating, redesigning or simplifying the whole dev system (Claude Code + Hermes + `~/.agents`), not one
candidate skill. Output is a ship-spec batch file, not a skill-evaluation report.

## Procedure

1. **Read the history first.** `~/.agents/README.md`, the batch files in `~/.agents/docs/crew/`,
   `~/.agents/docs/skill-evaluations/*.md`, `~/.claude/CLAUDE.md`, and the AGENTS.md of the active repos in
   `~/Desktop/Business-projects`. Earlier rebuilds and why they were made live there; a proposal that repeats
   a reverted design is invalid.
2. **Probe, do not quote.** Run each and record the count:

   | Question | Probe |
   |---|---|
   | How often does the system itself change? | `ls ~/.hermes/backups \| grep -iE "team\|rebuild\|profile\|soul\|quality\|to-ten"`; `ls ~/.hermes/profiles/.deleted \| wc -l` |
   | Was the thing being redesigned ever used? | sessions whose `cwd` is its home in each profile's `state.db`; its own session log or progress file. Near zero means the design is untested, not broken: say the count first, before proposing any rebuild |
   | Who rewrote its rules, and how often? | `~/.hermes/skills/.curator_ledger.jsonl` (actor and session per patch), `patch_count` in `~/.hermes/skills/.usage.json`, and the pre-patch versions in `~/.hermes/.curator_backups/blobs/` (`rg -l '^name: <skill>$'` plus mtimes) |
   | Which model does each entry point run on? | `hermes profile list` (Model column); the `model` column of the newest `sessions` rows. A launcher without `-p` runs on the default profile's model |
   | Is work shipping meanwhile? | per repo: `git log --all --date=short --format='%ad %h %s' -8`; "baseline" / "snapshot of uncommitted work" commits mean unshipped work |
   | What can each harness see? | `hermes skills list \| grep external`; `ls -la ~/.claude/skills` (should be symlinks into `~/.agents/skills`) |
   | Which always-on voices compete with CLAUDE.md? | `enabledPlugins` in `~/.claude/settings.json`; per plugin, `hooks.json` under `~/.claude/plugins/cache/<market>/<plugin>/<ver>/`: SessionStart / UserPromptSubmit hooks inject every session; read the injected text (superpowers' `using-superpowers` forces skill invocation and brainstorming-first) |
   | Do skills still address retired agents? | `grep -rniE "[a]tlas\|[a]rgus\|[m]ason\|[k]anban\|[l]iaison\|[c]rew-board\|[s]tudio-build\|[d]ev-build\|[q]uality-layer\|[g]oal-split\|[p]ixel-critique\|[p]rofiles/reviewer" ~/.agents/skills --include=*.md` (the brackets stop the probe matching its own line) |
   | Plugin junk in repo context files? | `grep -l "claude-mem-context" ~/Desktop/Business-projects/*/AGENTS.md` |
   | Are proven tools in version control? | `git -C ~/.agents status --short tools` (any `??` line = not in git, at risk); run `node ~/.agents/tools/shots/selftest.cjs` (about 70 s) before relying on shots/webchecks |
   | Repo kit coverage | per repo: AGENTS.md, DESIGN.md, `docs/crew/decided.md`, `docs/crew/bans.md`, `"check"` in package.json |
   | Any measured data? | `~/.hermes/evals/scorecards/*.md`; skill-usage counts in `docs/skill-evaluations/` |

3. **Inventory assets before proposing machinery.** He has already built most parts (shots/webchecks,
   scenarios + floorplan, health, quality sweep, the main guard hook, the sandboxed eval runner, deny rules in
   settings.json, the never-list hooks in `~/.agents/tools/never-list`, the spend script in
   `~/.agents/tools/ledger`). The retired team's hooks still sit in `~/.hermes/agent-hooks` (secret guard,
   proof and shots gates, a 1,000-line shell parser in `gatelib.py`): list that folder before writing any
   guard. The usual gap is wiring and stability, not a missing tool. Reuse and move into git before
   building anything new.
   **At a model release**, before anything else: (a) `grep -rn -i` the old model's name over CORE.md and the
   skills, and compare `hermes config get model` with the model the session reports; (b) rerun the
   evaluator's three blind fixtures (`agents/evaluator/tests.md`) on the new model and log the table there:
   its earlier passes do not carry over; (c) run `python3 ~/.agents/tools/never-list/selftest.py` and
   `hermes hooks doctor`; (d) read the last batch's process from its batch file, `state.db` (session times,
   `session_model_usage`) and `logs/errors.log`, not from memory.
4. **Verdict first** in the brutal-honesty register: failures with counts, then what is strong, earned.
5. **Write the batch file** in `~/.agents/docs/crew/<date>-<slug>.md` (his words verbatim and numbered,
   ship-spec, plan-forge plan, kill-test). Draft any always-on file in `~/.agents/staging/<date>-<slug>/`;
   do not wire it live until he answers.
6. **Live changes:** only the lead's own Hermes profile config. Claude Code plugin toggles, archiving skills, spend on
   eval runs and anything Claude Code loads globally are his calls, asked in one round with a recommendation.
   Once he says yes to a plugin toggle: copy `~/.claude/settings.json` to the profile's `backups/`, set the
   plugin's `enabledPlugins` value to `false` (keep the entry, so it is one edit to undo), check the file
   still parses as JSON, and confirm with `claude plugin list`. Then grep the always-loaded files for what
   the plugin left behind: `~/.claude/CLAUDE.md` naming it, claude-mem's `<claude-mem-context>` blocks in
   repo AGENTS.md / CLAUDE.md files. Those are agent-file edits: list them and ask, per the rule below.
   Edits to always-loaded agent files (any AGENTS.md, CLAUDE.md, SOUL.md) raise an approval prompt: ask for
   the edit in the reply and make it while he is present. A timed-out prompt refuses the write; do not
   retry it by another path, list it under Blockers.
7. **Legacy mechanisms he finds confusing** (branch prefixes, git hooks, extra checkout folders left by a
   retired team): say plainly what the thing does, what enforces it (the hook or file path), and what it left
   behind (counts per repo), then propose the simpler replacement and ask for one yes. Delete nothing before
   that yes. After the yes, run the change with `references/repo-sweep.md`.

## Wiring always-on text per harness

The core rules must reach both harnesses from one source file:

| Harness | Always loaded | Notes |
|---|---|---|
| Claude Code | `~/.claude/CLAUDE.md`, plus the repo's CLAUDE.md / AGENTS.md | Import a shared file with an `@~/.agents/<file>.md` line instead of copying it. SessionStart and UserPromptSubmit hooks of enabled plugins also inject text every session. |
| Hermes | the profile's `SOUL.md` (every session); one project file from the cwd (`.hermes.md` walks up to the git root; `AGENTS.md` / `CLAUDE.md` are cwd only) | Each context file is capped at 20,000 characters (head and tail kept). Cross-project rules go in `SOUL.md`, not a home-level AGENTS.md. Shared skills: `hermes config set skills.external_dirs '["~/.agents/skills"]'`. |

Test a wiring change with fresh sessions in both harnesses on fixed briefs (small fix, page batch, data
batch) with no skill named in the prompt, and compare against a run on the old setup. A rule that only
works when the prompt names the skill is not wired.

## Design principles and their evidence

| Principle | Evidence |
|---|---|
| Routing lives in always-loaded text; skills carry depth, not the trigger | Vercel, "AGENTS.md outperforms skills" (Jan 2026): skill never invoked in 56% of cases; explicit "use the skill" line reached 79% and was wording-fragile; an 8 KB index in AGENTS.md hit 100%. His own record: a lead agent loaded ship-spec and plan-forge 0 times across 55 cards. |
| Short map, deep docs | OpenAI, "Harness engineering" (Feb 2026): one big AGENTS.md failed; ~100-line AGENTS.md as table of contents; `docs/` is the system of record; agents cannot use what is not in the repo. |
| Enforce, do not remind | OpenAI: invariants in custom lints and structural tests whose error messages tell the agent the fix; human taste captured once, enforced continuously; recurring cleanup runs. |
| Default-FAIL done contract, one slice at a time, browser proof | Anthropic, "Effective harnesses for long-running agents" (Nov 2025): feature list where all start failing; one feature per session; progress file + git commits; test end to end in a browser as a user would. |
| The builder never grades itself | Anthropic, "Harness design for long-running application development" (Mar 2026): self-evaluation is lenient; a separate skeptical evaluator is far more tractable. Design rubric: design quality, originality, craft, functionality, weighted to the first two; evaluator drives the live page (Playwright); few-shot calibration; agree what done looks like before code. Primitives in `anthropics/cwc-long-running-agents`; Claude Code ships `/goal`. |
| Re-examine at model releases, not weekly | Anthropic (Mar 2026): strip scaffolding that stopped being load-bearing when a new model lands. His history: about 2.4 system rebuilds a week coincided with little shipped. |
| Compound every correction | Every, "Compound engineering": after each round ask "would the system catch this automatically next time?"; put the answer in a check first, docs second. |
| Measure, do not trust felt speed | METR (Jul 2025, Feb 2026 update): developers felt faster while measured slower; self-reports stay unreliable. Use a ledger. |
| Audit the runtime before the design | His record: a learning system rebuilt about seven times under new names, each version copying the last one's design and adding rules, with no lesson ever logged. The causes found were runtime, not text: a cheap default model behind the launcher, a background review rewriting the rulebook unasked, and a builder persona plus studio memory injected into every lesson. |
| Never let an agent edit the rules it runs under | Same record: one rulebook gained dozens of unreviewed patches in an evening. Rules that must hold live where no session or background job can write them (a separate profile, review and curator off, a guard on `skill_manage`). |

## Research notes

- Primary sources first: vercel.com/blog, openai.com/index/harness-engineering, anthropic.com/research,
  every.to/guides/compound-engineering, metr.org/blog.
- If an extracted article shows `...` gaps where sections were dropped, extract a mirrored or annotated copy
  (search the exact title) to get the missing section, then cite the original URL.

## Parity probes: Hermes profile against Claude Code

Run these before blaming the model. Each one was a real gap on 19 Nov 2026 (batch
`docs/crew/2026-11-19-hermes-parity.md`).

| Probe | Command | Want |
|---|---|---|
| Lead effort | `hermes -p <profile> config get agent` and `effortLevel` in `~/.claude/settings.json` | The same level. An unset key means `medium`. |
| Cache TTL | `hermes -p <profile> config get prompt_caching.cache_ttl` | `1h` for a lead that waits on subagents. |
| Start folder | `select cwd from sessions` in the profile's `state.db` | The repo, not the home folder. AGENTS.md loads only from the start folder. |
| Default route | `delegation.backends.model_map.default` | `builder`. A default of `strong` sends every unlabelled task to Opus. |
| Desktop probe | `time hermes --version` | Under 15 s. Over that, the desktop app reports "no usable Hermes install" and Repair loops. |
| Dead logins | `grep -c "terminally invalid" <profile>/logs/errors.log` | 0. |
| Orphans | `hermes doctor` | No "Orphan alias" lines. |

Compare output, not feel: tokens and API calls per session from `state.db` and the Claude Code JSONL
files, and `git log --numstat` for the same window.
