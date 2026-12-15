#!/usr/bin/env python3
"""Regenerate the site's generated images.

    python3 scripts/build_assets.py            # everything
    python3 scripts/build_assets.py covers     # only paper covers (after adding a PDF)
    python3 scripts/build_assets.py icons      # favicon.ico / svg / pngs from the emblem
    python3 scripts/build_assets.py headshot   # resized portrait + social card

Needs: Python 3.9+, Pillow, cairosvg (pip install pillow cairosvg) and
poppler's `pdftoppm` for covers (brew install poppler / apt install poppler-utils).
"""
import shutil, subprocess, sys, tempfile
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
PUB, SRC = ROOT / "public", ROOT / "source"

# ---------- Emblem: clean vector redraw of source/emblem-sketch.jpg ----------
cx,cy,sx,sy=880,1010,0.272,0.236
def P(x,y): return f"{256+(x-cx)*sx:.1f},{256+(y-cy)*sy:.1f}"
S = f"M{P(455,520)} C{P(470,600)} {P(560,610)} {P(560,540)} C{P(560,470)} {P(470,440)} {P(440,400)} C{P(400,340)} {P(470,280)} {P(560,285)} C{P(660,290)} {P(740,380)} {P(850,560)} L{P(1330,1335)}"
N = f"M{P(360,1405)} L{P(850,560)} C{P(930,420)} {P(990,250)} {P(1050,245)} C{P(1095,245)} {P(1080,420)} {P(1090,540)} C{P(1100,590)} {P(1160,560)} {P(1295,440)}"
blade = f"M{P(850,120)} C{P(930,330)} {P(950,700)} {P(940,1120)} L{P(780,1120)} C{P(770,700)} {P(780,330)} {P(850,120)} Z"
guard = f"M{P(665,1070)} C{P(740,1200)} {P(980,1200)} {P(1040,1020)}"
grip  = f"M{P(860,1150)} L{P(870,1480)}"

def emblem_svg(color, bg=None, stroke=26, ring=24):
    b = f'<rect width="512" height="512" rx="112" fill="{bg}"/>' if bg else ''
    px, py = P(880, 1600).split(',')
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{b}
<g fill="none" stroke="{color}" stroke-linecap="round" stroke-linejoin="round">
<ellipse cx="256" cy="258" rx="{223 if bg else 236}" ry="{236 if bg else 244}" stroke-width="{ring}"/>
<path d="{S}" stroke-width="{stroke*0.8:.0f}"/>
<path d="{N}" stroke-width="{stroke*0.8:.0f}"/>
<path d="{guard}" stroke-width="{stroke*0.8:.0f}"/>
<path d="{grip}" stroke-width="{stroke*1.45:.0f}"/>
<circle cx="{px}" cy="{py}" r="{95*sx:.1f}" stroke-width="{stroke*0.6:.0f}"/>
</g><path d="{blade}" fill="{color}"/></svg>'''

def icons():
    import cairosvg
    img = PUB / "assets/img"; img.mkdir(parents=True, exist_ok=True)
    (img / "emblem.svg").write_text(emblem_svg("#f3ece2"))
    (img / "emblem-dark.svg").write_text(emblem_svg("#141012"))
    icon = emblem_svg("#f3ece2", bg="#5a0f17", stroke=30, ring=28)
    (PUB / "favicon.svg").write_text(icon)
    with tempfile.TemporaryDirectory() as t:
        p = Path(t) / "icon.png"
        cairosvg.svg2png(bytestring=icon.encode(), write_to=str(p), output_width=512, output_height=512)
        Image.open(p).convert("RGBA").save(PUB / "favicon.ico",
            sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    for size, out, svg in [(180, PUB / "apple-touch-icon.png", icon.replace('rx="112"', 'rx="0"')),
                           (192, img / "icon-192.png", icon), (512, img / "icon-512.png", icon)]:
        cairosvg.svg2png(bytestring=svg.encode(), write_to=str(out), output_width=size, output_height=size)
    if (SRC / "emblem-traced.svg").exists():
        shutil.copy(SRC / "emblem-traced.svg", img / "emblem-rough.svg")
    print("icons ✓")

def covers():
    out = PUB / "covers"; out.mkdir(exist_ok=True)
    for pdf in sorted((PUB / "papers").glob("*.pdf")):
        target = out / f"{pdf.stem}.webp"
        with tempfile.TemporaryDirectory() as t:
            base = Path(t) / "c"
            subprocess.run(["pdftoppm", "-f", "1", "-l", "1", "-r", "110", "-jpeg", "-singlefile", str(pdf), str(base)], check=True)
            im = Image.open(f"{base}.jpg").convert("RGB")
            im.thumbnail((720, 1100))
            im.save(target, "WEBP", quality=82)
        print("cover ✓", target.name)

def headshot():
    img = PUB / "assets/img"
    h = ImageOps.exif_transpose(Image.open(SRC / "headshot.jpg")).convert("RGB")
    side = min(h.size); h = h.crop(((h.width - side) // 2, (h.height - side) // 2, (h.width + side) // 2, (h.height + side) // 2))
    for z in (1200, 640):
        h.resize((z, z), Image.LANCZOS).save(img / f"headshot-{z}.webp", "WEBP", quality=80)
    h.resize((640, 640), Image.LANCZOS).save(img / "headshot-640.jpg", quality=84)
    og = Image.new("RGB", (1200, 630), (26, 8, 10)); og.paste(h.resize((630, 630), Image.LANCZOS), (570, 0))
    try:
        import cairosvg, io
        em = Image.open(io.BytesIO(cairosvg.svg2png(bytestring=emblem_svg("#f3ece2").encode(), output_width=300, output_height=300)))
        og.paste(em, (130, 165), em)
    except ImportError:
        pass
    og.save(img / "og-card.jpg", quality=85)
    print("headshot ✓")

if __name__ == "__main__":
    jobs = {"icons": icons, "covers": covers, "headshot": headshot}
    for name in (sys.argv[1:] or jobs):
        jobs[name]()
