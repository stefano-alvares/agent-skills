---
name: fidelity-critique
description: >-
  Use when asked to assess visual fidelity, to set rung targets before building a premium page, or
  before premium UI work is called done when no fidelity check has run. Not a mandatory gate for
  small UI edits.
---

# Fidelity Critique

Fidelity is not polish. It is **commitment**: a design is high-fidelity when
every element can answer "why does this look like THIS product and not any
product in the category?" Low-fi → hi-fi is not a smoothness gradient, it is
a ladder of commitments, and work stalls at the rung where the last
commitment was made. Your job: find the rung, prove it with evidence, and
name the ONE next commitment.

Why this needs a skill: models plateau at rung 2 (template-fi) because rung
3+ requires making a decision the prompt didn't ask for — a premise, a
grammar, a rule that bans a familiar pattern. This skill forces those
decisions to be found (or found missing) in the code, so the critique never
runs on vibes.

For creative acceptance record the minimum of all six dimensions on the actual revision. After repairs reassess affected dimensions from fresh frames. Carry forward an unchanged score only when the cited evidence remains valid. Missing evidence leaves acceptance pending. A repair verdict cannot by itself raise the rung.

## The ladder

Score the target 0–5 where evidence supports it. Source establishes structural
commitments, not every rendered appearance or interaction. A verified design
sits at the HIGHEST rung where ALL checks pass — one
un-ported page or one unratified rule-violation drags the whole target down
(inconsistency reads as "unfinished," which is worse than uniformly mid).

**0 — Wireframe.** Boxes and defaults. Placeholder text/images, browser or
framework default type, no palette.

**1 — Dressed wireframe.** A palette and a font were chosen, applied
globally, and that's the whole design system. Spacing is uniform; every
section is a centered container.

**2 — Template-fi (the AI plateau).** Real content, competent execution,
zero commitments. Tells: identical card grids for anything list-shaped (a grid of real, parallel
inventory is fine; nested and decorative cards are the tell);
mono-uppercase kicker above every heading; pill badges and "NEW" eyebrow
chips (pill-radius buttons alone are not a tell: Apple and Stripe use them); icon-title-text
triplets; cards whose hover lifts with a shadow (a button's tuned shadow and hover lift are the studio
standard, Stefano 24 Nov 2026, not a tell); the palette/theme is guessable
from the product category alone. Nothing is *wrong* — and nothing belongs
to this product specifically. Most "looks generic" complaints are rung 2.

**3 — Committed style.** A real token system (no raw color literals outside
the tokens file), a typography contract (which face carries display / body
/ data, and where numerals must be tabular), a named palette with stated
rules ("accent X only on grounds Y"), and at least one BAN on a familiar
pattern, written down and enforced. Still interchangeable: swap the logo
and another brand could ship it.

**4 — High fidelity.** The design has a **premise (found, native or declared)**:
one sentence naming the world the interface derives from (a real
scene/object/ritual, the product's own native system, or a declared
construct with stated laws), and the premise is **carried** by at least two
derived decisions, not from a component library. A carrier can be a signature
mechanic OR art direction (a photographic treatment, a type system, a colour
logic) that only this premise explains. Restraint qualifies: Aman, Aesop and
Linear carry their premise through photography and type, not gadgets. Mechanics
are never required, and each one must still pass craft.md F7 (one effect with a job). It has a **register grammar**: the house's own answer
to "how does inventory render / how do sections announce themselves / what
is the wayfinding device," different from the category default. Interactive
mechanics have static-complete fallbacks (touch, reduced-motion, no-JS
where it matters). Swap the logo now and the design stops making sense.

**5 — Crafted.** Rung 4 survives interrogation: token discipline is
absolute (grep-clean), contrast is verified in every palette/mode pair,
docs and implementation agree on a single source of truth, contract tests
encode the design decisions so regressions fail CI, and data is truthful
(no placeholder strings can reach a rendered page). The fidelity is
load-bearing, not decorative.

## The six dimensions (score each, then take the minimum)

