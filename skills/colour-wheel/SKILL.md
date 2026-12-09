---
name: colour-wheel
description: Use when judging or picking colours. Wheel-measured fixes.
---

# Colour wheel

A palette verdict is a **breakdown**: a picture of where each colour sits on the OKLCH wheel and how much of the
screen it takes, plus the accent formula checked line by line with numbers. "The blue feels heavy" gets no action.
"Blue covers 5.5% of the screen and the red accent 0.3%, so visitors read blue as the brand" does.

Use it to answer "is this palette good?", to pick an accent, to compare a site with its peers, or to show a client
why a colour works. Precedence, highest first: the project's `DESIGN.md` and `docs/crew/decided.md`, then
`premium-site-standard` `references/colour.md`, then `references/principles.md` here. A client's established brand
colours are facts: judge around them. A change to a palette Stefano decided is a question to him, never an edit.

Credit: the method is Charles Liu's (charles.unemployed; github.com/LemonFace0309/charles-skills,
`charles-color-analysis` and `charles-hero-mockups`, MIT). `scripts/color.py`, `scripts/dom_colors.js`,
`scripts/ocr.swift` are his files, unchanged, from commit 08026e8 (23 Nov 2026); `references/principles.md` is his file
from 710549e (24 Nov 2026). Licence in `LICENSE-charles-skills.txt`. `scripts/wheel.py`, `scripts/tokens.py` and
`scripts/frames.cjs` are ours.
Needs Python 3 with numpy and Pillow, and Playwright from `~/.agents/tools/shots`.

## Picking a palette

To choose colours (a new site, a rebrand, "make it premium", a client asks for directions), use the palette tool:
`~/.agents/tools/palette/README.md`. It measures real reference sites, derives every role for light and dark from a
few seeds, solves contrast, gates the result against this skill's formula and the references, and renders the
palette on the live site. The steps below then judge what it built. Stefano's yes, 27 Nov 2026.

## The formula (what the wheel shows)

All values OKLCH: L lightness 0 to 1, C chroma, H hue in degrees. Chroma under 0.04 counts as neutral.

1. **Two bases**, one dark and one light, at least 0.40 apart in L. Usually one carries hue and one is near neutral.
2. **One accent**: the most vivid colour on the page, at 80% or more of the chroma its hue can reach at its L.
3. **Distance**: the accent sits 120 to 180° around the wheel from every coloured base; 75° is the floor. Closer, it
   reads as a shade of that base. A quieter colour within 35° of the accent is its **echo**, which is good.
4. **Calm ground**: the field's chroma is at most 55% of the accent's.
5. **Share**: on a marketing page the accent is 5 to 12% of each viewport (the action plus one highlight); in hero art
   15 to 30%, on the subject. No other colour out-covers it, or visitors read that colour as the brand.

