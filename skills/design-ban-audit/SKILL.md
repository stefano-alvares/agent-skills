---
name: design-ban-audit
description: Use when UI/CSS work is about to be called done, or when auditing an existing frontend for generic-AI aesthetics. Runs mechanical greps for the default design bans plus the project's own docs/crew/bans.md, and returns file:line hits with a PASS/FAIL verdict.
---

# Design Ban Audit

1. Read `docs/crew/bans.md` and `DESIGN.md`. They add to or override the defaults below: permitted tokens,
   ratified exceptions, bans the project already made.
2. Run the defaults with the script below.
3. Turn each ban in `bans.md` into a grep where it is greppable (a class, property, colour, word, character)
   and run it over the same folders. List the bans you cannot grep as manual checks.
4. Read the hits. A raw match is a candidate; set it aside only if it is in a comment, a permitted token,
   a functional border, or a ratified exception. Every other hit is a finding: fix it or justify it in one
   line. Zero silent passes.

Whole-repo mode (below) is the lead's once-per-round audit on the integrated preview. Reviewing one builder
subagent's chunk? Use Review mode at the end instead.

```bash
~/.agents/tools/design-ban-audit/audit.sh <repo>            # every default ban, hits grouped by rule
~/.agents/tools/design-ban-audit/audit.sh --count <repo>    # one "<rule> <count>" line per rule
```

The script holds the patterns (gradient text, glassmorphism, layout animation, `transition: all`, thick borders,
raw colours outside the tokens file, `100vh`, scroll pace, em dashes, AI-tell copy, emoji, hover-scale and loops,
accessibility overlays, `clip-path` rounding). It is the one copy: add or change a default ban there, not here.
It searches `src app components pages styles lib public` plus root-level source files, or the repo root if
none exist. `--strict` exits 1 on any candidate, for a project that wants the audit inside `npm run check`.
Glassmorphism is allowed on overlays above scrolling content (sticky nav, sheet, modal) with text contrast
checked on the busiest content beneath; it is a finding on static cards. ScrollTrigger and plain scroll
listeners are fine.

Em dashes count only where a visitor can see them: drop hits in comments, docs and tests. The em-dash ban is house
style (Stefano's call, kept 16 Nov 2026), not an evidence-based rule; report it as style.

Pill check (manual): pill-radius buttons are allowed; pill badges, tags and "NEW" eyebrow chips are findings.

Button and radius check (manual, studio rule, Stefano 24 Nov 2026): every button has a radius above 0 and a tuned
shadow at rest (layered, ink-tinted, not pure black); its hover lifts with a larger, softer shadow under
`@media (hover: hover)`, and reduced motion drops the lift. Cards and in-layout images have rounded corners;
full-bleed media meeting the viewport edge is exempt. A flat or square button, a button with no hover lift, or a
square in-layout image is a finding. A lift-and-shadow hover on a card is still a finding unless the project
allows it. The script's `clip-round` rule finds rounding by clip-path, which cuts the element's own focus ring
(a finding on any focusable element).

Manual checks (not greppable): font-weight changing on hover, ease-in on entrances, mixed icon sets,
motion that runs on its own past 5 seconds, generic shadows with no design intent, default font stacks where a face was
specced, spacing off the project's scale, nested radius (inner = outer minus padding), unthemed browser
surfaces (selection, focus rings, tabular numerals), and the rest of the AI-tells list in
`premium-site-standard` `references/page-rules.md`.

This audit reads source only. Pair it with a real render check at desktop and phone width:
`node ~/.agents/tools/shots/shots.cjs <url> <out> <routes>`, or a browser screenshot.

Output: one line per hit, `file:line - rule - violation or justification`. Then the verdict: PASS (every hit
fixed or justified) or FAIL (list the violations). Use UNVERIFIED only when the files cannot be read. The
evaluator folds the hits into its ranked findings (`~/.agents/agents/evaluator.md`).

When review catches a new mid-fi tell, the reviewing subagent proposes the new ban line in its return; the
lead adds it to the project's `docs/crew/bans.md`, and to this list if it applies to every site.

## Review mode (scoped to a chunk)

```bash
~/.agents/tools/design-ban-audit/audit.sh --base <chunk base ref> <repo>
```

When reviewing a builder's chunk, a hit counts only on an ADDED line since the chunk's base ref (the save-point
commit it started from), plus uncommitted edits and untracked files. Pre-existing hits go under Later with a
count (whole-repo count minus review-mode count, from two `--count` runs), never as the gating finding. Run the
whole-repo count first. Review mode leaves `md` and `mdx` out of the em-dash check. Read-only: only `git diff`
and `git ls-files` run.

Until 29 Nov 2026 the review-mode block in this file dropped the three case-insensitive rules (scroll pace,
AI-tell copy, accessibility overlays): its `g` took `-i` as the pattern. A chunk review from before that date
did not check them.
