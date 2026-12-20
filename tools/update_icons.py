#!/usr/bin/env python3
"""Download Lucide icons and write js/icons.js.

Lucide (https://lucide.dev) is open source under the ISC license: free to use, including
commercially, with no royalties, as long as its copyright and license notice are kept.
That notice is copied into js/icons.js and licenses/lucide.txt.

To add an icon: find its name on https://lucide.dev/icons, add it to CATEGORY_ICONS below
(with a label and search words), then run from the repo root:

    python3 tools/update_icons.py

Only the plain drawing shapes (path, circle, line, ...) are kept from each downloaded SVG.
"""
import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

VERSION = '1.94.0'
CDN = f'https://cdn.jsdelivr.net/npm/lucide-static@{VERSION}'

# (lucide name, label, extra search words)
CATEGORY_ICONS = [
    ('house', 'Home', 'housing rent mortgage'),
    ('building-2', 'Apartment', 'housing rent building'),
    ('lightbulb', 'Electricity', 'utilities power light'),
    ('zap', 'Power', 'utilities electricity energy'),
    ('droplet', 'Water', 'utilities'),
    ('flame', 'Gas / heat', 'utilities heating'),
    ('wifi', 'Internet', 'utilities wifi'),
    ('smartphone', 'Phone', 'mobile cell bill'),
    ('tv', 'TV / streaming', 'subscriptions netflix'),
    ('shopping-cart', 'Groceries', 'food supermarket cart'),
    ('shopping-basket', 'Basket', 'groceries market'),
    ('utensils', 'Dining out', 'restaurant food eat'),
    ('coffee', 'Coffee', 'cafe'),
    ('pizza', 'Pizza', 'takeout food'),
    ('sandwich', 'Lunch', 'food sandwich'),
    ('apple', 'Healthy food', 'fruit groceries'),
    ('beer', 'Drinks', 'bar alcohol'),
    ('wine', 'Wine', 'bar alcohol drinks'),
    ('cake-slice', 'Treats', 'dessert birthday'),
    ('car', 'Car', 'transportation auto'),
    ('fuel', 'Gas', 'fuel petrol transportation'),
    ('circle-parking', 'Parking', 'transportation'),
    ('bus', 'Bus', 'transit transportation'),
    ('train-front', 'Train', 'transit transportation'),
    ('bike', 'Bike', 'transportation cycling'),
    ('plane', 'Travel', 'flight vacation trip'),
    ('globe', 'World', 'travel vacation'),
    ('map-pin', 'Places', 'travel location'),
    ('heart-pulse', 'Health', 'medical doctor'),
    ('stethoscope', 'Doctor', 'health medical'),
    ('pill', 'Medicine', 'pharmacy health'),
    ('dumbbell', 'Fitness', 'gym sport'),
    ('scissors', 'Haircut', 'beauty salon personal care'),
    ('shopping-bag', 'Shopping', 'clothes store'),
    ('shirt', 'Clothes', 'shopping'),
    ('gift', 'Gifts', 'presents birthday'),
    ('package', 'Other', 'misc stuff package'),
    ('party-popper', 'Fun', 'party entertainment'),
    ('film', 'Movies', 'cinema entertainment'),
    ('ticket', 'Events', 'tickets concerts'),
    ('gamepad-2', 'Games', 'video games entertainment'),
    ('music', 'Music', 'subscriptions spotify'),
    ('book-open', 'Books', 'reading education'),
    ('graduation-cap', 'School', 'education tuition student loans'),
    ('briefcase', 'Work', 'job business'),
    ('laptop', 'Tech', 'computer electronics'),
    ('camera', 'Photography', 'hobby'),
    ('palette', 'Hobbies', 'art crafts'),
    ('baby', 'Kids', 'children childcare baby'),
    ('users', 'Family', 'people'),
    ('dog', 'Dog', 'pets'),
    ('cat', 'Cat', 'pets'),
    ('paw-print', 'Pets', 'vet animals'),
    ('wrench', 'Repairs', 'maintenance tools'),
    ('hammer', 'Home projects', 'tools diy'),
    ('paintbrush', 'Decor', 'painting home'),
    ('sparkles', 'Cleaning', 'household'),
    ('sprout', 'Garden', 'plants'),
    ('credit-card', 'Credit card', 'debt payment card'),
    ('landmark', 'Bank', 'fees loan'),
    ('piggy-bank', 'Savings', 'save emergency fund'),
    ('wallet', 'Wallet', 'cash spending money'),
    ('banknote', 'Cash', 'money income paycheck'),
    ('coins', 'Coins', 'money change'),
    ('hand-coins', 'Giving', 'donations charity tithe'),
    ('receipt', 'Bills', 'receipt invoice'),
    ('trending-up', 'Investing', 'stocks investments'),
    ('shield', 'Insurance', 'protection'),
    ('umbrella', 'Rainy day', 'insurance emergency'),
    ('heart', 'Love', 'dating partner'),
    ('star', 'Favorites', 'special'),
    ('calendar', 'Yearly', 'annual events'),
    ('tag', 'Deals', 'sales misc'),
]

