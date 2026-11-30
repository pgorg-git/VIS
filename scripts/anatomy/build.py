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
MIN_AREA = 90  # in output pixels (smaller crumbs are no muscle)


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
    """Boundaries of a mask as polygons (pixel-corner coordinates): the outer one
    first, then holes. Walks the pixel edges with the area on the left; where two
    pixels touch only at a corner, it turns left, so they stay separate (4-connected)."""
    h, w = mask.shape
    m = np.zeros((h + 2, w + 2), bool)
    m[1:-1, 1:-1] = mask
    edges = {}  # start corner -> list of end corners
    ys, xs = np.nonzero(m)
    for y, x in zip(ys, xs):
        if not m[y - 1, x]: edges.setdefault((x + 1, y), []).append((x, y))          # top, going left
        if not m[y + 1, x]: edges.setdefault((x, y + 1), []).append((x + 1, y + 1))  # bottom, going right
        if not m[y, x - 1]: edges.setdefault((x, y), []).append((x, y + 1))          # left, going down
        if not m[y, x + 1]: edges.setdefault((x + 1, y + 1), []).append((x + 1, y))  # right, going up
    def take(at, came):
        outs = edges[at]
        if len(outs) == 1:
            nxt = outs.pop()
        else:
            # left turn relative to the incoming direction (y grows downwards on screen)
            dx, dy = came
            left = (at[0] + dy, at[1] - dx)
            nxt = left if left in outs else outs[0]
            outs.remove(nxt)
        if not outs:
            del edges[at]
        return nxt
    loops = []
    while edges:
        start = next(iter(edges))
        first = edges[start][0]
        edges[start].remove(first)
        if not edges[start]:
            del edges[start]
        loop = [start]
        prev, cur = start, first
        while cur != start:
            loop.append(cur)
            if cur not in edges:
                break
            nxt = take(cur, (cur[0] - prev[0], cur[1] - prev[1]))
            prev, cur = cur, nxt
        loops.append(loop)
    def area(l):
        return abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(l, l[1:] + l[:1]))) / 2
    # holes only for real inner areas (the triceps oval), not for a stray line inside a muscle
    loops = sorted(loops, key=area, reverse=True)
    loops = loops[:1] + [l for l in loops[1:] if area(l) >= 150]
    return [[(x - 1, y - 1) for x, y in l] for l in loops]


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


def mirror(lum, keep):
    """Makes each figure exactly symmetric: the half named in `keep` ('left' / 'right'
    per figure, as seen on screen) is mirrored onto the other half. The axis is the
    column where the figure matches its mirror image best."""
    lum = lum.copy()
    for (x0, y0, x1, y1), side in zip(figure_boxes(lum > 60), keep):
        mid = (x0 + x1) // 2
        k = min(mid - x0, x1 - mid) - 2
        best = min(range(mid - 12, mid + 13), key=lambda c: np.abs(lum[y0:y1, c - k:c][:, ::-1] - lum[y0:y1, c + 1:c + k + 1]).mean())
        half = max(best - x0, x1 - best) + 4
        for d in range(1, half):
            a, b = best - d, best + d
            if a < 0 or b >= lum.shape[1]:
                break
            if side == 'left':
                lum[:, b] = lum[:, a]
            else:
                lum[:, a] = lum[:, b]
    return lum


def build(src, green_is_white, groups, clip, keep, out_img, out_ts, const, review):
    lum = load(src, green_is_white)
    h0, w0 = lum.shape
    scale = OUT_W / w0
    W, H = OUT_W, round(h0 * scale)
    lum = np.asarray(Image.fromarray(lum.clip(0, 255).astype(np.uint8)).resize((W, H), Image.LANCZOS)).astype(float)
    lum = mirror(lum, keep)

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
        # thin slivers between a double line are no muscle (mean width under 3 px)
        edge = mask ^ np.pad(mask, 1)[2:, 1:-1] | mask ^ np.pad(mask, 1)[1:-1, 2:]
        if area / max(1, (edge & mask).sum()) < 1.5:
            group = None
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
        d = ''
        for loop in trace(mask):
            poly = rdp(loop, 0.6)
            d += 'M' + ' '.join(f'{x} {y}' for x, y in poly) + 'Z'
        regions.append((group, d))
    Image.fromarray(rev).save(review)

    lines = [
        f"// Muscle areas of the body chart ({out_img.relative_to(ROOT)}), traced from the",
        "// owner's own drawing by scripts/anatomy/build.py: every white area between the",
        "// lines is one muscle. Coordinates are in the image's pixels; generated, do not edit.",
        f"export const {const}_W = {W}",
        f"export const {const}_H = {H}",
        f"/** box of the front and the back figure: x0, y0, x1, y1 */",
        f"export const {const}_BOXES: [number, number, number, number][] = [{', '.join(f'[{int(b[0])}, {int(b[1])}, {int(b[2])}, {int(b[3])}]' for b in boxes)}]",
        f"export const {const}: {{ group: string; d: string }}[] = [",
    ] + [f"  {{ group: '{g}', d: '{d}' }}," for g, d in regions] + [']', '']
    out_ts.write_text('\n'.join(lines))
    print(f'{out_img.name}: {W}x{H}, {n} areas, {len(regions)} muscles, groups: {sorted(set(g for g, _ in regions))}')
    return lab, boxes


if __name__ == "__main__":
    sys.setrecursionlimit(20000)
    from groups import CLIP_F, CLIP_M, GROUPS_F, GROUPS_M
    d = Path(__file__).parent
    # the cleaner half of each drawing (front, back) is mirrored onto the other
    build(d / 'source-m.png', True, GROUPS_M, CLIP_M, ('right', 'right'), ROOT / 'src/assets/anatomy.webp', ROOT / 'src/data/anatomy.ts', 'ANATOMY', d / 'review-m.png')
    build(d / 'source-f.png', False, GROUPS_F, CLIP_F, ('left', 'left'), ROOT / 'src/assets/anatomy-f.webp', ROOT / 'src/data/anatomyFemale.ts', 'ANATOMY_F', d / 'review-f.png')
