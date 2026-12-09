#!/usr/bin/env python3
"""Read a stylesheet's colour tokens for the light and dark theme, resolved to hex and OKLCH.

  python3 tokens.py <file.css> [--light ':root'] [--dark ':root[data-theme="dark"]'] [--only name,name]

Collects every `--name: value` declared in rule blocks whose selector matches --light (exactly), then layers the
--dark blocks on top for the dark theme. Resolves var(--x), #hex, rgb()/rgba() and color-mix(in srgb, A p%, B)
(B may be transparent, which is skipped as alpha). Values it cannot resolve to a colour (lengths, easings) are
dropped. Ours; the colour maths is color.py's.
"""
import argparse
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import color as C  # noqa: E402

DECL = re.compile(r"--([\w-]+)\s*:\s*([^;}]+)")


def blocks(css, selector):
    """Bodies of every rule whose selector list contains `selector` exactly (top level or inside @media)."""
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    out = []
    for m in re.finditer(r"([^{}]+)\{([^{}]*)\}", css):
        prelude = m.group(1).split(";")[-1]   # drop a statement before the rule, such as @import url(...);
        sels = [s.strip() for s in prelude.split(",")]
        if selector in sels:
            out.append(m.group(2))
    return out


def collect(css, selector):
    vals = {}
    for body in blocks(css, selector):
        for name, val in DECL.findall(body):
            vals[name] = val.strip()
    return vals


def split_args(s):
    depth, cur, parts = 0, "", []
    for ch in s:
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
        if ch == "," and depth == 0:
            parts.append(cur.strip())
            cur = ""
        else:
            cur += ch
    parts.append(cur.strip())
    return parts


def resolve(val, vals, seen=()):
    v = val.strip()
    m = re.fullmatch(r"var\(\s*--([\w-]+)\s*(?:,\s*(.+))?\)", v)
    if m:
        name = m.group(1)
        if name in seen:
            return None
        if name in vals:
            return resolve(vals[name], vals, seen + (name,))
        return resolve(m.group(2), vals, seen) if m.group(2) else None
    if re.fullmatch(r"#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6}", v):
        return C.parse_colour(v)
    m = re.fullmatch(r"rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+).*\)", v)
    if m:
        return np.array([float(m.group(i)) for i in (1, 2, 3)])
    if v.lower() == "white":
        return np.array([255.0, 255, 255])
    if v.lower() == "black":
        return np.array([0.0, 0, 0])
    m = re.fullmatch(r"color-mix\(\s*in\s+srgb\s*,(.+)\)", v, re.S)
    if m:
        a, b = split_args(m.group(1))[:2]

        def part(p):
            mm = re.fullmatch(r"(.+?)\s+([\d.]+)%", p.strip())
            return (mm.group(1), float(mm.group(2)) / 100) if mm else (p.strip(), None)
        (ca, pa), (cb, pb) = part(a), part(b)
        if pa is None and pb is None:
            pa = pb = 0.5
        elif pa is None:
            pa = 1 - pb
        elif pb is None:
            pb = 1 - pa
        if cb.lower() == "transparent":
            return resolve(ca, vals, seen)
        if ca.lower() == "transparent":
            return resolve(cb, vals, seen)
        ra, rb = resolve(ca, vals, seen), resolve(cb, vals, seen)
        if ra is None or rb is None:
            return None
        return np.round((ra * pa + rb * pb) / (pa + pb))
    return None


def table(vals, only=None):
    rows = []
    for name in vals:
        if only and name not in only:
            continue
        rgb = resolve(f"var(--{name})", vals)
        if rgb is None:
            continue
        d = C.describe(rgb)
        rows.append((name, d))
    return rows


def main():
    ap = argparse.ArgumentParser(description="Colour tokens of a stylesheet, light and dark, resolved.")
    ap.add_argument("css", nargs="+")
    ap.add_argument("--light", default=":root")
    ap.add_argument("--dark", default=':root[data-theme="dark"]')
    ap.add_argument("--only", default="")
    a = ap.parse_args()
    css = "\n".join(Path(p).read_text() for p in a.css)
    only = set(x.strip().lstrip("-") for x in a.only.split(",") if x.strip()) or None
    light = collect(css, a.light)
    dark = {**light, **collect(css, a.dark)}
    for title, vals in (("light", light), ("dark", dark)):
        print(f"== {title}")
        for name, d in table(vals, only):
            print(f"  --{name:22} {d['hex']}  {d['oklch']:28} vivid {d['vividness']:.0%}  {d['name']}")


if __name__ == "__main__":
    main()
