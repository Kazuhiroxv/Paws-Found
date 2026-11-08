"""
Builds the installable-app icons (V2 Phase 4A) from the logo mark.

    python scripts/build_pwa_icons.py

Writes public/icons/: icon-192.png and icon-512.png (the mark on a
transparent ground, for "any" purpose), maskable-512.png (the mark inside the
central 60% on the page's warm off-white, so a launcher's circle or squircle
crop never cuts it), and apple-touch-icon.png (180 px, on the same ground;
iOS does not use transparency).
"""
import os

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MARK = os.path.join(ROOT, 'src', 'assets', 'pawsfound-logo-mark.png')
OUT = os.path.join(ROOT, 'public', 'icons')
GROUND = (0xFB, 0xF9, 0xF6, 255)   # --color-surface


def placed(size, fraction, ground):
    canvas = Image.new('RGBA', (size, size), ground)
    mark = Image.open(MARK).convert('RGBA')
    box = mark.getbbox()
    mark = mark.crop(box)
    scale = size * fraction / max(mark.size)
    mark = mark.resize((round(mark.width * scale), round(mark.height * scale)), Image.LANCZOS)
    canvas.alpha_composite(mark, ((size - mark.width) // 2, (size - mark.height) // 2))
    return canvas


os.makedirs(OUT, exist_ok=True)
placed(192, 0.9, (0, 0, 0, 0)).save(os.path.join(OUT, 'icon-192.png'), optimize=True)
placed(512, 0.9, (0, 0, 0, 0)).save(os.path.join(OUT, 'icon-512.png'), optimize=True)
placed(512, 0.6, GROUND).save(os.path.join(OUT, 'maskable-512.png'), optimize=True)
placed(180, 0.75, GROUND).convert('RGB').save(os.path.join(OUT, 'apple-touch-icon.png'), optimize=True)
print('written', sorted(os.listdir(OUT)))
