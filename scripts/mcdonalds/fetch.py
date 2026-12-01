"""
McDonald's Austria nutrition values for the food search.

  python3 scripts/mcdonalds/fetch.py

There is no public McDonald's API. This reads the official product pages of
mcdonalds.at (list from wso_product-sitemap.xml), takes the "Portion" and
"per 100g" tables (kcal, fat, carbs, protein) and writes src/data/mcdonalds.ts.
Run it again when the menu changes; the app only uses the generated file.
"""
import html
import re
import time
import urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SITEMAP = 'https://www.mcdonalds.at/wso_product-sitemap.xml'
UA = {'User-Agent': 'Mozilla/5.0 (VIS nutrition import)'}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        return r.read().decode('utf-8', 'ignore')


def num(s):
    return float(s.replace(',', '.'))


def table(block):
    """values of one tab: class suffix -> number (kcal, fat, carbohydrates, protein …)"""
    out = {}
    for key, val in re.findall(r'wso-nutritional-value-div wso-([a-z_]+)">\s*<p><b>[^<]*</b></p>\s*<p><b>([0-9.,]+)', block):
        out[key] = num(val)
    return out


def product(url):
    s = get(url)
    m = re.search(r'id="product-nutritional-values".*?(<div id="tab-[^"]+-1".*?)<div id="tab-[^"]+-2"(.*?)<div id="tab-[^"]+-3"', s, re.S)
    if not m:
        return None
    portion, per100 = table(m.group(1)), table(m.group(2))
    title = re.search(r'<title>(.*?)</title>', s, re.S)
    name = html.unescape(title.group(1)).split(' - McDonald')[0].strip() if title else url.rsplit('/', 1)[-1]
    name = re.sub(r'\s*[®™]\s*', ' ', name).replace('  ', ' ').strip()
    name = re.sub(r'(\S)\(', r'\1 (', name)  # "Pommes(mittel)" -> "Pommes (mittel)"
    if not per100.get('kcal') and not portion.get('kcal'):
        return None
    k100 = per100.get('kcal', 0)
    # portion weight from the two tables (kcal, else the largest macro)
    g = None
    for key in ('kcal', 'carbohydrates', 'fat', 'protein'):
        if per100.get(key) and portion.get(key):
            g = round(portion[key] / per100[key] * 100)
            break
    if not k100 and g is None:
        return None
    slug = url.rstrip('/').rsplit('/', 1)[-1]
    return {
        'id': 'mcd-' + slug, 'name': name, 'kcal': round(k100),
        'p': round(per100.get('protein', 0), 1), 'c': round(per100.get('carbohydrates', 0), 1), 'f': round(per100.get('fat', 0), 1),
        'g': g,
    }


def main():
    urls = re.findall(r'<loc>([^<]+)</loc>', get(SITEMAP))
    items, skipped = [], []
    for i, u in enumerate(urls):
        try:
            p = product(u)
        except Exception as e:  # one broken page should not stop the import
            p = None
            print('  !', u, e)
        (items if p else skipped).append(p or u)
        time.sleep(0.3)  # be gentle
        if i % 25 == 0:
            print(f'{i}/{len(urls)}')
    items.sort(key=lambda x: x['name'].lower())
    rows = []
    for x in items:
        serving = f", serving: {{ label: '1 Portion · {x['g']} g', g: {x['g']} }}" if x['g'] else ''
        name = x['name'].replace("'", "\\'")
        rows.append(f"  {{ id: '{x['id']}', name: '{name}', brand: \"McDonald's\", kcal: {x['kcal']}, p: {x['p']}, c: {x['c']}, f: {x['f']}{serving}, source: 'basic' }},")
    out = [
        "import type { Food } from '../types'",
        '',
        "// McDonald's Österreich: nutrition per 100 g and the portion weight, from the official",
        f"// product pages of mcdonalds.at (read {date.today().isoformat()} by scripts/mcdonalds/fetch.py – generated, do not edit).",
        'export const MCDONALDS: Food[] = [',
        *rows,
        ']',
        '',
    ]
    (ROOT / 'src/data/mcdonalds.ts').write_text('\n'.join(out))
    print(f'{len(items)} products, {len(skipped)} without nutrition values: {[u.rsplit("/", 1)[-1] for u in skipped]}')


if __name__ == '__main__':
    main()
