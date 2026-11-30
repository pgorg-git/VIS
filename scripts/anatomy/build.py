"""
Builds the body charts of the muscle heat map from the owner's line drawings.

  python3 scripts/anatomy/build.py

Input:  scripts/anatomy/source-m.png, source-f.png  (white figures, black lines
        and background; green areas in source-m are treated as white)
Output: src/assets/anatomy.webp, anatomy-f.webp     (grey figure, transparent lines)
        src/data/anatomy.ts, anatomyFemale.ts       (every white area = one muscle)

Each area gets its muscle group from GROUPS below: (view, x, y) points in the
normalised figure box (0..1) – the area that contains the point gets the group.
Areas without a point (head, hands, feet, knees …) are not coloured.
"""
import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
GREY = (55, 54, 61)
OUT_W = 812  # width of the output chart (as before)
MIN_AREA = 60  # in output pixels


def load(path, green_is_white):
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.int16)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    if green_is_white:
        green = (g - np.maximum(r, b)) > 40
        lum = np.where(green, 255, lum)
    return lum


def label(mask):
    """4-connected components of a boolean mask -> int32 labels (0 = none)."""
    h, w = mask.shape
    lab = np.zeros((h, w), np.int32)
    n = 0
    flat = mask.ravel()
    labf = lab.ravel()
    for start in np.flatnonzero(flat):
        if labf[start]:
            continue
        n += 1
        labf[start] = n
        q = deque([start])
        while q:
            p = q.popleft()
            y, x = divmod(p, w)
            for nb, ok in ((p - 1, x > 0), (p + 1, x < w - 1), (p - w, y > 0), (p + w, y < h - 1)):
                if ok and flat[nb] and not labf[nb]:
                    labf[nb] = n
                    q.append(nb)
    return lab, n


def trace(mask):
    """Outer boundary of a mask as a polygon (pixel-corner coordinates)."""
    h, w = mask.shape
    m = np.zeros((h + 2, w + 2), bool)
    m[1:-1, 1:-1] = mask
    # directed boundary edges with the region on the left
    edges = {}
    ys, xs = np.nonzero(m)
    for y, x in zip(ys, xs):
        if not m[y - 1, x]: edges[(x + 1, y)] = (x, y)          # top edge, going left
        if not m[y + 1, x]: edges[(x, y + 1)] = (x + 1, y + 1)  # bottom edge, going right
        if not m[y, x - 1]: edges[(x, y)] = (x, y + 1)          # left edge, going down
        if not m[y, x + 1]: edges[(x + 1, y + 1)] = (x + 1, y)  # right edge, going up
    loops = []
    while edges:
        start, nxt = edges.popitem()
        loop = [start]
        cur = nxt
        while cur != start and cur in edges:
            loop.append(cur)
            cur = edges.pop(cur)
        loops.append(loop)
    best = max(loops, key=len)
    return [(x - 1, y - 1) for x, y in best]


def rdp(pts, eps):
    if len(pts) < 3:
        return pts
    a, b = np.array(pts[0], float), np.array(pts[-1], float)
    ab = b - a
    n = np.hypot(*ab) or 1e-9
    d = [abs(ab[0] * (p[1] - a[1]) - ab[1] * (p[0] - a[0])) / n for p in pts[1:-1]]
    i = int(np.argmax(d)) + 1
    if d[i - 1] > eps:
        return rdp(pts[: i + 1], eps)[:-1] + rdp(pts[i:], eps)
    return [pts[0], pts[-1]]


def figure_boxes(fig):
    """bounding boxes (x0, y0, x1, y1) of the front (left) and back (right) figure"""
    cols = np.flatnonzero(fig.any(axis=0))
    gaps = np.flatnonzero(np.diff(cols) > 5)
    split = (cols[gaps[np.argmax(np.diff(cols)[gaps])]] + cols[gaps[np.argmax(np.diff(cols)[gaps])] + 1]) // 2 if len(gaps) else fig.shape[1] // 2
    boxes = []
    for x0, x1 in ((0, split), (split, fig.shape[1])):
        sub = fig[:, x0:x1]
        xs = np.flatnonzero(sub.any(axis=0)) + x0
        ys = np.flatnonzero(sub.any(axis=1))
        boxes.append((xs[0], ys[0], xs[-1], ys[-1]))
    return boxes


