# Euler Spiral Map Studio

An interactive local web studio for designing low-distortion **Euler spiral (spherical peel)** world map posters and exporting them to print-ready, layered **SVG** files.

![Euler Spiral World Map](euler-spiral-map.svg)

## How the Projection Works

Peeling a sphere into a continuous strip of $L$ loops from pole to pole and laying it flat without stretching produces a symmetric double-ended **Euler-like (clothoid) spiral** whose geodesic curvature $\kappa_g \approx \tan\phi$ grows monotonically from $0$ at the Equator toward both poles:

- **Isometric Strip Unrolling**: Preserves exact spherical arc length and geodesic curvature along the centerline (`1:1` scale, asymptotically zero distortion as loop count increases).
- **Intact Countries & Missing-Space Cutouts**: Rather than slicing countries that cross a strip boundary in two, each country is assigned whole to the single loop covering its majority area (or centroid). Any portion extending beyond its assigned strip protrudes intact, while its exact overlapping footprint is cut out of the ocean strip and graticule on the adjacent turn(s).
- **Clean Polar Handling**: Antarctica is projected seamlessly onto an isometric South Pole azimuthal equidistant cap, and distant overseas territories (such as French Guiana) are clustered independently so they sit accurately on their own local loop.

## Features

- **Projection Controls**: Configurable spiral loop count (`1.5`–`12`), reverse winding (negated slope), spiral curvature, central longitude, poster rotation, and country placement mode (`Majority Area` / `Centroid`).
- **Cartographic Layers** (powered by bundled public-domain [Natural Earth](https://www.naturalearthdata.com/) `1:110m` and `1:50m` datasets):
  - Country polygons & labels (with multi-line wrapping and collision avoidance)
  - US state and Canadian province/territory borders
  - Major world cities & capitals (`1:50m`, up to 1,251 cities)
  - Large lakes and scalerank-tiered major rivers (clipped cleanly to land)
  - Ocean & sea labels, 15°/30°/45° graticule grid with coordinate labels, Tropics & Polar Circles
  - Ocean compass roses rotated to exact local True North
- **Styling & Large-Format SVG Export**:
  - Per-continent color palettes with country-level shading (`MAPCOLOR7`) plus 6 curated poster themes
  - Pure-vector starfield background (no gradients or blur filters — banding-free for 4–5 ft wall prints)
  - One-click export to clean, layered standalone SVG (`16:9`, `3:2`, `48×32"`, `60×40"`, `A2`, square, portrait)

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
├── data/               # Bundled Natural Earth 1:110m & 1:50m GeoJSON datasets
└── euler-spiral-map.svg# Example exported poster SVG
```

## Data Attribution

Geographic data is sourced from [Natural Earth](https://www.naturalearthdata.com/) (public domain).
