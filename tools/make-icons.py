"""Regenerates src/icons/ from src/monogram.svg. Run by hand when the monogram changes:
    python tools/make-icons.py
Needs playwright (chromium) and Pillow. The build only copies the results, so it stays dependency-free.

Google shows a site icon in search results only if it is square, so the monogram sits on an olive tile.
"""
import io, re, pathlib
from PIL import Image
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parent.parent
out = root / "src" / "icons"
mono = (root / "src" / "monogram.svg").read_text(encoding="utf-8").replace("currentColor", "#f7f6f1")
mono = re.sub(r"<\?xml[^>]*\?>", "", mono).strip()
vb = [float(v) for v in re.search(r'viewBox="([^"]+)"', mono).group(1).split()]
h = 512 * 0.56                      # monogram height inside the tile, clear of Google's circular crop
w = h * vb[2] / vb[3]
inner = re.sub(r"<svg ", f'<svg x="{(512 - w) / 2:.2f}" y="{(512 - h) / 2:.2f}" width="{w:.2f}" height="{h:.2f}" ', mono, count=1)
svg = f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 512 512"><rect width="512" height="512" fill="#92916b"/>{inner}</svg>\n'
(out / "favicon.svg").write_text(svg, encoding="utf-8", newline="\n")

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 512, "height": 512})
    pg.set_content(f'<body style="margin:0">{svg}</body>')
    png = pg.screenshot(clip={"x": 0, "y": 0, "width": 512, "height": 512})
    b.close()
img = Image.open(io.BytesIO(png)).convert("RGB")
for name, size in (("favicon-48.png", 48), ("favicon-96.png", 96), ("favicon-192.png", 192), ("apple-touch-icon.png", 180)):
    img.resize((size, size), Image.LANCZOS).save(out / name, optimize=True)
img.save(out / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
print(sorted(f.name for f in out.iterdir()))
