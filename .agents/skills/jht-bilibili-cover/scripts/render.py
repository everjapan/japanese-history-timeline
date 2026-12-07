#!/usr/bin/env python3
"""Lay out the Japan history Bilibili cover and its centered 4:3 preview."""
import argparse
import json
from pathlib import Path
import re
import subprocess

from PIL import Image, ImageDraw, ImageFont, ImageOps


def font_face(pattern):
    path, index = subprocess.check_output(
        ["fc-match", "-f", "%{file}\n%{index}", pattern], text=True
    ).splitlines()
    return path, int(index)


def fit_font(face, text, size, width):
    path, index = face
    for pixels in range(size, 15, -1):
        font = ImageFont.truetype(path, pixels, index=index)
        if font.getlength(text) <= width:
            return font
    raise ValueError(f"Text too long for the cover: {text}")


def ink_art(path, crop):
    with Image.open(path) as source:
        image = ImageOps.exif_transpose(source).convert("RGBA")
    if crop:
        image = image.crop(crop)
    # Interpret the scanned white paper as transparent and preserve the printed strokes.
    flattened = Image.alpha_composite(Image.new("RGBA", image.size, "white"), image)
    density = ImageOps.invert(flattened.convert("L"))
    density = density.point(lambda value: min(255, round(max(0, value - 12) * 1.16)))
    art = Image.new("RGBA", image.size, "#303b2b")
    art.putalpha(density)
    art.thumbnail((627, 865), Image.Resampling.LANCZOS)
    return art


def paper(light, shadow, size):
    gradient = Image.linear_gradient("L").resize(size)
    return ImageOps.colorize(gradient, light, shadow).convert("RGB")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("article", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--hook", required=True, help="Short Chinese line for the cover")
    parser.add_argument("--kana", help="Override the title reading")
    parser.add_argument("--art", type=Path, help="Override the asset named in the JSON")
    parser.add_argument("--art-crop", type=int, nargs=4, metavar=("L", "T", "R", "B"))
    parser.add_argument("--preview", type=Path, help="Optional 1440×1080 center crop")
    args = parser.parse_args()
    article = json.loads(args.article.read_text())
    title = article["title"]
    kana = args.kana or re.sub(r"\[([^\[\]|]+)\|([^\[\]|]+)\]", r"\2", article["furigana_title"])
    art_path = args.art or args.article.parent.parent / "assets" / article["image"]
    title_face = font_face("Hiragino Mincho Pro:style=W6:lang=ja,Noto Serif CJK JP")
    song_face = font_face("Songti SC:lang=zh-cn,Noto Serif CJK SC")
    sans_face = font_face("Hiragino Sans GB:lang=zh-cn,Noto Sans CJK SC")

    canvas = Image.new("RGB", (1920, 1080))
    canvas.paste(paper("#f9f5e9", "#efe8d8", (1000, 1080)))
    canvas.paste(paper("#e0e7d0", "#d3ddc4", (920, 1080)), (1000, 0))
    draw = ImageDraw.Draw(canvas)
    draw.line((999, 0, 999, 1080), fill="#bec8ad", width=2)
    draw.ellipse((1031, 240, 1672, 858), fill="#d1dbc1", outline="#b8c4a8", width=2)
    art = ink_art(art_path, args.art_crop)
    canvas.paste(art, (1351 - art.width // 2, 541 - art.height // 2), art)
    draw = ImageDraw.Draw(canvas)
    rust, ink = "#9e4939", "#202e26"
    draw.rounded_rectangle((300, 271, 311, 311), radius=5, fill=rust)
    label = "日本史年表  ·  日语原书朗读"
    draw.text((327, 291), label, font=fit_font(sans_face, label, 31, 620), fill=ink, anchor="lm")
    draw.line((300, 355, 925, 355), fill="#ab9f88", width=2)
    draw.text((300, 440), kana, font=fit_font(title_face, kana, 48, 620), fill=rust, anchor="lm", language="ja")
    draw.text((293, 559), title, font=fit_font(title_face, title, 150, 632), fill=ink, anchor="lm", language="ja")
    draw.rounded_rectangle((300, 669, 368, 676), radius=4, fill=rust)
    draw.text((300, 740), args.hook, font=fit_font(song_face, args.hook, 42, 625),
              fill="#415447", anchor="lm", language="zh-Hans")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(args.output, quality=94, subsampling=0)
    if args.preview:
        args.preview.parent.mkdir(parents=True, exist_ok=True)
        canvas.crop((240, 0, 1680, 1080)).save(args.preview, quality=94, subsampling=0)


if __name__ == "__main__":
    main()