def build(src, green_is_white, groups, clip, out_img, out_ts, const, review):
    lum = load(src, green_is_white)
    h0, w0 = lum.shape
    scale = OUT_W / w0
    W, H = OUT_W, round(h0 * scale)
    lum = np.asarray(Image.fromarray(lum.clip(0, 255).astype(np.uint8)).resize((W, H), Image.LANCZOS)).astype(float)

    # chart image: grey where the drawing is white, lines and background transparent (soft edges)
    alpha = ((lum - 70) / (190 - 70)).clip(0, 1)
    rgba = np.zeros((H, W, 4), np.uint8)
    rgba[..., :3] = GREY
    rgba[..., 3] = (alpha * 255).round().astype(np.uint8)
    Image.fromarray(rgba, 'RGBA').save(out_img, 'WEBP', quality=88, method=6)

    fill = lum > 140
    lab, n = label(fill)
    boxes = figure_boxes(lum > 60)
    # which component each group point falls in (search a few px around for a line hit)
    comp_group = {}
    for view, gx, gy, group in groups:
        x0, y0, x1, y1 = boxes[0 if view == 'f' else 1]
        px, py = round(x0 + gx * (x1 - x0)), round(y0 + gy * (y1 - y0))
        hit = 0
        for r in range(0, 6):
            win = lab[max(0, py - r):py + r + 1, max(0, px - r):px + r + 1]
            vals = win[win > 0]
            if vals.size:
                hit = int(np.bincount(vals).argmax())
                break
        if not hit:
            print(f'  ! no area at {view} {gx:.3f} {gy:.3f} ({group})', file=sys.stderr)
            continue
        if hit in comp_group and comp_group[hit] != group:
            print(f'  ! area {hit} is {comp_group[hit]} and {group}', file=sys.stderr)
        comp_group[hit] = group

    regions = []
    rev = np.zeros((H, W, 3), np.uint8)
    rev[...] = (np.clip(lum, 0, 255)[..., None] * 0.35).astype(np.uint8)
    palette = {}
    rng = np.random.default_rng(3)
    for c in range(1, n + 1):
        mask = lab == c
        area = int(mask.sum())
        if area < MIN_AREA:
            continue
        group = comp_group.get(c)
        if group is not None:
            for view, g, ylim in clip:
                x0, y0, x1, y1 = boxes[0 if view == 'f' else 1]
                if g == group and x0 <= np.nonzero(mask)[1].mean() <= x1:
                    mask = mask & (np.arange(H)[:, None] < y0 + ylim * (y1 - y0))
            if mask.sum() < MIN_AREA:
                continue
        ys, xs = np.nonzero(mask)
        cy, cx = int(ys.mean()), int(xs.mean())
        if group is None:
            rev[mask] = (90, 90, 90)
            continue
        col = palette.setdefault(group, tuple(int(v) for v in rng.integers(60, 255, 3)))
        rev[mask] = col
        poly = rdp(trace(mask), 0.6)
        d = 'M' + ' '.join(f'{x:.1f} {y:.1f}'.replace('.0 ', ' ') for x, y in poly).replace('.0', '') + 'Z'
        regions.append((group, d))
    Image.fromarray(rev).save(review)

    lines = [
        f"// Muscle areas of the body chart ({out_img.relative_to(ROOT)}), traced from the",
        "// owner's own drawing by scripts/anatomy/build.py: every white area between the",
        "// lines is one muscle. Coordinates are in the image's pixels; generated, do not edit.",
        f"export const {const}_W = {W}",
        f"export const {const}_H = {H}",
        f"export const {const}: {{ group: string; d: string }}[] = [",
    ] + [f"  {{ group: '{g}', d: '{d}' }}," for g, d in regions] + [']', '']
    out_ts.write_text('\n'.join(lines))
    print(f'{out_img.name}: {W}x{H}, {n} areas, {len(regions)} muscles, groups: {sorted(set(g for g, _ in regions))}')
    return lab, boxes


if __name__ == "__main__":
    sys.setrecursionlimit(20000)
    from groups import CLIP_F, CLIP_M, GROUPS_F, GROUPS_M
    d = Path(__file__).parent
    build(d / 'source-m.png', True, GROUPS_M, CLIP_M, ROOT / 'src/assets/anatomy.webp', ROOT / 'src/data/anatomy.ts', 'ANATOMY', d / 'review-m.png')
    build(d / 'source-f.png', False, GROUPS_F, CLIP_F, ROOT / 'src/assets/anatomy-f.webp', ROOT / 'src/data/anatomyFemale.ts', 'ANATOMY_F', d / 'review-f.png')
