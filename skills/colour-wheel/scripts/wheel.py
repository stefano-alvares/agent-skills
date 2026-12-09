#!/usr/bin/env python3
"""Colour-wheel breakdown: one board that puts a palette on the OKLCH wheel and checks the accent formula.

  python3 wheel.py 'ROLE[/Name]:COLOUR[@share]' ... [--name NAME] [--intent TEXT] [--route landing|graphic|hero|app]
                   [--out DIR]

ROLE is one of:
  field    the largest ground (exactly one)
  second   the other base: the ink, or a second ground (exactly one)
  accent   the one loudest colour (exactly one)
  support  any other chromatic colour (links, drawings, a carried section)
  neutral  any other grey, cream or off-black (surfaces, muted text, lines)
  text     reading text when it is not the second base
COLOUR is hex or oklch(L C H). Name is optional ("accent/Forge Red:#d61f1f@3"). share is % of the screen, read off a
render with color.py measure, never guessed; leave it off when unmeasured and the area check says so.

Writes <out>/<name>.wheel.png and <name>.wheel.json, prints the checks. Colour maths comes from color.py (Charles Liu,
MIT, see LICENSE-charles-skills.txt). The board, the formula checks and their wording are ours.
"""
import argparse
import json
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
import color as C  # noqa: E402

ROLES = ("field", "second", "accent", "support", "neutral", "text")
BANDS = {"landing": (5, 12), "graphic": (8, 20), "hero": (15, 30), "app": (0, 10)}
NEUTRAL = 0.04          # under this chroma a colour does not count for hue distance (creams, greys, blacks)
GROUND = "#F7F7F5"
INK = "#1B1B1B"
SOFT = "#6B6B6B"
GOOD, BAD, NOTE = "#2E7D4F", "#C0392B", "#8A6D1F"


def parse(tok):
    m = re.match(r"^([a-z]+)(?:/([^:]+))?:(.+)$", tok.strip(), re.I)
    if not m or m.group(1).lower() not in ROLES:
        raise SystemExit(f"not a palette entry: {tok!r} (use 'role[/Name]:#RRGGBB[@share]', role one of {', '.join(ROLES)})")
    role, label, rest = m.group(1).lower(), m.group(2), m.group(3)
    share = None
    if "@" in rest:
        rest, s = rest.rsplit("@", 1)
        share = float(s)
    c = C.describe(C.parse_colour(rest))
    c.update(role=role, label=(label or "").strip() or None, share=share)
    return c


def gap(a, b):
    return float(C.hue_dist(a["H"], b["H"]))


def chromatic(c):
    return c["C"] >= NEUTRAL