# Icons used by the app's own buttons and tab bar.
UI_ICONS = ['house', 'chart-pie', 'plus', 'list', 'repeat', 'settings', 'chevron-left', 'chevron-right']

ALLOWED = {
    'path': {'d'},
    'circle': {'cx', 'cy', 'r'},
    'ellipse': {'cx', 'cy', 'rx', 'ry'},
    'rect': {'x', 'y', 'width', 'height', 'rx', 'ry'},
    'line': {'x1', 'y1', 'x2', 'y2'},
    'polyline': {'points'},
    'polygon': {'points'},
}
SAFE_VALUE = re.compile(r'^[0-9A-Za-z .,\-]+$')


def fetch(url):
    with urllib.request.urlopen(url, timeout=20) as response:
        return response.read()


def shapes(svg_bytes, name):
    """The icon's drawing shapes as SVG markup, rebuilt from allowed elements and attributes only."""
    root = ET.fromstring(svg_bytes)
    out = []
    for el in root:
        tag = el.tag.split('}')[-1]
        if tag not in ALLOWED:
            raise ValueError(f'{name}: unexpected <{tag}>')
        attrs = []
        for key, value in el.attrib.items():
            if key not in ALLOWED[tag]:
                continue
            if not SAFE_VALUE.match(value):
                raise ValueError(f'{name}: unexpected value in {key}')
            attrs.append(f'{key}="{value}"')
        out.append(f'<{tag} {" ".join(attrs)}/>')
    return ''.join(out)


def main():
    repo = Path(__file__).resolve().parent.parent
    license_text = fetch(f'{CDN}/LICENSE').decode('utf-8').strip()
    names = [n for n, _, _ in CATEGORY_ICONS] + [n for n in UI_ICONS if n not in {c[0] for c in CATEGORY_ICONS}]
    svg = {}
    for name in names:
        svg[name] = shapes(fetch(f'{CDN}/icons/{name}.svg'), name)
        print(f'  {name}', file=sys.stderr)

    meta = [{'name': n, 'label': label, 'words': words} for n, label, words in CATEGORY_ICONS]
    notice = '\n'.join(f'// {line}'.rstrip() for line in license_text.splitlines())
    js = f"""// Icons from Lucide v{VERSION} (https://lucide.dev), used under the ISC license below.
// Generated by tools/update_icons.py; edit that file's list and re-run it instead of editing here.
//
{notice}

/** Icons a category can use: name, label shown in the picker, extra words for searching. */
export const CATEGORY_ICONS = {json.dumps(meta, ensure_ascii=False, indent=0).replace(chr(10), '')};

const SVG = {json.dumps(svg, indent=2)};

export const hasIcon = (name) => Object.prototype.hasOwnProperty.call(SVG, name);

/** Inline SVG markup for an icon (drawn with currentColor; size and stroke come from CSS). */
export function svgIcon(name, className = 'icon') {{
  if (!hasIcon(name)) return '';
  return `<svg class="${{className}}" viewBox="0 0 24 24" aria-hidden="true">${{SVG[name]}}</svg>`;
}}
"""
    (repo / 'js' / 'icons.js').write_text(js)
    (repo / 'licenses').mkdir(exist_ok=True)
    (repo / 'licenses' / 'lucide.txt').write_text(f'Lucide icons v{VERSION} (https://lucide.dev)\n\n{license_text}\n')
    print(f'wrote js/icons.js ({len(svg)} icons) and licenses/lucide.txt')


if __name__ == '__main__':
    main()