Then the system: pop (accent 1.8x or more the next hue's chroma) or harmony (1.5x or less), never in between;
neutrals tinted toward the palette (C 0.005 to 0.025) and all one temperature; text floors (APCA Lc 75 body, 60 on
the accent). `references/principles.md` has the why and the fix for every number.

## Steps

1. **Route and intent.** Name the surface (landing, graphic, hero, app) and write one line: what it is, for whom, the
   mood, where the eye should land. Mood words not in the brief are marked inferred.
   Done when: the route and the intent line are written in the batch file.

2. **Tokens.** For a codebase, read the palette as built:
   `python3 <skill>/scripts/tokens.py <styles.css> [--light ':root'] [--dark ':root[data-theme="dark"]']`.
   Give every colour a role (field, second, accent, support, neutral, text) and a plain name.
   Done when: every designed colour in both themes has a role and a name.

3. **Measure the renders.** Shares come from pixels, never from a guess:
   `node <skill>/scripts/frames.cjs <url> <dir> --scheme=both <route> ...`, then
   `python3 <skill>/scripts/color.py measure <frame> --route landing --scale 1 --no-text --out <dir>` on every frame.
   Average each colour family's share over the frames of a page and over the site. Read the `flag:` lines.
   Done when: every page has a measured share for every colour family, in both themes, at 1440 and 390.

4. **Draw the breakdown.** One board per theme:
   `python3 <skill>/scripts/wheel.py 'field/Paper:#F2F2F2@92' 'second/Ink:#1D1D1D@2' 'accent/Forge Red:#D61F1F@0.3' ... --name "<Brand> light" --intent "<line>" --route landing --out <dir>`.
   Open the PNG and look at it: the green band is where an accent pops, the arcs carry the degree gaps.
   Done when: each board is opened, read, and every FIX line is either a finding or explained as intended.

5. **Peers.** For a brand or a site verdict, measure the first screen of 5 or more real sites from the client's world
   the same way (step 3) and put their splits beside ours. Our numbers mean little alone. `measure` counts photos,
   video and portfolio tiles as colour, so look at each peer frame and write down what carries its colour: designed
   (UI, type, fields) or content. A site with no work to show has to carry its colour in designed elements.
   Done when: a table of peer splits, accents and colour sources sits beside ours in the batch file.

6. **Directions.** When the verdict is not "keep", give 2 or 3 directions, each a complete palette run through
   `wheel.py`, previewed by injecting token overrides into the live page and rendering 1440 and 390 in both themes
   (pixel recolouring lies about UI). Each direction names its reference and its cost. Fix one channel per finding:
   unreadable or flat in greyscale, move L; too loud, lower C; wrong mood or two lights, turn H 10 to 25°; nothing
   leads or the accent is too small, change which elements carry the colour. Never fix by adding a colour.
   Calibrate against what generated pages default to: as of Nov 2026, a near-black field with one acid-green or
   vermilion accent, and a cream field with a terracotta accent, are the commonest looks of AI-made pages, and
   committing harder can land a palette on either. When the brief leaves colour free and a direction lands there, say
   so in its cost and add a direction that does not, measured like the others; keep the look when the brief or the
   brand asks for it (Charles Liu, 710549e). The palette tool's gate flags both looks.
   When someone says the colours "feel similar", check value before hue: two accent-like colours inside L 0.45 to 0.7
   read as one mush even when they sit 120° apart. The usual fix is structural: drop one into a deep base (L 0.35 or
   less) and keep one accent. Build the directions on that one structure and vary only the accent, so the comparison
   shows the hue choice and nothing else. A dark label on a light accent needs a hover that lightens the fill.
   A stylesheet imported into a cascade layer (`@import ... layer(...)`, common with Tailwind v4) loses to any
   unlayered override whatever its specificity: restate the dark ground, surface and ink inside the injected dark
   block, or the dark demo renders light. Run `color.py contrast <label> <fill>` on every proposed fill before it is
   written down; a toned dark accent often drops a white label under 4.5:1.
   **Measure the change, not the tokens.** A new palette that keeps the client's ground and accent can change a dozen
   tokens and still move almost no pixels. Diff each direction's renders against the page it replaces (share of
   pixels that moved more than 8/255, per mode and width) and report the number. Under about 10% outside the
   accent is a re-tint, not a new palette, so say that. Two directions that differ from each other by under about 5%
   are one direction and a variant: say so (27 Nov, a client A/B: both harnesses' round 1 changed the tokens and
   moved 0.2% to 11% of the page; both evaluators failed it as "not a strong palette"). The pixel share counts every
   field pixel as moved, so it cannot tell a variant from an opposite: also report the mean OKLab dE between each
   pair of directions; under about 0.08 is one idea at two values (9 Dec, a client's colour round: 54% of pixels apart, dE
   0.057). Before building, list the project's colour bans and test every surface of each direction against them,
   not only the field: panels, slates, sign cards, the header veil, buttons. A logo's colour counts as the accent
   for a "one accent" ban. Check earlier options for the same question, by token, not only by screenshot (9 Dec:
   one direction broke two bans on its panels and repeated an 8 Dec option's ground within 2/255).
   Done when: each direction has its board, its renders, its pixel diff against the page it replaces, a passing
   contrast line per label pair, and one line of cost.

7. **Report**, verdict first: what the palette does, the biggest problem with its numbers, then Keep (1 to 3), Fix
   (ranked, each: what you see with numbers, why viewers feel it, the exact change in OKLCH and hex, the cost), the
   directions, and the boards. Say "complementary" only with the gap in OKLCH degrees: the painter's wheel puts orange
   opposite blue, OKLCH puts amber there.
   Done when: every claim carries a number from steps 3 to 5, or is marked inference or guess.
