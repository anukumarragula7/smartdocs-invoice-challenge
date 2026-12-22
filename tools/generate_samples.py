#!/usr/bin/env python3
"""Generate PDF/PNG versions of two sample invoices for upload testing.

Uses Pillow only (no reportlab). The PDF is an image-based PDF, i.e. it
behaves like a scan: it has no text layer, so the app will OCR it — which
is exactly the messy real-world path worth testing. A born-digital PDF
with a text layer takes the faster PDF.js path in the app.

Usage:  python3 tools/generate_samples.py
Output: sample-invoices/generated/01-clean.png / .pdf
        sample-invoices/generated/04-total-mismatch.png
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "sample-invoices" / "generated"

FONT_CANDIDATES = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
]


def load_font(size=28):
    for candidate in FONT_CANDIDATES:
        if Path(candidate).exists():
            return ImageFont.truetype(candidate, size)
    return ImageFont.load_default()


def render(text: str, path_stem: Path) -> None:
    lines = text.rstrip("\n").split("\n")
    font = load_font()
    line_height = 40
    width = 1240  # ~A4 at 150dpi
    height = max(600, 120 + line_height * len(lines))
    image = Image.new("RGB", (width, height), "white")
    draw = ImageDraw.Draw(image)
    y = 60
    for line in lines:
        draw.text((70, y), line, fill="black", font=font)
        y += line_height
    image.save(path_stem.with_suffix(".png"))
    image.save(path_stem.with_suffix(".pdf"), "PDF", resolution=150.0)
    print(f"wrote {path_stem.with_suffix('.png')} and {path_stem.with_suffix('.pdf')}")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for name in ("01-clean", "04-total-mismatch"):
        text = (ROOT / "sample-invoices" / f"{name}.txt").read_text()
        render(text, OUT / name)


if __name__ == "__main__":
    main()
