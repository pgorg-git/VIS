"""
KFC Österreich nutrition values for the food search.

  python3 scripts/kfc/fetch.py

There is no public KFC API. This reads the official product pages of kfc.co.at
(all /produkte/... links of the start page) and takes the "Nährwerte" table
(per 100 g). The rows have no labels; they follow the EU order energy, fat,
saturated fat, carbohydrates, sugar, protein, salt – checked against the kcal.
Menus and buckets (mixes, their tables don't fit) and products without a table
are left out. Writes src/data/kfc.ts.
"""
import html
import re
import time
import urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = 'https://kfc.co.at'
UA = {'User-Agent': 'Mozilla/5.0 (VIS nutrition import)'}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        return r.read().decode('utf-8', 'ignore')


def num(s):
    s = s.replace('<', '').replace(',', '.').strip()
    m = re.match(r'[0-9.]+', s)
    return float(m.group(0)) if m else 0.0


def product(path):
    s = get(BASE + path)
    i = s.find('data-nutrition="per-100g"')
    if i < 0:
        return None
    end = min([j for j in (s.find('data-nutrition=', i + 10), s.find('data-tab="allergens"', i)) if j > 0] or [len(s)])
    cells = [html.unescape(c).strip() for c in re.findall(r'<div>\s*([^<]*?)\s*</div>', s[i:end]) if c.strip()]
    if len(cells) < 7 or 'kcal' not in cells[0]:
        return None
    kcal = num(cells[0].split('/')[-1])
    fat, carbs, protein = num(cells[1]), num(cells[3]), num(cells[5])
    # the row order is not labelled on the page – only trust it when the kcal add up
    est = 9 * fat + 4 * carbs + 4 * protein
    if kcal > 20 and abs(est - kcal) > max(25, kcal * 0.15):
        print('  ! order?', path, kcal, round(est))
        return None
    title = re.search(r'<title>(.*?)</title>', s, re.S)
    name = html.unescape(title.group(1)).split('|')[0].strip() if title else path.rsplit('/', 1)[-1]
    # menus and buckets are mixes; their tables don't match the content (a menu shows the fries)
    if re.search(r'men(ü|ue)\b|bucket', name, re.I):
        return None
    return {'id': 'kfc-' + path.rsplit('/', 1)[-1], 'name': name, 'kcal': round(kcal),
            'p': round(protein, 1), 'c': round(carbs, 1), 'f': round(fat, 1)}


def main():
    paths = sorted(set(re.findall(r'href="(/produkte/[a-z0-9-]+)"', get(BASE + '/'))))
    items, skipped = [], []
    for p in paths:
        try:
            x = product(p)
        except Exception as e:
            x = None
            print('  !', p, e)
        (items if x else skipped).append(x or p)
        time.sleep(0.3)
    # the same product can appear twice (e.g. "...-1" for a menu variant)
    seen, uniq = set(), []
    for x in sorted(items, key=lambda x: x['name'].lower()):
        key = (x['name'], x['kcal'], x['p'], x['c'], x['f'])
        if key not in seen:
            seen.add(key)
            uniq.append(x)
    rows = []
    for x in uniq:
        name = x['name'].replace("'", "\\'")
        rows.append(f"  {{ id: '{x['id']}', name: '{name}', brand: 'KFC', kcal: {x['kcal']}, p: {x['p']}, c: {x['c']}, f: {x['f']}, source: 'basic' }},")
    out = [
        "import type { Food } from '../types'",
        '',
        '// KFC Österreich: nutrition per 100 g from the official product pages of kfc.co.at',
        f'// (read {date.today().isoformat()} by scripts/kfc/fetch.py – generated, do not edit). No portion weights on the site.',
        'export const KFC: Food[] = [',
        *rows,
        ']',
        '',
    ]
    (ROOT / 'src/data/kfc.ts').write_text('\n'.join(out))
    print(f'{len(uniq)} products, {len(skipped)} without a nutrition table')


if __name__ == '__main__':
    main()