Score each 0–5 against the ladder. Keep dimension scores HONEST (a 5 stays
a 5 even when another dimension drags the target); the headline rung is the
MINIMUM across dimensions, because fidelity is conjunctive: a beautiful
premise with token chaos still reads unfinished. The table above the
headline is what protects the wins from a shallow reading. Every score
requires cited evidence (file:line, a grep result, or an inspected render/test
with its viewport and state). A score without evidence is invalid — that is
the anti-taste-drift rule. Missing access or evidence is UNKNOWN, not a zero
or a pass. Distinguish an observed absence from a surface you could not check.
If any dimension is unknown, do not assert a verified headline rung; report
the supported dimension scores and, if useful, a labeled source-only provisional
assessment.

**Baseline gate (adopted 16 Nov 2026, WEB-1).** Fidelity is not the whole bar. Before
reporting a headline rung, check the baseline: performance (LCP ≤ 2.5 s and CLS ≤ 0.1 on
mobile, measured), accessibility (body contrast 4.5:1, large 3:1, keyboard focus visible,
alt text on content images), copy (no placeholder, plain and specific, one label per action)
and proof (real reviews, work or figures present where the page asks for trust). A
baseline FAIL is reported in the headline ("rung 4, baseline FAIL: LCP 4.1 s") and caps
the headline at rung 2 until fixed. Unmeasured baseline items are UNKNOWN.

**Inconsistency scoring rule** (how much one gap costs): a surface that
falls back to the category default with no documented house answer caps
THAT dimension at 3 (a gap, not a collapse). A live violation of the
project's own written ban caps its dimension at 2 — drifted-from rules read
worse than absent rules. The minimum-across-dimensions rule then propagates
the cap to the headline; never cap the other dimensions' scores to match.

**Rendered vs. source triage:** grep hits inside code comments, docs, or
test files are not violations — bans on copy (em dashes, placeholder
strings) apply to what a visitor can see. When grepping, triage every hit:
comment/doc → note and drop; content files, markdown pages, template
strings, data consumed by templates → candidate: trace whether it reaches
visitor-visible output. A generated static-output match can establish emitted
content for that build, but not every runtime state or visual property.

1. **Premise.** Is there one sentence, in docs or legible from the code,
   naming the premise (found, native or declared) the design derives
   from? Do mechanics derive from it? (Evidence: design docs, CSS comments, mechanic implementations
   that reference the premise's logic, e.g. light behaving like a lamp, a
   blinking cursor in a terminal brand, or a declared law, not a
   decoration.)
2. **Register grammar.** For each list-shaped surface (inventory, nav,
   sections, menus): does it render in a house-specific form, or the
   category default (card grid, hamburger drawer, kicker+heading)? A
   grammar counts only if it is CONSISTENT — the same answer everywhere,
   or a documented ratified exception.
3. **Token discipline.**
   `grep -rnE "#[0-9a-fA-F]{3,8}\b|rgba?\(" --include="*.css" <src> | grep -v "tokens\|variables"`
   (adjust the exclusion to the project's token file names; triage comment
   hits per the rendered-vs-source rule). Also: is there a stated rule for
   when each accent may appear, and is it followed? Hardcoded-literal
   islands are the clearest mid-fi tell available to a model — they need
   zero taste to find.
4. **Type & data contract.** Named face per role (display/body/data),
   tabular-nums on every money/count surface, real data shapes (refs,
   units, certifications) rather than lorem-adjacent filler. Check the
   highest-stakes number on the highest-stakes page first.
5. **Fallback completeness.** Every pointer/hover mechanic: what does it
   look like on touch, under prefers-reduced-motion, before JS runs? The
   rest state must be complete, not broken-waiting-for-input. (Evidence:
   the media queries and JS guards, or their absence, establish source intent;
   exercise the relevant touch, reduced-motion, and pre-JS states to verify
   the rendered fallback. Mark unexercised behavior unknown.)
6. **Coherence & truth.** Do docs and code agree (is a source of truth
   declared)? Are the design's own bans enforced everywhere or explicitly
   ratified? Can placeholder/unfinished content reach a rendered page?
   Run the project's build + tests if present; a failing design-contract
   test is evidence here.