def checks(pal, route):
    """The accent formula, then the system checks. Each row: (status, title, detail). status: pass | fail | note | n/a."""
    one = lambda r: [c for c in pal if c["role"] == r]
    field, second, accent = one("field"), one("second"), one("accent")
    rows = []
    if len(field) != 1 or len(second) != 1 or len(accent) != 1:
        raise SystemExit("give exactly one field, one second and one accent")
    field, second, accent = field[0], second[0], accent[0]
    others = [c for c in pal if c is not accent]

    dl = abs(field["L"] - second["L"])
    rows.append(("pass" if dl >= 0.4 else "fail", "Bases: one dark, one light",
                 f"L {field['L']:.2f} and {second['L']:.2f}, {dl:.2f} apart (needs 0.40)"))

    v = accent["vividness"]
    rows.append(("pass" if v >= 0.8 else "fail", "Accent is vivid",
                 f"{v:.0%} of the most chroma its hue can show at L {accent['L']:.2f} (needs 80%)"))

    coloured = [c for c in others if chromatic(c)]
    if not coloured:
        rows.append(("pass", "Accent stands apart on the wheel", "every other colour is neutral, so nothing competes for hue"))
    for c in coloured:
        g = gap(accent, c)
        who = c["label"] or c["role"]
        if g >= 120:
            rows.append(("pass", f"Accent vs {who}", f"{g:.0f}° apart on the wheel (120 to 180 pops)"))
        elif g >= 75:
            rows.append(("note", f"Accent vs {who}", f"{g:.0f}° apart: legal (75 minimum), softer than 120 to 180"))
        elif c["role"] == "support" and g <= 35 and c["C"] <= 0.6 * accent["C"]:
            rows.append(("pass", f"{who} echoes the accent", f"{g:.0f}° from it at {c['C'] / accent['C']:.0%} of its chroma: "
                         "a quieter shade nearby ties the accent in"))
        elif c["role"] == "support":
            rows.append(("note", f"Accent vs {who}", f"{g:.0f}° apart and close in strength: two colours of one family "
                         "compete for the accent's job"))
        else:
            rows.append(("fail", f"Accent vs {who}", f"only {g:.0f}° from a base: the accent reads as a shade of {who}, "
                         "not its own colour"))

    if accent["share"] is not None:
        for c in coloured:
            if c["role"] == "support" and c["share"] is not None and c["share"] >= max(2 * accent["share"], 3):
                who = c["label"] or c["role"]
                rows.append(("fail", "The accent owns the colour",
                             f"{who} covers {c['share']:g}% against the accent's {accent['share']:g}% "
                             f"({c['share'] / max(accent['share'], 0.1):.0f}x): visitors read {who} as the brand colour"))

    lim = 0.55 * accent["C"]
    rows.append(("pass" if field["C"] <= lim else "fail", "Ground stays calm",
                 f"field chroma {field['C']:.3f}, limit {lim:.3f} (55% of the accent's {accent['C']:.3f})"))

    lo, hi = BANDS[route]
    if accent["share"] is None:
        rows.append(("n/a", "Accent takes its share", f"not measured: read it off a render ({route}: {lo} to {hi}%)"))
    else:
        s = accent["share"]
        st = "pass" if lo <= s <= hi else "fail"
        rows.append((st, "Accent takes its share", f"{s:g}% of the screen ({route}: {lo} to {hi}%)"))

    rest = [c["C"] for c in coloured]
    if rest:
        ratio = accent["C"] / max(max(rest), 1e-6)
        kind = "pop" if ratio >= 1.8 else "harmony" if ratio <= 1.5 else "undecided"
        rows.append(("pass" if kind != "undecided" else "fail", "Pop or harmony, not between",
                     f"accent is {ratio:.2f}x the next hue's chroma: {kind} (pop 1.8+, harmony 1.5 or less)"))

    neutrals = [c for c in pal if not chromatic(c)]
    dead = [c for c in neutrals if c["C"] < 0.005]
    if neutrals:
        if dead and len(dead) == len(neutrals):
            rows.append(("note", "Neutrals lean toward the palette",
                         f"all {len(neutrals)} neutrals are untinted grey (C under 0.005); a 0.005 to 0.025 lean toward the "
                         "palette ties them in"))
        else:
            temps = {C.temp(c["H"], 0.05) for c in neutrals if c["C"] >= 0.005}
            rows.append(("pass" if len(temps) <= 1 else "fail", "Neutrals share one temperature",
                         ", ".join(f"{c['hex']} {C.temp(c['H'], 0.05) if c['C'] >= 0.005 else 'untinted'}" for c in neutrals)))

    warm = sum((c["share"] or 1) for c in coloured + [accent] if C.temp(c["H"], c["C"]) == "warm")
    cool = sum((c["share"] or 1) for c in coloured + [accent] if C.temp(c["H"], c["C"]) == "cool")
    if warm and cool:
        lead = "warm" if warm > cool * 1.5 else "cool" if cool > warm * 1.5 else None
        rows.append(("pass" if lead else "note", "One temperature leads",
                     f"warm {warm:g} vs cool {cool:g} by {'share' if any(c['share'] for c in pal) else 'count'}: "
                     + (f"{lead} leads" if lead else "neither leads")))

    families = []
    for c in sorted(coloured + [accent], key=lambda c: -c["C"]):
        if all(gap(c, f) >= 30 for f in families):
            families.append(c)
    cap = {"landing": 4, "graphic": 3, "hero": 3, "app": 1}[route]
    rows.append(("pass" if len(families) <= cap else "fail", "Hue families",
                 f"{len(families)} ({', '.join(f['label'] or f['role'] for f in families)}); {route} allows {cap}"))

    txt = [c for c in pal if c["role"] == "text"] or [second]
    t = txt[0]
    lc = abs(C.apca(C.parse_colour(t["hex"]), C.parse_colour(field["hex"])))
    rows.append(("pass" if lc >= 75 else "note" if lc >= 60 else "fail", "Reading text on the ground",
                 f"APCA Lc {lc:.0f}, WCAG {C.wcag(C.parse_colour(t['hex']), C.parse_colour(field['hex']))}:1 (body wants Lc 75)"))
    a_rgb = C.parse_colour(accent["hex"])
    best = max(((C.wcag(np.array(x, float), a_rgb) >= 4.5, abs(C.apca(np.array(x, float), a_rgb)),
                 C.wcag(np.array(x, float), a_rgb), n)
                for x, n in (((255, 255, 255), "white"), ((0, 0, 0), "black"))))
    _, lc, ratio, who = best
    # Studio rule (premium-site-standard colour.md, 16 Nov 2026): WCAG AA is the gate, APCA is advisory.
    st = "pass" if lc >= 60 and ratio >= 4.5 else "note" if ratio >= 4.5 else "fail"
    rows.append((st, "A label can sit on the accent",
                 f"{who} label WCAG {ratio}:1 (gate 4.5), APCA Lc {lc:.0f} (advisory 60"
                 + (": a larger or bolder label closes it)" if st == "note" else ")")))
    return rows


