"""Makes fonts.ttc from the web fonts of the interface, so that an exported picture has the letters of the canvas.

resvg reads neither woff2 nor variable weights, and loses letters when a text needs two fonts ("API" beside Arabic).
So there is one font for each weight of docs/design/tokens.json, with Inter and Noto Sans Arabic together.
Run it from the root of the repository, after `pnpm install`, when a font or a weight changes:

    pip install fonttools==4.69.1 brotli && python crates/horizon-core/fonts/build.py
"""

import json
from pathlib import Path
from tempfile import TemporaryDirectory

from fontTools.merge import Merger
from fontTools.ttLib import TTCollection, TTFont
from fontTools.ttLib.scaleUpem import scale_upem
from fontTools.varLib.instancer import instantiateVariableFont

INTER = Path("node_modules/@fontsource-variable/inter/files")
# the first file that has a letter gives it, as in the page
PARTS = ["latin", "latin-ext", "cyrillic", "cyrillic-ext", "greek", "greek-ext", "vietnamese", "extra"]
FILES = [INTER / f"inter-{part}-wght-normal.woff2" for part in PARTS]
FILES.append(Path("src/assets/fonts/noto-sans-arabic-arabic-wght-normal.woff2"))
WHITE_SQUARE = 0x25A1

texts = json.loads(Path("docs/design/tokens.json").read_text())["text"].values()
weights = sorted({style["weight"] for style in texts if isinstance(style, dict)})


def cut(file, weight, folder):
    font = instantiateVariableFont(TTFont(file), {"wght": weight})
    font.flavor = None
    scale_upem(font, 2048)
    # instructions for screens of another time: they cannot be merged, and resvg does not read them
    for table in ("fpgm", "prep", "cvt ", "gasp", "STAT", "DSIG", "meta"):
        if table in font:
            del font[table]
    for glyph in font["glyf"].glyphs.values():
        glyph.removeHinting()
    path = Path(folder) / f"{file.stem}.ttf"
    font.save(path)
    return str(path)


collection = TTCollection()
for weight in weights:
    with TemporaryDirectory() as folder:
        font = Merger().merge([cut(file, weight, folder) for file in FILES])
    font["OS/2"].usWeightClass = weight
    # a character that is not there is an empty box, and not a hole
    square = font.getBestCmap()[WHITE_SQUARE]
    font["glyf"][".notdef"] = font["glyf"][square]
    font["hmtx"][".notdef"] = font["hmtx"][square]
    font["name"].names = []
    for name, text in ((0, "Copyright The Inter Project Authors, The Noto Project Authors. OFL 1.1"), (1, "Inter"), (2, "Regular"), (4, f"Inter {weight}"), (6, f"Inter-{weight}")):
        font["name"].setName(text, name, 3, 1, 0x409)
    collection.fonts.append(font)
target = Path(__file__).with_name("fonts.ttc")
collection.save(target, shareTables=True)
print(f"{[len(font.getBestCmap()) for font in collection.fonts]} characters, {target.stat().st_size // 1024} KB")
