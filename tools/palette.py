"""
Palette generator for the Quick Home Search dark theme.

Builds a palette in OKLCH (perceptually uniform, so equal steps look equal) from the
graphite base #242424, and reports WCAG contrast against the surfaces the colours will
actually sit on. Nothing here is hand-picked: hues are fixed by the semantic slot, and
every tone is derived at a chosen lightness and chroma, then checked.

Run:  python3 tools/palette.py
"""

import math

# ---------------------------------------------------------------- colour maths

def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def linear_to_srgb(c: float) -> float:
    return c * 12.92 if c <= 0.0031308 else 1.055 * (c ** (1 / 2.4)) - 0.055


def hex_to_rgb(h: str) -> tuple[float, float, float]:
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) / 255 for i in (0, 2, 4))  # type: ignore


def rgb_to_hex(rgb) -> str:
    return "#" + "".join(f"{max(0, min(255, round(c * 255))):02x}" for c in rgb)


def oklab_from_linear(r, g, b):
    l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
    m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
    s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b
    l_, m_, s_ = l ** (1 / 3), m ** (1 / 3), s ** (1 / 3)
    return (
        0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
        1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
        0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_,
    )


def linear_from_oklab(L, a, b):
    l_ = L + 0.3963377774 * a + 0.2158037573 * b
    m_ = L - 0.1055613458 * a - 0.0638541728 * b
    s_ = L - 0.0894841775 * a - 1.2914855480 * b
    l, m, s = l_**3, m_**3, s_**3
    return (
        +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
    )


def hex_to_oklch(h: str):
    rgb = hex_to_rgb(h)
    L, a, b = oklab_from_linear(*(srgb_to_linear(c) for c in rgb))
    return (L, math.hypot(a, b), math.degrees(math.atan2(b, a)) % 360)


def oklch_to_hex(L: float, C: float, H: float) -> str:
    """In-gamut hex for an OKLCH triple: reduce chroma until it fits sRGB."""
    rad = math.radians(H)
    for _ in range(60):
        a, b = C * math.cos(rad), C * math.sin(rad)
        lin = linear_from_oklab(L, a, b)
        if all(-0.001 <= v <= 1.001 for v in lin):
            return rgb_to_hex([linear_to_srgb(max(0.0, min(1.0, v))) for v in lin])
        C *= 0.97
    return rgb_to_hex([linear_to_srgb(max(0.0, min(1.0, v))) for v in lin])


# ---------------------------------------------------------------- contrast

def _rel_lum(rgb) -> float:
    r, g, b = (srgb_to_linear(c) for c in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(fg: str, bg: str) -> float:
    l1, l2 = _rel_lum(hex_to_rgb(fg)), _rel_lum(hex_to_rgb(bg))
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


# ---------------------------------------------------------------- the palette

BASE = "#242424"          # graphite, the surface everything sits on
BRAND = "#5fe3bf"         # the site's mint — kept, and used to anchor the hues
SURFACE = "#1e1e1e"       # the darkest floating panel
CARD = "#2a2a2a"          # approximate rendered card surface over the base

base_l, base_c, base_h = hex_to_oklch(BASE)
brand_l, brand_c, brand_h = hex_to_oklch(BRAND)

print(f"base   #242424  OKLCH L={base_l:.3f} C={base_c:.3f} H={base_h:.1f}")
print(f"brand  {BRAND}  OKLCH L={brand_l:.3f} C={brand_c:.3f} H={brand_h:.1f}\n")

# Neutrals: a graphite ramp at the base's own hue. Chroma is held barely above zero,
# so the ramp reads as graphite rather than as a tinted grey.
NEUTRAL_STEPS = [
    ("sunken", 0.190), ("surface", 0.225), ("raised", 0.262),
    ("line", 0.330), ("line-strong", 0.430), ("muted", 0.620),
    ("soft", 0.760), ("ink", 0.930),
]
neutrals = {}
print("NEUTRALS  (hue held at the base's, chroma near zero so it reads as graphite)")
for name, L in NEUTRAL_STEPS:
    hexv = oklch_to_hex(L, 0.003, base_h)
    neutrals[name] = hexv
    print(f"  --{name:12s} {hexv}   contrast on base {contrast(hexv, BASE):5.2f}")

# Semantics. Each slot keeps the SAME lightness and chroma, so no colour shouts
# louder than another — only the hue carries meaning. Hues are fixed by convention
# (mint = positive, amber = attention/money back, azure = fixed cost & information,
# red = charged on top, violet = where you are) and then checked for separation.
SLOTS = [
    ("good",    165, "in your favour: included, free cancellation, discount"),
    ("deposit",  85, "money that comes back — and attention banners"),
    ("fee",     250, "a fixed cost already inside the total; information"),
    ("extra",    27, "charged on top: not included, not refundable"),
    ("focus",   305, "where you are: the active card, the selected pin, keyboard focus"),
]

hues = sorted(h for _, h, _ in SLOTS)
gaps = [(hues[(i + 1) % len(hues)] - hues[i]) % 360 for i in range(len(hues))]
print("hue separation between neighbouring slots:", [f"{g:.0f}°" for g in gaps])
print("smallest gap: %.0f°  %s\n" % (min(gaps), "ok (>= 40°)" if min(gaps) >= 40 else "TOO CLOSE"))

L_TEXT, C_TEXT = 0.845, 0.130     # for words and icons on graphite
L_FILL, C_FILL = 0.700, 0.150     # for solid fills that must carry their own weight

print("SEMANTIC TEXT TONES  (L=%.3f C=%.3f — equal weight by construction)" % (L_TEXT, C_TEXT))
for name, hue, note in SLOTS:
    hexv = oklch_to_hex(L_TEXT, C_TEXT, hue % 360)
    ratio = contrast(hexv, BASE)
    print(f"  --{name:9s} {hexv}  H={hue % 360:5.1f}  on base {ratio:5.2f}:1  {'ok' if ratio >= 4.5 else 'LOW'}   {note}")

print("\nSEMANTIC SOFT BACKGROUNDS  (the tint behind a text tone)")
for name, hue, _ in SLOTS:
    soft = oklch_to_hex(0.300, 0.055, hue % 360)
    text = oklch_to_hex(L_TEXT, C_TEXT, hue % 360)
    print(f"  --{name:9s}-soft {soft}  text-on-soft {contrast(text, soft):5.2f}:1")

print("\nSOLID FILLS  (buttons, badges — dark ink sits on these)")
for name, hue, _ in SLOTS:
    fill = oklch_to_hex(L_FILL, C_FILL, hue % 360)
    ink = oklch_to_hex(0.185, 0.030, hue % 360)
    print(f"  --{name:9s}-fill {fill}  ink-on-fill {contrast(ink, fill):5.2f}:1")
