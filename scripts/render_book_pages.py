#!/usr/bin/env python3
"""Render only the source pages used by the reading site, preserving printed page IDs."""
import argparse, io, json, subprocess
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]

def main(pdf):
    mapping = {}
    for path in (ROOT / 'texts').glob('*.json'):
        article = json.loads(path.read_text())
        for printed, physical in zip(article['pages'], article['pdf_pages'], strict=True):
            if mapping.setdefault(printed, physical) != physical:
                raise ValueError(f'Conflicting source page {printed}')
    target = ROOT / 'assets/book-pages'
    target.mkdir(exist_ok=True)
    def render(item):
        printed, physical = item
        data = subprocess.run(['pdftoppm', '-f', str(physical), '-l', str(physical),
            '-singlefile', '-scale-to', '2200', '-png', str(pdf)], check=True, capture_output=True).stdout
        with Image.open(io.BytesIO(data)) as image:
            image.convert('RGB').save(target / f'{printed:03}.webp', 'WEBP', quality=87, method=6)
    with ThreadPoolExecutor(max_workers=4) as pool:
        futures = [pool.submit(render, item) for item in sorted(mapping.items())]
        for count, future in enumerate(as_completed(futures), 1):
            future.result()
            if count % 25 == 0 or count == len(mapping):
                print(f'Rendered {count}/{len(mapping)} book pages', flush=True)

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('pdf', type=Path)
    main(parser.parse_args().pdf)
