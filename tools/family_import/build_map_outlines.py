#!/usr/bin/env python3
"""Build the compact Natural Earth outlines used by the private family map.

Natural Earth is public domain. This script reads GeoJSON downloaded from
https://github.com/nvkelso/natural-earth-vector and writes worker/family-map-data.js.
It is a one-off builder: the generated file is what the Worker ships. No family
places are involved.

    python3 tools/family_import/build_map_outlines.py /tmp/ne/countries.geojson /tmp/ne/admin1.geojson
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

EUROPE = {
    "AL", "AD", "AT", "BY", "BE", "BA", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR",
    "DE", "GR", "HU", "IS", "IE", "IT", "XK", "LV", "LI", "LT", "LU", "MT", "MD", "MC",
    "ME", "NL", "MK", "NO", "PL", "PT", "RO", "RU", "SM", "RS", "SK", "SI", "ES", "SE",
    "CH", "UA", "GB", "VA",
}
ADMIN1_KEEP = {"US", "CA"} | EUROPE


def rdp(points, eps):
    if len(points) < 3:
        return points
    ax, ay = points[0]
    bx, by = points[-1]
    dx, dy = bx - ax, by - ay
    denom = (dx * dx + dy * dy) ** 0.5 or 1e-12
    worst, idx = 0, 0
    for i in range(1, len(points) - 1):
        px, py = points[i]
        dist = abs(dy * px - dx * py + bx * ay - by * ax) / denom
        if dist > worst:
            worst, idx = dist, i
    if worst > eps:
        left = rdp(points[: idx + 1], eps)
        right = rdp(points[idx:], eps)
        return left[:-1] + right
    return [points[0], points[-1]]


def rings_of(geom):
    if not geom:
        return []
    t, c = geom.get("type"), geom.get("coordinates") or []
    if t == "Polygon":
        return c[:1]  # outer ring only
    if t == "MultiPolygon":
        return [poly[0] for poly in c if poly]
    return []


def simplify_ring(ring, eps, nd=2):
    pts = [(float(p[0]), float(p[1])) for p in ring]
    if len(pts) > 2 and pts[0] == pts[-1]:
        pts = pts[:-1]
    if len(pts) < 3:
        return []
    # Ramer–Douglas–Peucker on a closed ring collapses because the first and last
    # points are the same. Simplify the open ring, then close it again.
    simp = rdp(pts, eps)
    if simp[0] != simp[-1]:
        simp = simp + [simp[0]]
    out = []
    for x, y in simp:
        q = [round(x, nd), round(y, nd)]
        if not out or out[-1] != q:
            out.append(q)
    if len(out) >= 2 and out[0] == out[-1]:
        out = out[:-1]
    return out if len(out) >= 3 else []


def load(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def main(argv):
    if len(argv) != 3:
        sys.exit("usage: build_map_outlines.py countries.geojson admin1.geojson")
    countries, admin1 = load(argv[1]), load(argv[2])
    cout, aout = [], []
    for f in countries["features"]:
        props = f.get("properties") or {}
        iso = (props.get("ISO_A2_EH") or props.get("ISO_A2") or "")[:2]
        name = props.get("NAME") or props.get("ADMIN") or ""
        rings = [simplify_ring(r, 0.35) for r in rings_of(f.get("geometry"))]
        rings = [r for r in rings if r]
        if rings:
            cout.append({"n": name, "i": iso, "r": rings})
    for f in admin1["features"]:
        props = f.get("properties") or {}
        iso = (props.get("iso_a2") or "")[:2]
        if iso not in ADMIN1_KEEP:
            continue
        name = props.get("name") or ""
        rings = [simplify_ring(r, 0.18) for r in rings_of(f.get("geometry"))]
        rings = [r for r in rings if r]
        if rings:
            aout.append({"n": name, "i": iso, "r": rings})
    dest = Path(__file__).resolve().parents[2] / "worker" / "family-map-data.js"
    body = (
        "// Simplified public-domain Natural Earth outlines for the private family map.\n"
        "// Countries: 1:110m. Admin-1 (US, Canada, Europe): 1:50m. No family places are in this file.\n"
        "// Built by tools/family_import/build_map_outlines.py. Do not edit by hand.\n"
        f"export const COUNTRIES = {json.dumps(cout, separators=(',', ':'))};\n"
        f"export const ADMIN1 = {json.dumps(aout, separators=(',', ':'))};\n"
    )
    dest.write_text(body, encoding="utf-8")
    print(f"wrote {dest} ({dest.stat().st_size} bytes, {len(cout)} countries, {len(aout)} admin-1)")


if __name__ == "__main__":
    main(sys.argv)