# ---------- drawing ----------

def font(size, bold=False):
    paths = ["/System/Library/Fonts/Supplemental/Arial Bold.ttf"] if bold else []
    paths += ["/System/Library/Fonts/Supplemental/Arial.ttf", "/System/Library/Fonts/Helvetica.ttc",
              "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"]
    from PIL import ImageFont
    for p in paths:
        try:
            return ImageFont.truetype(p, size)
        except Exception:
            pass
    return ImageFont.load_default()


def polar(cx, cy, r, h):
    a = np.radians(h)
    return cx + r * np.cos(a), cy - r * np.sin(a)


def draw_wheel(d, cx, cy, R, pal):
    accent = next(c for c in pal if c["role"] == "accent")
    coloured = [c for c in pal if chromatic(c) and c is not accent]
    # where an accent would pop: 120-180 degrees from the strongest coloured base (or the accent's own opposite)
    ref = max(coloured, key=lambda c: (c["share"] or 1) * c["C"], default=None)
    if ref is not None:
        for side in (1, -1):
            pts = [(cx, cy)] + [polar(cx, cy, R, ref["H"] + side * t) for t in np.arange(120, 180.5, 2)]
            d.polygon(pts, fill="#E4EFE6")
        for side in (1, -1):
            x, y = polar(cx, cy, R, ref["H"] + side * 75)
            d.line([(cx, cy), (x, y)], fill="#B9C9BC", width=1)
    for h in range(0, 360, 2):
        rgb = C.lch_rgb(0.72, float(C.ceiling(0.72, h)) * 0.9, h)
        p = [polar(cx, cy, R + 4, h), polar(cx, cy, R + 24, h), polar(cx, cy, R + 24, h + 2.2), polar(cx, cy, R + 4, h + 2.2)]
        d.polygon(p, fill=C.rgb_hex(rgb))
    for cc, lab in ((0.1, "C 0.1"), (0.2, "C 0.2")):
        r = R * cc / 0.26
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline="#D2D2CE")
        d.text((cx + r + 4, cy - 14), lab, fill="#A0A09A", font=font(12))
    d.ellipse([cx - R, cy - R, cx + R, cy + R], outline="#C8C8C4")
    pos = {}
    neutrals = [c for c in pal if not chromatic(c)]
    for i, c in enumerate(neutrals):  # neutrals sit at the centre, fanned so each stays visible
        a = 90 + i * (360 / max(len(neutrals), 1))
        pos[id(c)] = polar(cx, cy, 0 if len(neutrals) == 1 else 22, a)
    for c in pal:
        if chromatic(c):
            pos[id(c)] = polar(cx, cy, R * min(c["C"] / 0.26, 1), c["H"])
    for c in coloured:  # the gap arcs
        x0, y0 = pos[id(accent)]
        x1, y1 = pos[id(c)]
        d.line([(x0, y0), (x1, y1)], fill="#9C9C96", width=1)
        g = gap(accent, c)
        mx, my = (x0 + x1) / 2, (y0 + y1) / 2
        txt = f"{g:.0f}°"
        echo = c["role"] == "support" and g <= 35 and c["C"] <= 0.6 * accent["C"]
        col = GOOD if g >= 120 or echo else NOTE if g >= 75 or c["role"] == "support" else BAD
        tw = d.textlength(txt, font=font(16, True))
        d.rectangle([mx - tw / 2 - 5, my - 11, mx + tw / 2 + 5, my + 11], fill=GROUND)
        d.text((mx - tw / 2, my - 10), txt, fill=col, font=font(16, True))
    for c in sorted(pal, key=lambda c: -(c["share"] or 3)):
        x, y = pos[id(c)]
        s = 9 + 26 * np.sqrt(max(c["share"] or 3, 0.5) / 100)
        if not chromatic(c):
            s = min(s, 14)
        d.ellipse([x - s, y - s, x + s, y + s], fill=c["hex"], outline=INK if c["L"] > 0.9 else "#FFFFFF", width=2)
        if c is accent:
            d.ellipse([x - s - 5, y - s - 5, x + s + 5, y + s + 5], outline=INK, width=2)
        if chromatic(c):
            d.text((x + s + 6, y - 8), c["label"] or c["role"], fill=INK, font=font(14, True))
    d.text((cx - R, cy + R + 36), "Hue runs around the ring, chroma grows outward. Green band: 120 to 180° from the main",
           fill=SOFT, font=font(13))
    d.text((cx - R, cy + R + 54), "coloured base, where an accent pops. Thin rays: the 75° minimum. Neutrals sit in the centre.",
           fill=SOFT, font=font(13))