## Does the change earn its place?

For substantial studio site revisions, give a comparative verdict separately from the six scores. A polished implementation can still lose. Skip this comparison for an isolated fidelity question.

- Inspect matched phone and desktop views of both versions, including adjacent content. Use neutral labels and withhold which one the maker prefers. If the reviewer already knows which is new, disclose that. Only describe a test as blind if it actually was.
- Before reading the rationale, state what each view communicates, what the visitor can do next and what evidence supports the promise. Recheck the actual interaction, reduced motion and fallback where relevant. Keep observations separate from predicted user behaviour.
- Compare the gain against displaced content, extra scrolling, competing actions and changes in distinctiveness. Cite the exact moment or detail that earns the space. If an effect vanishes when the caption is removed, explain what the caption contributes.
- Recommend **keep current** for a tie, regression or rejected premise. Choose **revise** only for a specific fix to a worthwhile idea, **advance** for a demonstrated gain with no material regression, or **unverified** if the comparison is missing. Never treat advance as owner approval. Do not require another design iteration to raise a score on a rejected premise.

## Procedure

1. **Resolve the target** (page, component, or whole app). Read the
   project's design docs first if they exist (DESIGN.md, PRODUCT.md);
   score against the project's own stated rules before generic ones.
2. **Collect evidence per dimension** — greps, file reads, build/test runs,
   and permitted rendered/interaction checks. Label source-only evidence.
   Source presence does not prove contrast, legibility, responsive appearance,
   or working fallbacks. Render with `shots.cjs` (CORE.md) where a URL exists;
   if rendered access is missing, state the affected unknowns rather than
   substituting source inspection for visual verification.
3. **Score the six dimensions** only where evidence supports them. When all
   six are verified, minimum = the rung. Otherwise label the headline unverified
   and distinguish any source-only provisional assessment from rendered proof.
4. **Name the next commitment.** One paragraph: the single decision that
   moves the target up exactly one rung, phrased as a commitment to make
   ("choose the premise and derive the inventory display from
   it"), not a list of chores. If the target is at rung 2, the answer is
   almost always a premise + one ban, never "add more polish."
5. **Report** in this exact structure:

```
## Fidelity: rung N — <rung name>

Baseline: <PASS / FAIL: item and value / UNKNOWN: item> (a FAIL caps the headline at rung 2)
Evidence scope: <source-only / rendered states checked; exclusions and unknowns>
If a dimension is unknown: headline UNVERIFIED, not a verified rung N.

| Dimension | Score | Evidence |
|---|---|---|
| Premise | n | file:line — one clause |
| Register grammar | n | ... |
| Token discipline | n | grep result summary |
| Type & data contract | n | ... |
| Fallback completeness | n | ... |
| Coherence & truth | n | ... |

**Comparative verdict (substantial studio revisions only):** <decision, strongest gain, cost, evidence and unknowns>
**What is already committed:** <2-3 bullets, so wins are protected>
**The next commitment:** <one paragraph>
**Drag-downs:** <anything scoring below the mode — the inconsistencies>
```

## Using this to DEFINE fidelity before building

When invoked before/while building (not critiquing): run the ladder in
reverse. Write the rung-4 commitments FIRST — premise sentence, 2 mechanics
derived from it, register grammar answers for every list-shaped surface,
the ban list — into the project's DESIGN.md. Then build. A model given
committed rules executes rung 4; a model asked for "a nice page" returns
rung 2. That asymmetry is the entire reason this skill exists.

## Boundaries

- The evaluator runs this rubric after its own cold read and scoring order (`~/.agents/agents/evaluator.md`);
  this skill answers only "which rung, and what's the next commitment."
- Do not conflate fidelity with maximalism: a rung-5 design can be austere.
  Motion, texture, and interactivity only count when derived from the
  premise; otherwise they are rung-2 decoration and should be scored as
  such.
- Respect the project's ratified exceptions (a documented rule beats this
  skill's defaults) — but an exception documented AFTER the violation, with
  no constraint attached, is drift wearing a ratification costume; flag it.
