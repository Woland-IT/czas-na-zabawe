"""Generuje ikony PWA (PNG) dla „Czas na zabawę”. Uruchom: python3 scripts/make_icons.py"""
import math
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "icons"
OUT.mkdir(exist_ok=True)
S = 2048  # rysujemy w dużej rozdzielczości i zmniejszamy (antyaliasing)


def gradient(size):
    top, bottom = (124, 58, 237), (236, 72, 153)  # fiolet -> róż
    img = Image.new("RGB", (size, size))
    px = img.load()
    for y in range(size):
        for x in range(size):
            t = (x * 0.35 + y * 0.65) / size
            px[x, y] = tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
    return img


def star(cx, cy, r_out, r_in, n=5, rot=-90):
    pts = []
    for i in range(n * 2):
        r = r_out if i % 2 == 0 else r_in
        a = math.radians(rot + i * 180 / n)
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def glyph(draw, cx, cy, w):
    """Kartka kalendarza z gwiazdką; w = szerokość kartki."""
    h = w * 0.9
    x0, y0, x1, y1 = cx - w / 2, cy - h / 2 + w * 0.04, cx + w / 2, cy + h / 2 + w * 0.04
    rad = w * 0.14
    draw.rounded_rectangle((x0, y0, x1, y1), radius=rad, fill=(255, 255, 255))
    band = y0 + h * 0.26
    draw.rounded_rectangle((x0, y0, x1, band + rad), radius=rad, fill=(249, 115, 22))
    draw.rectangle((x0, band, x1, band + rad), fill=(255, 255, 255))
    for fx in (0.3, 0.7):  # kółka spirali
        rx = x0 + w * fx
        draw.rounded_rectangle((rx - w * 0.045, y0 - w * 0.09, rx + w * 0.045, y0 + w * 0.09), radius=w * 0.045, fill=(255, 237, 213))
    scy = band + (y1 - band) * 0.5
    draw.polygon(star(cx, scy, w * 0.27, w * 0.115), fill=(109, 40, 217))
    for (dx, dy, r) in ((0.3, -0.2, 0.045), (-0.32, 0.18, 0.035)):
        sx, sy = cx + w * dx, scy + w * dy
        draw.polygon(star(sx, sy, w * r * 1.6, w * r * 0.5, n=4, rot=0), fill=(236, 72, 153))


def make(kind):
    img = gradient(S).convert("RGBA")
    if kind == "any":
        mask = Image.new("L", (S, S), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, S - 1, S - 1), radius=S * 0.22, fill=255)
        img.putalpha(mask)
        glyph(ImageDraw.Draw(img), S / 2, S / 2, S * 0.58)
    else:  # maskable: pełne tło, znak w bezpiecznej strefie (~60%)
        glyph(ImageDraw.Draw(img), S / 2, S / 2, S * 0.46)
    return img


any_img, mask_img = make("any"), make("maskable")
for size in (192, 512):
    any_img.resize((size, size), Image.LANCZOS).save(OUT / f"icon-{size}.png", optimize=True)
    mask_img.resize((size, size), Image.LANCZOS).save(OUT / f"maskable-{size}.png", optimize=True)
mask_img.convert("RGB").resize((180, 180), Image.LANCZOS).save(OUT / "apple-touch-icon.png", optimize=True)
any_img.resize((32, 32), Image.LANCZOS).save(OUT / "favicon-32.png", optimize=True)
print("OK", sorted(p.name for p in OUT.iterdir()))