def board(pal, rows, name, intent, route, out_png):
    W, H = 1600, 1700
    im = Image.new("RGB", (W, H), GROUND)
    d = ImageDraw.Draw(im)
    d.text((56, 40), name, fill=INK, font=font(34, True))
    if intent:
        d.text((56, 86), intent, fill=SOFT, font=font(16))
    draw_wheel(d, 380, 470, 280, pal)

    # swatch cards
    x0, y0, cw, ch = 760, 40, 196, 132
    order = sorted(pal, key=lambda c: ROLES.index(c["role"]))
    for i, c in enumerate(order):
        x, y = x0 + (i % 4) * (cw + 10), y0 + (i // 4) * (ch + 10)
        d.rectangle([x, y, x + cw, y + 74], fill=c["hex"], outline="#D2D2CE")
        on = "#FFFFFF" if c["L"] < 0.62 else INK
        d.text((x + 10, y + 8), (c["label"] or c["name"]).title(), fill=on, font=font(15, True))
        d.text((x + 10, y + 30), c["role"] + (f"  ·  {c['share']:g}%" if c["share"] is not None else ""), fill=on, font=font(13))
        d.text((x + 6, y + 80), c["hex"], fill=INK, font=font(14, True))
        d.text((x + 6, y + 98), f"L {c['L']:.2f}  C {c['C']:.3f}  H {c['H']:.0f}", fill=SOFT, font=font(12))
        d.text((x + 6, y + 114), f"vivid {c['vividness']:.0%}  ·  {c['temp']}", fill=SOFT, font=font(12))
    rows_used = (len(order) + 3) // 4
    y = y0 + rows_used * (ch + 10) + 14

    # area bar
    measured = [c for c in order if c["share"] is not None]
    d.text((x0, y), "Share of the screen (measured)" if measured else "Share of the screen: not measured", fill=INK,
           font=font(15, True))
    y += 24
    if measured:
        tot, x = sum(c["share"] for c in measured), x0
        for c in sorted(measured, key=lambda c: -c["share"]):
            w = 812 * c["share"] / tot
            d.rectangle([x, y, x + w, y + 28], fill=c["hex"], outline="#D2D2CE")
            if w > 46:
                d.text((x + 6, y + 6), f"{c['share']:g}%", fill="#FFFFFF" if c["L"] < 0.62 else INK, font=font(13, True))
            x += w
    y += 44

    # lightness ruler
    d.text((x0, y), "Lightness, black to white", fill=INK, font=font(15, True))
    y += 26
    for i in range(812):
        g = int(round(float(C.lch_rgb(i / 811, 0, 0)[0])))
        d.line([(x0 + i, y), (x0 + i, y + 14)], fill=(g, g, g))
    for c in order:
        x = x0 + 811 * c["L"]
        d.polygon([(x, y + 16), (x - 7, y + 30), (x + 7, y + 30)], fill=c["hex"], outline=INK)
    y += 48

    # checks
    d.text((x0, y), "The formula", fill=INK, font=font(15, True))
    y += 28
    badge = {"pass": ("PASS", GOOD), "fail": ("FIX", BAD), "note": ("NOTE", NOTE), "n/a": ("N/A", SOFT)}
    for st, title, detail in rows:
        word, col = badge[st]
        d.rounded_rectangle([x0, y, x0 + 52, y + 22], 4, fill=col)
        d.text((x0 + 26 - d.textlength(word, font=font(12, True)) / 2, y + 4), word, fill="#FFFFFF", font=font(12, True))
        d.text((x0 + 64, y + 2), title, fill=INK, font=font(14, True))
        lines, line = [], ""
        for wd in detail.split():
            if len(line) + len(wd) > 96:
                lines.append(line)
                line = wd
            else:
                line = f"{line} {wd}".strip()
        lines.append(line)
        for j, ln in enumerate(lines[:2]):
            d.text((x0 + 64, y + 20 + j * 16), ln, fill=SOFT, font=font(12))
        y += 26 + 16 * min(len(lines), 2) + 4
    bottom = max(y + 20, 980)
    d.text((56, bottom), f"route: {route}  ·  OKLCH  ·  colour-wheel (method after Charles Liu, MIT)", fill="#A0A09A",
           font=font(12))
    im.crop((0, 0, W, bottom + 34)).save(out_png)


def main():
    ap = argparse.ArgumentParser(description="Colour-wheel breakdown of a palette, with the accent formula checked.")
    ap.add_argument("colours", nargs="+")
    ap.add_argument("--name", default="palette")
    ap.add_argument("--intent", default="")
    ap.add_argument("--route", choices=sorted(BANDS), default="landing")
    ap.add_argument("--out", default=".")
    a = ap.parse_args()
    pal = [parse(t) for t in a.colours]
    rows = checks(pal, a.route)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    slug = re.sub(r"[^a-z0-9]+", "-", a.name.lower()).strip("-") or "palette"
    png, js = out / f"{slug}.wheel.png", out / f"{slug}.wheel.json"
    board(pal, rows, a.name, a.intent, a.route, png)
    js.write_text(json.dumps({"name": a.name, "route": a.route, "colours": pal,
                              "checks": [dict(status=s, check=t, detail=dt) for s, t, dt in rows]}, indent=1))
    for c in sorted(pal, key=lambda c: ROLES.index(c["role"])):
        share = f"{c['share']:g}%" if c["share"] is not None else "-"
        print(f"{c['role']:8} {(c['label'] or c['name'])[:18]:18} {c['hex']}  {c['oklch']:28} vivid {c['vividness']:.0%}  {share}")
    print()
    for s, t, dt in rows:
        print(f"[{s.upper():4}] {t}: {dt}")
    print(f"\nboard: {png}\njson:  {js}")


if __name__ == "__main__":
    main()
