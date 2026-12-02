# Euler Spiral Map Studio

An interactive web studio for designing low-distortion **Euler spiral (spherical peel)** world map posters and exporting them to print-ready, pure-vector, layered **SVG** (and **PDF**) files.

**[Launch Euler Spiral Map Studio (Live on GitHub Pages)](https://dsharlet.github.io/euler_spiral_map/)** — runs 100% client-side in your browser with no installation required.

## Exported Posters

### Landscape 2:1 — 48×24" Wall Print (3 Loops, Geographic Poles)

![Euler Spiral World Map — Landscape 2:1](euler-spiral-map.svg)

- **Vector SVG**: [euler-spiral-map.svg](euler-spiral-map.svg) (`7200 × 3600`)
- **Print PDF**: [euler-spiral-map.pdf](euler-spiral-map.pdf) (`48 × 24 in`, pure vector)

### Portrait 2:3 — 24×36" Wall Print (2 Loops, Ocean-Optimized Oblique Poles)

<p align="center">
  <img src="euler-spiral-map-portrait.svg" alt="Euler Spiral World Map — Portrait 2:3" width="540" />
</p>

- **Vector SVG**: [euler-spiral-map-portrait.svg](euler-spiral-map-portrait.svg) (`2400 × 3600`)
- **Print PDF**: [euler-spiral-map-portrait.pdf](euler-spiral-map-portrait.pdf) (`24 × 36 in`, pure vector)

## How the Projection Works

Peeling a sphere into a continuous strip of $L$ loops from pole to pole and laying it flat without stretching produces a symmetric double-ended **Euler-like (clothoid) spiral** whose geodesic curvature $\kappa_g \approx \tan\phi$ grows monotonically from $0$ at the Equator toward both poles:

- **Isometric Strip Unrolling**: Preserves exact spherical arc length and geodesic curvature along the centerline (`1:1` scale, asymptotically zero distortion as loop count increases).
- **Intact Countries & Missing-Space Cutouts**: Rather than slicing countries that cross a strip boundary in two, each country is assigned whole to the single loop covering its majority area (or centroid). Any portion extending beyond its assigned strip protrudes intact, while its exact overlapping footprint is cut out of the ocean strip and graticule on the adjacent turn(s).
- **Clean Polar Handling**: Antarctica is projected seamlessly onto an isometric South Pole azimuthal equidistant cap, and distant overseas territories (such as French Guiana) are clustered independently so they sit accurately on their own local loop.

## Features

- **Layout & Pole Presets**: One-click switching between **Landscape 2:1** (`48×24"`, 3 loops, Geographic poles) and **Portrait 2:3** (`24×36"`, 2 loops, Ocean-Optimized oblique poles with 97.1% ocean along the strip seam), plus custom oblique poles.
- **Projection Controls**: Configurable spiral loop count (`1.5`–`12`), reverse winding (negated slope), spiral curvature, central longitude, poster rotation, spiral scale, and country placement mode (`Majority Area` / `Centroid`).
- **Cartographic Layers** (powered by bundled public-domain [Natural Earth](https://www.naturalearthdata.com/) `1:110m` and `1:50m` datasets):
  - Country polygons & labels (with antimeridian stitching, adjacent-island clustering, multi-line wrapping, and collision avoidance)
  - US state and Canadian province/territory borders
  - Major world cities & capitals (`1:50m`, up to 1,251 cities)
  - Large lakes and scalerank-tiered major rivers (clipped cleanly to land)
  - Ocean & sea labels, 15°/30°/45° graticule grid with coordinate labels, Tropics & Polar Circles
  - Ocean compass roses rotated to exact local True North (auto-positioned for Geographic or Oblique modes)
- **Styling & Large-Format Vector Export**:
  - Per-continent color palettes with country-level shading (`MAPCOLOR7`) plus 6 curated poster themes
  - Pure-vector starfield background and even-odd `clipPath` cutouts (no `<mask>`, gradients, or blur filters — 100% vector and banding-free in PDF/print RIPs)
  - One-click **Save As** SVG export (`48×24"`, `24×36"` Portrait 2:3, `16:9`, `3:2`, `48×32"`, `60×40"`, `A2`, square)

## Running Locally

Requires Python 3 (standard library only — no Node/npm build step needed):

```bash
python3 server.py
```

Then open **http://127.0.0.1:8000** in your browser (or run `python3 server.py --open` to launch it automatically).

## Project Structure

```text
├── index.html          # Studio UI and controls
├── styles.css          # Dark-mode studio layout and styling
├── server.py           # Lightweight local HTTP server
├── js/
│   ├── fresnel.js      # RK4 isometric spherical-helix spiral integrator
│   ├── projection.js   # Projection, clustering, clipping, and feature placement
│   └── app.js          # Interactive SVG renderer, pan/zoom, themes, and SVG exporter
├── data/                        # Bundled Natural Earth 1:110m & 1:50m GeoJSON datasets
├── euler-spiral-map.svg         # Landscape 2:1 (48×24") exported poster SVG
├── euler-spiral-map.pdf         # Landscape 2:1 (48×24") pure-vector PDF
├── euler-spiral-map-portrait.svg# Portrait 2:3 (24×36") exported poster SVG
└── euler-spiral-map-portrait.pdf# Portrait 2:3 (24×36") pure-vector PDF
```

## Data Attribution

Geographic data is sourced from [Natural Earth](https://www.naturalearthdata.com/) (public domain).
