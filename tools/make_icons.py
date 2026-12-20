#!/usr/bin/env python3
"""Draw Budgetr's app icon (a small donut chart) as PNGs, using only the standard library.

Run from the repo root:  python3 tools/make_icons.py
Writes icons/icon-180.png (iPhone home screen), icon-192.png and icon-512.png.
"""
import math
import struct
import zlib
from pathlib import Path

BG = (25, 25, 25)
# (share of the ring, color): the app's first four chart colors
SEGMENTS = [(0.42, (0x33, 0x8C, 0xED)), (0.26, (0xE7, 0x66, 0x24)), (0.20, (0x00, 0xA8, 0x88)), (0.12, (0xD2, 0x8E, 0x05))]
OUTER, INNER = 0.30, 0.17  # ring radii as a fraction of the icon size (inside the maskable safe zone)
GAP = 0.035  # gap between segments, in radians
SUPERSAMPLE = 4


def color_at(x, y):
    dx, dy = x - 0.5, y - 0.5
    r = math.hypot(dx, dy)
    if not INNER <= r <= OUTER:
        return BG
    angle = (math.atan2(dy, dx) + math.pi / 2) % (2 * math.pi)  # 0 at 12 o'clock, clockwise
    start = 0.0
    for share, color in SEGMENTS:
        end = start + share * 2 * math.pi
        if start + GAP / 2 <= angle <= end - GAP / 2:
            return color
        start = end
    return BG


def render(size):
    rows = bytearray()
    step = 1 / (size * SUPERSAMPLE)
    for py in range(size):
        rows.append(0)  # PNG filter: none
        for px in range(size):
            acc = [0, 0, 0]
            for sy in range(SUPERSAMPLE):
                for sx in range(SUPERSAMPLE):
                    c = color_at(px / size + (sx + 0.5) * step, py / size + (sy + 0.5) * step)
                    acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]
            n = SUPERSAMPLE * SUPERSAMPLE
            rows.extend((acc[0] // n, acc[1] // n, acc[2] // n))
    return bytes(rows)


def png(size, raw):
    def chunk(kind, data):
        body = kind + data
        return struct.pack('>I', len(data)) + body + struct.pack('>I', zlib.crc32(body) & 0xFFFFFFFF)
    header = struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0)  # 8-bit RGB
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', header) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')


def svg():
    parts = []
    r = (OUTER + INNER) / 2 * 512
    width = (OUTER - INNER) * 512
    start = 0.0
    for share, color in SEGMENTS:
        end = start + share * 2 * math.pi
        a0, a1 = start + GAP / 2 - math.pi / 2, end - GAP / 2 - math.pi / 2
        x0, y0 = 256 + r * math.cos(a0), 256 + r * math.sin(a0)
        x1, y1 = 256 + r * math.cos(a1), 256 + r * math.sin(a1)
        large = 1 if a1 - a0 > math.pi else 0
        hexcolor = '#%02x%02x%02x' % color
        parts.append(f'<path d="M{x0:.1f} {y0:.1f}A{r:.1f} {r:.1f} 0 {large} 1 {x1:.1f} {y1:.1f}" stroke="{hexcolor}"/>')
        start = end
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'
            f'<rect width="512" height="512" rx="112" fill="#191919"/>'
            f'<g fill="none" stroke-width="{width:.1f}">{"".join(parts)}</g></svg>\n')


if __name__ == '__main__':
    out = Path(__file__).resolve().parent.parent / 'icons'
    out.mkdir(exist_ok=True)
    for size in (180, 192, 512):
        (out / f'icon-{size}.png').write_bytes(png(size, render(size)))
        print(f'wrote icons/icon-{size}.png')
    (out / 'icon.svg').write_text(svg())
    print('wrote icons/icon.svg')
