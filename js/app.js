/**
 * Euler Spiral Map Studio — Interactive Renderer & High-Quality SVG Exporter
 */

(function () {
  "use strict";

  const THEMES = [
    {
      id: "classic-atlas",
      name: "Classic Atlas",
      bg: "#f6f1e7",
      ocean: "#a8cbe6",
      land: "#c97b52",
      border: "#3d352e",
      graticule: "#527ca0",
      cutout: "#8c7a6b",
      water: "#3f78a8",
      label: "#241e18",
      city: "#1e1a16",
      titleColor: "#2c241d",
      continents: {
        na: "#7ca87b", sa: "#d9b252", eu: "#9682ba",
        af: "#cc7452", as: "#c46d85", oc: "#4fa8b0", an: "#c4d4e3"
      }
    },
    {
      id: "cosmic-atlas",
      name: "Cosmic Atlas",
      bg: "#070b16",
      ocean: "#152642",
      land: "#c89e68",
      border: "#261e16",
      graticule: "#4c6b96",
      cutout: "#8c7a5b",
      water: "#3d6a99",
      label: "#f5ecd8",
      city: "#fff5de",
      titleColor: "#f0e4c8",
      continents: {
        na: "#5f9978", sa: "#d4a84f", eu: "#8e7ec2",
        af: "#cc734b", as: "#c46684", oc: "#4ba3b3", an: "#a9bfd4"
      }
    },
    {
      id: "midnight-gold",
      name: "Midnight Gold",
      bg: "#0b101b",
      ocean: "#182438",
      land: "#d6ad60",
      border: "#0f141e",
      graticule: "#485d82",
      cutout: "#9c7e44",
      water: "#33527a",
      label: "#f5e6c4",
      city: "#fff6e0",
      titleColor: "#e6cfa0",
      continents: {
        na: "#c7a86b", sa: "#d9bd78", eu: "#b0936d",
        af: "#c48554", as: "#b89c74", oc: "#9ca89e", an: "#d4ccb8"
      }
    },
    {
      id: "blueprint",
      name: "Blueprint",
      bg: "#102842",
      ocean: "#1b4066",
      land: "#eef5fb",
      border: "#163554",
      graticule: "#5c8bb8",
      cutout: "#89b4db",
      water: "#4c80b3",
      label: "#102840",
      city: "#163554",
      titleColor: "#eef5fb",
      continents: {
        na: "#d4e6f5", sa: "#b8d7f0", eu: "#e3effa",
        af: "#a3c8e8", as: "#c4def2", oc: "#95bfe0", an: "#f0f7fc"
      }
    },
    {
      id: "terracotta",
      name: "Terracotta",
      bg: "#efe6d8",
      ocean: "#dfcfb8",
      land: "#b8543a",
      border: "#5c2a1d",
      graticule: "#998368",
      cutout: "#8a5a44",
      water: "#6e8787",
      label: "#2b1610",
      city: "#2b1610",
      titleColor: "#422217",
      continents: {
        na: "#8c9669", sa: "#d4a257", eu: "#a87868",
        af: "#c46643", as: "#b87e54", oc: "#739186", an: "#d6cab8"
      }
    },
    {
      id: "nordic-sage",
      name: "Nordic Sage",
      bg: "#f2f4f0",
      ocean: "#d5e0db",
      land: "#5c7a6b",
      border: "#2a3b32",
      graticule: "#7a9488",
      cutout: "#6e8278",
      water: "#6e9aa3",
      label: "#1a2620",
      city: "#16211b",
      titleColor: "#24332b",
      continents: {
        na: "#6d8f7b", sa: "#b5a86b", eu: "#868fa8",
        af: "#b8856c", as: "#a87e8a", oc: "#5f9499", an: "#d2dce0"
      }
    }
  ];

  // State
  const dataCache = {};
  let currentGeoJSON = null;
  let lastRenderData = null;
  let activeThemeId = "classic-atlas";
  let renderTimer = null;

  // Pan & Zoom state
  let zoom = 1;
  let panX = 0;
  let panY = 0;
  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;

  // DOM helpers
  const $ = id => document.getElementById(id);

  function getState() {
    const [w, h] = $("export-size").value.split("x").map(Number);
    return {
      loops: parseFloat($("loops").value),
      placementMode: $("placement-mode").value,
      invertSlope: $("invert-slope").checked,
      curvatureScale: parseFloat($("curvature-scale").value),
      poleLat: parseFloat($("pole-lat").value),
      poleLon: parseFloat($("pole-lon").value),
      centralLon: parseFloat($("central-lon").value),
      rotation: parseFloat($("rotation").value),
      mapScale: parseFloat($("map-scale").value),
      resolution: $("resolution").value,
      bg: $("color-bg").value,
      ocean: $("color-ocean").value,
      land: $("color-land").value,
      border: $("color-border").value,
      graticule: $("color-graticule").value,
      cutout: $("color-cutout").value,
      water: $("color-water").value,
      label: $("color-label").value,
      city: $("color-city").value,
      borderWidth: parseFloat($("border-width").value),
      graticuleWidth: parseFloat($("graticule-width").value),
      showStars: $("show-stars").checked,
      starDensity: parseFloat($("star-density").value),
      colorByContinent: $("color-by-continent").checked,
      continentColors: {
        "North America": $("color-cont-na").value,
        "South America": $("color-cont-sa").value,
        "Europe": $("color-cont-eu").value,
        "Africa": $("color-cont-af").value,
        "Asia": $("color-cont-as").value,
        "Oceania": $("color-cont-oc").value,
        "Antarctica": $("color-cont-an").value
      },
      varyLand: $("vary-land").checked,
      showCountryLabels: $("show-country-labels").checked,
      showCities: $("show-cities").checked,
      cityDensity: parseInt($("city-density").value, 10),
      showStateBorders: $("show-state-borders").checked,
      showLakes: $("show-lakes").checked,
      showRivers: $("show-rivers").checked,
      showOceans: $("show-oceans").checked,
      showCompasses: $("show-compasses").checked,
      showTropics: $("show-tropics").checked,
      labelScale: parseFloat($("label-scale").value),
      showGraticule: $("show-graticule").checked,
      showGraticuleLabels: $("show-graticule-labels").checked,
      graticuleStep: parseInt($("graticule-step").value, 10),
      showStripEdge: $("show-strip-edge").checked,
      showCutoutOutline: $("show-cutout-outline").checked,
      showAntarctica: $("show-antarctica").checked,
      showTitle: $("show-title").checked,
      posterTitle: $("poster-title").value.trim(),
      posterSubtitle: $("poster-subtitle").value.trim(),
      exportWidth: w,
      exportHeight: h
    };
  }

  /**
   * Distinct tonal shade variation around a base hex color for MAPCOLOR7 (1..7)
   * so neighboring countries in the same continent are clearly differentiated
   * while remaining unmistakably in the same color family.
   */
  function varyHexColor(hex, index) {
    const clean = hex.replace("#", "");
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const factors = [0.78, 0.88, 0.96, 1.04, 1.12, 1.22, 0.83];
    const f = factors[(index - 1) % factors.length] || 1.0;
    const clampByte = v => Math.max(0, Math.min(255, Math.round(v)));
    const nr = clampByte(r * f);
    const ng = clampByte(g * f);
    const nb = clampByte(b * f);
    return `#${nr.toString(16).padStart(2, "0")}${ng.toString(16).padStart(2, "0")}${nb.toString(16).padStart(2, "0")}`;
  }

  /**
   * Pick a high-contrast title color based on background luminance (always luminous over stars).
   */
  function getTitleColor(bgHex, showStars) {
    if (showStars) return "#f0e4c8";
    const theme = THEMES.find(t => t.id === activeThemeId);
    if (theme && theme.bg.toLowerCase() === bgHex.toLowerCase()) {
      return theme.titleColor;
    }
    const c = bgHex.replace("#", "");
    const r = parseInt(c.slice(0, 2), 16);
    const g = parseInt(c.slice(2, 4), 16);
    const b = parseInt(c.slice(4, 6), 16);
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    return lum > 140 ? "#24201c" : "#f0ece4";
  }

  /**
   * Format ring(s) in map-space (x, y) into an SVG path string in canvas coordinates.
   */
  function ringsToPathD(rings, mapPt, close = true) {
    const parts = [];
    for (let r = 0; r < rings.length; r++) {
      const ring = rings[r];
      if (ring.length < 2) continue;
      const p0 = mapPt(ring[0][0], ring[0][1]);
      parts.push(`M${p0[0].toFixed(2)},${p0[1].toFixed(2)}`);
      for (let i = 1; i < ring.length; i++) {
        const p = mapPt(ring[i][0], ring[i][1]);
        parts.push(`L${p[0].toFixed(2)},${p[1].toFixed(2)}`);
      }
      if (close) parts.push("Z");
    }
    return parts.join("");
  }

  function escapeXml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /**
   * Wrap a multi-word label into visually balanced lines when it exceeds maxChars.
   */
  function wrapLabelLines(text, maxChars = 12) {
    const words = text.trim().split(/\s+/);
    if (words.length <= 1 || text.length <= maxChars) return [text.trim()];

    // Target balanced line count based on total length
    const targetLines = Math.min(words.length, Math.max(2, Math.ceil(text.length / maxChars)));
    const targetWidth = text.length / targetLines;

    const lines = [];
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const next = `${current} ${words[i]}`;
      const remainingWords = words.length - i;
      const linesLeft = targetLines - lines.length;
      if (
        lines.length < targetLines - 1 &&
        (next.length > maxChars || (current.length >= targetWidth * 0.72 && remainingWords >= linesLeft))
      ) {
        lines.push(current);
        current = words[i];
      } else {
        current = next;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  /**
   * Format single- or multi-line SVG <text> element vertically centered at (x, y).
   */
  function buildTextElement(indent, x, y, linesArr, fontSize, extraAttrs = "") {
    const xStr = x.toFixed(1);
    const fsStr = fontSize.toFixed(1);
    if (linesArr.length <= 1) {
      return `${indent}<text x="${xStr}" y="${y.toFixed(1)}" font-size="${fsStr}"${extraAttrs}>${escapeXml(linesArr[0] || "")}</text>`;
    }
    const lineH = fontSize * 1.15;
    const startY = y - ((linesArr.length - 1) * lineH) * 0.5;
    const tspans = linesArr.map((ln, idx) => {
      const dy = idx === 0 ? "0" : lineH.toFixed(1);
      return `<tspan x="${xStr}" dy="${dy}">${escapeXml(ln)}</tspan>`;
    }).join("");
    return `${indent}<text x="${xStr}" y="${startY.toFixed(1)}" font-size="${fsStr}"${extraAttrs}>${tspans}</text>`;
  }

  /**
   * Deterministic seeded PRNG (Mulberry32) so the starfield & Milky Way are
   * identical between live preview and high-resolution SVG export.
   */
  function createRng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Generate a pure-vector starfield on a solid deep blue-black background
   * (zero gradients or blur filters — 100% banding-free at any print size).
   */
  function buildCosmicBackground(width, height, baseBg, density, unitScale) {
    const rng = createRng(421907);
    const defs = [];
    const elems = [];

    elems.push(`  <g id="background">`);
    elems.push(`    <rect x="0" y="0" width="${width}" height="${height}" fill="${baseBg}" />`);

    const bandAngle = -28; // degrees
    const bandCx = width * 0.52;
    const bandCy = height * 0.48;
    const diag = Math.hypot(width, height);

    // Spectral star palette
    const starColors = ["#ffffff", "#e8f1ff", "#d4e6ff", "#fff6e5", "#ffe4b8", "#c5dbff"];

    const rad = (bandAngle * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);

    // 1. Subtle denser band of faint pinpoint stars
    const mwStarCount = Math.round(2080 * density);
    elems.push(`    <g id="milky-way-stars">`);
    for (let i = 0; i < mwStarCount; i++) {
      const u1 = Math.max(1e-6, rng());
      const u2 = rng();
      const gauss = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
      const lx = (rng() - 0.5) * diag * 1.15;
      const ly = gauss * height * 0.11;
      const sx = bandCx + lx * cosA - ly * sinA;
      const sy = bandCy + lx * sinA + ly * cosA;
      if (sx < 0 || sx > width || sy < 0 || sy > height) continue;
      const r = (0.13 + Math.pow(rng(), 2.8) * 0.425) * unitScale;
      const op = (0.48 + Math.pow(rng(), 1.2) * 0.50).toFixed(2);
      const col = starColors[(rng() * starColors.length) | 0];
      elems.push(`      <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${r.toFixed(2)}" fill="${col}" opacity="${op}" />`);
    }
    elems.push(`    </g>`);

    // 2. Full-sky field stars
    const fieldStarCount = Math.round(2240 * density);
    elems.push(`    <g id="field-stars">`);
    for (let i = 0; i < fieldStarCount; i++) {
      const sx = rng() * width;
      const sy = rng() * height;
      const r = (0.15 + Math.pow(rng(), 3.2) * 0.575) * unitScale;
      const op = (0.52 + Math.pow(rng(), 1.1) * 0.48).toFixed(2);
      const col = starColors[(rng() * starColors.length) | 0];
      elems.push(`      <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${r.toFixed(2)}" fill="${col}" opacity="${op}" />`);
    }
    elems.push(`    </g>`);

    // 3. Brighter stars (clean circular points)
    const heroCount = Math.round(88 * density);
    elems.push(`    <g id="bright-stars">`);
    for (let i = 0; i < heroCount; i++) {
      const sx = (0.04 + rng() * 0.92) * width;
      const sy = (0.04 + rng() * 0.92) * height;
      const col = starColors[(rng() * starColors.length) | 0];
      const coreR = (0.475 + rng() * 0.35) * unitScale;
      elems.push(`      <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${coreR.toFixed(2)}" fill="${col}" opacity="1" />`);
    }
    elems.push(`    </g>`);

    elems.push(`  </g>`);
    return { defs, elems };
  }

  /**
   * Build the complete standalone SVG markup (used for both live preview and SVG export!).
   */
  function buildSvgMarkup(state, renderData, options = {}) {
    const { width, height, interactive } = options;
    const {
      bounds,
      oceanPoly,
      graticule,
      specialParallels,
      compasses,
      countries,
      cutouts,
      stateBorders,
      lakes,
      rivers,
      cities,
      marineLabels
    } = renderData;

    const padX = width * 0.08;
    const padTop = height * 0.08;
    const padBottom = state.showTitle && (state.posterTitle || state.posterSubtitle)
      ? height * 0.15
      : height * 0.08;

    const availW = width - 2 * padX;
    const availH = height - padTop - padBottom;
    const scale = Math.min(availW / bounds.width, availH / bounds.height) * (state.mapScale || 1.0);

    const cx = (bounds.minX + bounds.maxX) * 0.5;
    const cy = (bounds.minY + bounds.maxY) * 0.5;
    const targetCx = width * 0.5;
    const targetCy = padTop + availH * 0.5;

    const mapPt = (x, y) => [
      targetCx + (x - cx) * scale,
      targetCy + (y - cy) * scale
    ];

    // Stroke weights & typography scaled cleanly to canvas size
    const unitScale = Math.min(width, height) / 1000;
    const lblScale = unitScale * (state.labelScale || 1.0);
    const borderW = (state.borderWidth * unitScale).toFixed(3);
    const gw = state.graticuleWidth || 0.25;
    const gratW = (gw * unitScale).toFixed(3);
    const gratStrongW = (gw * 1.65 * unitScale).toFixed(3);
    const tropicW = (gw * 1.25 * unitScale).toFixed(3);
    const tropicDash = `${(3.8 * unitScale).toFixed(1)},${(2.8 * unitScale).toFixed(1)}`;
    const stripEdgeW = (Math.max(1.1, gw * 4.5) * unitScale).toFixed(3);
    const cutoutW = (gw * 1.25 * unitScale).toFixed(3);
    const cutoutDash = `${(2.8 * unitScale).toFixed(1)},${(2.2 * unitScale).toFixed(1)}`;
    const riverW = (0.55 * unitScale).toFixed(2);
    const lakeStrokeW = (0.12 * unitScale).toFixed(3);
    const haloW = (1.15 * lblScale).toFixed(2);

    // Pick readable halo color for land labels (contrasting with label text)
    const labelClean = state.label.replace("#", "");
    const labelLum =
      0.299 * parseInt(labelClean.slice(0, 2), 16) +
      0.587 * parseInt(labelClean.slice(2, 4), 16) +
      0.114 * parseInt(labelClean.slice(4, 6), 16);
    const labelHalo = labelLum > 140 ? "#11141a" : "#ffffff";

    const oceanPathD = ringsToPathD([oceanPoly], mapPt, true);

    // Build cutout mask paths (every country's ghost footprint on other loops)
    const cutoutPaths = [];
    for (let i = 0; i < cutouts.length; i++) {
      const c = cutouts[i];
      if (!state.showAntarctica && c.countryName === "Antarctica") continue;
      const d = ringsToPathD(c.rings, mapPt, true);
      if (d) cutoutPaths.push({ d, countryName: c.countryName, fromLoop: c.fromLoop, onLoop: c.onLoop });
    }

    const cutoutClipId = "strip-cutout-clip";
    const clipId = "ocean-strip-clip";
    const landClipId = "countries-clip";

    // Precompute country SVG paths once so we can reuse them for both #countries and #countries-clip
    const countryPathData = [];
    for (let i = 0; i < countries.length; i++) {
      const c = countries[i];
      if (!state.showAntarctica && (c.name === "Antarctica" || c.iso === "ATA")) continue;
      const d = ringsToPathD(c.rings, mapPt, true);
      if (d) countryPathData.push({ idx: i, c, d });
    }

    // Simple 2D AABB collision avoidance for clean non-overlapping cartographic labels
    const placedBoxes = [];
    function tryPlaceBox(bx, by, bw, bh, pad = 2.0 * unitScale) {
      const x0 = bx - bw * 0.5 - pad;
      const y0 = by - bh * 0.5 - pad;
      const x1 = bx + bw * 0.5 + pad;
      const y1 = by + bh * 0.5 + pad;
      for (let i = 0; i < placedBoxes.length; i++) {
        const b = placedBoxes[i];
        if (x0 < b[2] && x1 > b[0] && y0 < b[3] && y1 > b[1]) return false;
      }
      placedBoxes.push([x0, y0, x1, y1]);
      return true;
    }

    const cosmic = state.showStars
      ? buildCosmicBackground(width, height, "#070b16", state.starDensity || 1.0, unitScale)
      : null;

    const lines = [];
    lines.push(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`
    );
    lines.push("  <defs>");
    if (cosmic) lines.push(...cosmic.defs);
    lines.push(`    <clipPath id="${clipId}">`);
    lines.push(`      <path d="${oceanPathD}" />`);
    lines.push("    </clipPath>");
    lines.push(`    <clipPath id="${landClipId}">`);
    lines.push(`      <path d="${countryPathData.map(item => item.d).join("")}" clip-rule="evenodd" />`);
    lines.push("    </clipPath>");

    // Pure-vector cutout clipPath (evenodd): full canvas minus every country's ghost footprint
    // on other loops — stays 100% vector in PDF export (avoids SVG <mask> rasterization).
    const allCutoutClipD = `M0,0H${width}V${height}H0Z${cutoutPaths.map(cp => cp.d).join("")}`;
    lines.push(`    <clipPath id="${cutoutClipId}">`);
    lines.push(`      <path d="${allCutoutClipD}" clip-rule="evenodd" />`);
    lines.push("    </clipPath>");
    lines.push("  </defs>");

    // Layer 1: Background (Starfield & Milky Way or solid paper)
    if (cosmic) {
      lines.push(...cosmic.elems);
    } else {
      lines.push(`  <g id="background">`);
      lines.push(`    <rect x="0" y="0" width="${width}" height="${height}" fill="${state.bg}" />`);
      lines.push(`  </g>`);
    }

    // Layer 2: Ocean Strip + Graticules + Special Parallels + Ocean Names (clipped by cutouts!)
    lines.push(`  <g id="ocean-strip" clip-path="url(#${cutoutClipId})">`);
    lines.push(`    <path d="${oceanPathD}" fill="${state.ocean}" />`);

    if (state.showGraticule && graticule.length) {
      lines.push(`    <g id="graticule" clip-path="url(#${clipId})" fill="none" stroke="${state.graticule}" stroke-linecap="round">`);
      const normalParts = [];
      const strongParts = [];
      const fadedParts = [];
      for (const gLine of graticule) {
        const d = ringsToPathD([gLine.pts], mapPt, false);
        if (!d) continue;
        const op = gLine.opacity !== undefined ? gLine.opacity : 1.0;
        const isStrong = gLine.kind === "equator" || gLine.kind === "prime";
        if (op < 0.99) {
          const baseOp = isStrong ? 0.82 : 0.48;
          fadedParts.push({ d, w: isStrong ? gratStrongW : gratW, op: (baseOp * op).toFixed(3) });
        } else if (isStrong) {
          strongParts.push(d);
        } else {
          normalParts.push(d);
        }
      }
      if (normalParts.length) {
        lines.push(`      <path d="${normalParts.join("")}" stroke-width="${gratW}" stroke-opacity="0.48" />`);
      }
      if (strongParts.length) {
        lines.push(`      <path d="${strongParts.join("")}" stroke-width="${gratStrongW}" stroke-opacity="0.82" />`);
      }
      for (const fp of fadedParts) {
        lines.push(`      <path d="${fp.d}" stroke-width="${fp.w}" stroke-opacity="${fp.op}" />`);
      }
      lines.push("    </g>");

      if (state.showGraticuleLabels) {
        const gratLabelFs = 2.6 * lblScale;
        const gratHaloW = (0.9 * lblScale).toFixed(2);
        const gratBoxes = [];
        const canPlaceGrat = (gx, gy, w, h) => {
          const pad = 1.8 * unitScale;
          const x0 = gx - w * 0.5 - pad, y0 = gy - h * 0.5 - pad;
          const x1 = gx + w * 0.5 + pad, y1 = gy + h * 0.5 + pad;
          for (const b of gratBoxes) {
            if (x0 < b[2] && x1 > b[0] && y0 < b[3] && y1 > b[1]) return false;
          }
          gratBoxes.push([x0, y0, x1, y1]);
          return true;
        };

        lines.push(
          `    <g id="graticule-labels" clip-path="url(#${clipId})" text-anchor="middle" dominant-baseline="central" fill="${state.graticule}" stroke="${state.ocean}" stroke-width="${gratHaloW}" stroke-linejoin="round" paint-order="stroke" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="${gratLabelFs.toFixed(1)}" font-weight="500" opacity="0.82">`
        );

        for (const gLine of graticule) {
          if (!gLine.label || !gLine.pts || gLine.pts.length < 3) continue;
          if (gLine.opacity !== undefined && gLine.opacity < 0.99) continue;
          const n = gLine.pts.length;
          // Place 2-3 spaced labels along long parallels, and 1 centered label on each meridian segment
          const indices = (gLine.kind === "parallel" || gLine.kind === "equator")
            ? [Math.floor(n * 0.2), Math.floor(n * 0.5), Math.floor(n * 0.8)]
            : [Math.floor(n * 0.5)];
          const estW = gLine.label.length * gratLabelFs * 0.62;
          const estH = gratLabelFs * 1.15;
          for (const idx of indices) {
            const pt = gLine.pts[Math.min(n - 1, Math.max(0, idx))];
            const [gx, gy] = mapPt(pt[0], pt[1]);
            if (!canPlaceGrat(gx, gy, estW, estH)) continue;
            lines.push(
              `      <text x="${gx.toFixed(1)}" y="${gy.toFixed(1)}">${escapeXml(gLine.label)}</text>`
            );
          }
        }
        lines.push("    </g>");
      }
    }

    if (state.showTropics && specialParallels && specialParallels.length) {
      const spParts = [];
      const spFaded = [];
      for (const sp of specialParallels) {
        const d = ringsToPathD([sp.pts], mapPt, false);
        if (!d) continue;
        const op = sp.opacity !== undefined ? sp.opacity : 1.0;
        if (op < 0.99) {
          spFaded.push({ d, op: (0.72 * op).toFixed(3) });
        } else {
          spParts.push(d);
        }
      }
      if (spParts.length || spFaded.length) {
        lines.push(
          `    <g id="special-parallels" clip-path="url(#${clipId})" fill="none" stroke="${state.graticule}" stroke-width="${tropicW}" stroke-dasharray="${tropicDash}">`
        );
        if (spParts.length) {
          lines.push(`      <path d="${spParts.join("")}" stroke-opacity="0.72" />`);
        }
        for (const fp of spFaded) {
          lines.push(`      <path d="${fp.d}" stroke-opacity="${fp.op}" />`);
        }
        lines.push("    </g>");
      }
    }

    if (state.showOceans && marineLabels && marineLabels.length) {
      const oceanBoxes = [];
      const sortedMarine = marineLabels.slice().sort((a, b) => (a.isOcean ? 0 : 1) - (b.isOcean ? 0 : 1) || a.rank - b.rank);
      lines.push(
        `    <g id="ocean-labels" clip-path="url(#${clipId})" text-anchor="middle" dominant-baseline="central" fill="${state.graticule}" font-family="Georgia, 'Times New Roman', serif" font-style="italic">`
      );
      for (const m of sortedMarine) {
        const [mx, my] = mapPt(m.xy[0], m.xy[1]);
        const fontSize = (m.isOcean ? 6.8 : 4.4) * lblScale;
        const tracking = (m.isOcean ? 1.8 : 0.5) * lblScale;
        const wrapped = wrapLabelLines(m.name, m.isOcean ? 13 : 12);
        const maxLen = Math.max(...wrapped.map(s => s.length));
        const estW = maxLen * (fontSize * 0.62 + tracking * 0.8);
        const estH = wrapped.length * fontSize * 1.18;
        let collides = false;
        for (const b of oceanBoxes) {
          if (mx - estW * 0.5 < b[2] && mx + estW * 0.5 > b[0] && my - estH * 0.5 < b[3] && my + estH * 0.5 > b[1]) {
            collides = true;
            break;
          }
        }
        if (collides) continue;
        oceanBoxes.push([mx - estW * 0.5, my - estH * 0.5, mx + estW * 0.5, my + estH * 0.5]);
        const op = m.isOcean ? "0.72" : "0.62";
        lines.push(
          buildTextElement(
            "      ",
            mx,
            my,
            wrapped,
            fontSize,
            ` letter-spacing="${tracking.toFixed(1)}" opacity="${op}"`
          )
        );
      }
      lines.push("    </g>");
    }

    if (state.showCompasses && compasses && compasses.length) {
      const rMain = 14.5 * unitScale;
      const rMinor = 8.2 * unitScale;
      const rWaist = 2.6 * unitScale;
      const rRing = 11.2 * unitScale;
      const cStroke = (0.45 * unitScale).toFixed(2);
      const nSize = (4.6 * unitScale).toFixed(1);
      const nY = -(rMain + 3.4 * unitScale);

      // Helper for a split-shaded cardinal needle pointing along (dx, dy)
      const needle = (len, angDeg) => {
        const a = (angDeg * Math.PI) / 180;
        const ca = Math.cos(a), sa = Math.sin(a);
        const rot = (x, y) => `${(x * ca - y * sa).toFixed(2)},${(x * sa + y * ca).toFixed(2)}`;
        const leftHalf = `M${rot(0, 0)}L${rot(-rWaist * 0.72, -rWaist * 0.72)}L${rot(0, -len)}Z`;
        const rightHalf = `M${rot(0, 0)}L${rot(rWaist * 0.72, -rWaist * 0.72)}L${rot(0, -len)}Z`;
        return { leftHalf, rightHalf };
      };

      const nNeedle = needle(rMain * 1.15, 0);
      const eNeedle = needle(rMain * 0.88, 90);
      const sNeedle = needle(rMain * 0.88, 180);
      const wNeedle = needle(rMain * 0.88, 270);

      const minorPts = [45, 135, 225, 315].map(deg => {
        const a = (deg * Math.PI) / 180;
        const ca = Math.cos(a), sa = Math.sin(a);
        const rot = (x, y) => `${(x * ca - y * sa).toFixed(2)},${(x * sa + y * ca).toFixed(2)}`;
        return `M${rot(0, 0)}L${rot(-rWaist * 0.5, -rWaist * 0.5)}L${rot(0, -rMinor)}L${rot(rWaist * 0.5, -rWaist * 0.5)}Z`;
      }).join("");

      lines.push(`    <g id="ocean-compasses" clip-path="url(#${clipId})" opacity="0.76">`);
      for (const cp of compasses) {
        const [cxC, cyC] = mapPt(cp.xy[0], cp.xy[1]);
        lines.push(
          `      <g transform="translate(${cxC.toFixed(1)},${cyC.toFixed(1)}) rotate(${cp.northDeg.toFixed(1)})">`
        );
        lines.push(
          `        <circle cx="0" cy="0" r="${rRing.toFixed(2)}" fill="none" stroke="${state.graticule}" stroke-width="${cStroke}" opacity="0.7" />`
        );
        lines.push(
          `        <path d="${minorPts}" fill="${state.ocean}" stroke="${state.graticule}" stroke-width="${cStroke}" stroke-linejoin="round" />`
        );
        // Dark half of all 4 cardinal needles
        lines.push(
          `        <path d="${nNeedle.leftHalf}${eNeedle.leftHalf}${sNeedle.leftHalf}${wNeedle.leftHalf}" fill="${state.graticule}" stroke="${state.graticule}" stroke-width="${cStroke}" stroke-linejoin="round" />`
        );
        // Light half of all 4 cardinal needles
        lines.push(
          `        <path d="${nNeedle.rightHalf}${eNeedle.rightHalf}${sNeedle.rightHalf}${wNeedle.rightHalf}" fill="${state.ocean}" stroke="${state.graticule}" stroke-width="${cStroke}" stroke-linejoin="round" />`
        );
        // Center pin
        lines.push(
          `        <circle cx="0" cy="0" r="${(1.1 * unitScale).toFixed(2)}" fill="${state.ocean}" stroke="${state.graticule}" stroke-width="${cStroke}" />`
        );
        // North indicator "N"
        lines.push(
          `        <text x="0" y="${nY.toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="${state.graticule}" font-family="Georgia, 'Times New Roman', serif" font-size="${nSize}" font-weight="700">N</text>`
        );
        lines.push("      </g>");
      }
      lines.push("    </g>");
    }

    if (state.showStripEdge) {
      lines.push(`    <path d="${oceanPathD}" fill="none" stroke="${state.graticule}" stroke-width="${stripEdgeW}" stroke-opacity="0.85" stroke-linejoin="round" />`);
    }
    lines.push("  </g>");

    // Layer 3: Subtle Cutout Outlines
    if (state.showCutoutOutline && cutoutPaths.length) {
      lines.push(`  <g id="cutout-outlines" clip-path="url(#${clipId})" fill="none" stroke="${state.cutout}" stroke-width="${cutoutW}" stroke-dasharray="${cutoutDash}" stroke-opacity="0.65" stroke-linejoin="round">`);
      const allCutoutD = cutoutPaths.map(c => c.d).join("");
      lines.push(`    <path d="${allCutoutD}" />`);
      lines.push("  </g>");
    }

    // Layer 4: Countries
    lines.push(`  <g id="countries" stroke="${state.border}" stroke-width="${borderW}" stroke-linejoin="round" stroke-linecap="round">`);
    for (const item of countryPathData) {
      const { idx, c, d } = item;
      const baseColor = (state.colorByContinent && state.continentColors && state.continentColors[c.continent])
        ? state.continentColors[c.continent]
        : state.land;
      const fill = state.varyLand ? varyHexColor(baseColor, c.mapColor) : baseColor;
      if (interactive) {
        const extra = ` class="country-path" data-idx="${idx}"`;
        lines.push(`    <path${extra} d="${d}" fill="${fill}" fill-rule="evenodd" />`);
      } else {
        lines.push(`    <path id="country-${escapeXml(c.iso || String(idx))}" data-name="${escapeXml(c.name)}" d="${d}" fill="${fill}" fill-rule="evenodd" />`);
      }
    }
    lines.push("  </g>");

    // Layer 4b: US & Canada State / Province Borders (clipped to land)
    if (state.showStateBorders && stateBorders && stateBorders.length && state.borderWidth > 0) {
      const sbParts = [];
      for (const sb of stateBorders) {
        const d = ringsToPathD(sb.lines, mapPt, false);
        if (d) sbParts.push(d);
      }
      if (sbParts.length) {
        const stateW = (state.borderWidth * 0.55 * unitScale).toFixed(3);
        const stateDash = `${(2.0 * unitScale).toFixed(1)},${(1.4 * unitScale).toFixed(1)}`;
        lines.push(
          `  <g id="state-borders" clip-path="url(#${landClipId})" fill="none" stroke="${state.border}" stroke-width="${stateW}" stroke-dasharray="${stateDash}" stroke-opacity="0.62" stroke-linecap="round" stroke-linejoin="round">`
        );
        lines.push(`    <path d="${sbParts.join("")}" />`);
        lines.push("  </g>");
      }
    }

    // Layer 5: Major Rivers (clipped strictly to land, width scaled delicately by Natural Earth scalerank)
    if (state.showRivers && rivers && rivers.length) {
      const rankBuckets = new Map();
      for (const r of rivers) {
        const d = ringsToPathD(r.lines, mapPt, false);
        if (!d) continue;
        const rk = Math.max(1, Math.min(6, Math.round(r.rank || 4)));
        if (!rankBuckets.has(rk)) rankBuckets.set(rk, []);
        rankBuckets.get(rk).push(d);
      }
      if (rankBuckets.size) {
        const rankWeights = { 1: 0.36, 2: 0.28, 3: 0.22, 4: 0.17, 5: 0.14, 6: 0.11 };
        const rankOpacities = { 1: 0.90, 2: 0.85, 3: 0.78, 4: 0.72, 5: 0.65, 6: 0.58 };
        lines.push(
          `  <g id="rivers" clip-path="url(#${landClipId})" fill="none" stroke="${state.water}" stroke-linecap="round" stroke-linejoin="round">`
        );
        for (const rk of [6, 5, 4, 3, 2, 1]) {
          const parts = rankBuckets.get(rk);
          if (!parts) continue;
          const w = (rankWeights[rk] * unitScale).toFixed(3);
          lines.push(`    <path d="${parts.join("")}" stroke-width="${w}" stroke-opacity="${rankOpacities[rk]}" />`);
        }
        lines.push("  </g>");
      }
    }

    // Layer 6: Large Lakes (clipped strictly to projected country land)
    if (state.showLakes && lakes && lakes.length) {
      const lakeParts = [];
      for (const lk of lakes) {
        const d = ringsToPathD(lk.rings, mapPt, true);
        if (d) lakeParts.push(d);
      }
      if (lakeParts.length) {
        lines.push(
          `  <g id="lakes" clip-path="url(#${landClipId})" fill="${state.ocean}" stroke="${state.water}" stroke-width="${lakeStrokeW}" stroke-linejoin="round">`
        );
        lines.push(`    <path d="${lakeParts.join("")}" fill-rule="evenodd" />`);
        lines.push("  </g>");
      }
    }

    // Prepare Layer 7: Country Labels (run collision first so countries have priority over city labels)
    const countryLabelLines = [];
    if (state.showCountryLabels) {
      const sortedCountries = countries
        .filter(c => state.showAntarctica || (c.name !== "Antarctica" && c.iso !== "ATA"))
        .slice()
        .sort((a, b) => (b.areaScore || 0) - (a.areaScore || 0));

      for (const c of sortedCountries) {
        if (!c.labelXY) continue;
        const [lx, ly] = mapPt(c.labelXY[0], c.labelXY[1]);
        const isHuge = c.areaScore > 200;
        const isBig = c.areaScore > 60;
        const isMed = c.areaScore > 15;
        const fontSize = (isHuge ? 5.2 : isBig ? 4.1 : isMed ? 3.1 : 2.3) * lblScale;
        const tracking = (isHuge ? 1.1 : isBig ? 0.7 : 0.35) * lblScale;
        const text = (c.labelName || c.name).toUpperCase();
        const wrapped = wrapLabelLines(text, isHuge ? 13 : 10);
        const maxLen = Math.max(...wrapped.map(s => s.length));
        const estW = maxLen * (fontSize * 0.56 + tracking * 0.65);
        const estH = wrapped.length * fontSize * 1.12;
        const nudges = [0, -estH * 0.75, estH * 0.75];
        for (const dy of nudges) {
          if (tryPlaceBox(lx, ly + dy, estW, estH, 0.8 * unitScale)) {
            countryLabelLines.push(
              buildTextElement("    ", lx, ly + dy, wrapped, fontSize, ` letter-spacing="${tracking.toFixed(1)}"`)
            );
            break;
          }
        }
      }
    }

    // Prepare Layer 7b & 9: Large Cities (markers + 4-direction collision-avoided labels)
    const cityMarkerLines = [];
    const cityLabelLines = [];
    if (state.showCities && cities && cities.length) {
      const dotR = (0.42 * unitScale).toFixed(2);
      const capOuterR = (0.68 * unitScale).toFixed(2);
      const capInnerR = (0.25 * unitScale).toFixed(2);
      const capStrokeW = (0.22 * unitScale).toFixed(2);
      const dotStrokeW = (0.16 * unitScale).toFixed(2);
      const cityOffset = 1.3 * unitScale;

      for (const ct of cities) {
        const [cxPt, cyPt] = mapPt(ct.xy[0], ct.xy[1]);
        const cityFs = (ct.isCapital || ct.isWorldCity ? 2.75 : 2.35) * lblScale;
        const wrappedCity = wrapLabelLines(ct.name, 13);
        const maxCityLen = Math.max(...wrappedCity.map(s => s.length));
        const estW = maxCityLen * (cityFs * 0.54);
        const estH = wrappedCity.length * cityFs * 1.12;

        const candidates = [
          { tx: cxPt + cityOffset + estW * 0.5, ty: cyPt, sx: cxPt + cityOffset, sy: cyPt, anchor: "start" },
          { tx: cxPt - cityOffset - estW * 0.5, ty: cyPt, sx: cxPt - cityOffset, sy: cyPt, anchor: "end" },
          { tx: cxPt, ty: cyPt - cityOffset - estH * 0.5, sx: cxPt, sy: cyPt - cityOffset - estH * 0.5, anchor: "middle" },
          { tx: cxPt, ty: cyPt + cityOffset + estH * 0.5, sx: cxPt, sy: cyPt + cityOffset + estH * 0.5, anchor: "middle" }
        ];

        let placed = false;
        for (const cand of candidates) {
          if (tryPlaceBox(cand.tx, cand.ty, estW, estH, 0.7 * unitScale)) {
            const extra = cand.anchor === "start" ? "" : ` text-anchor="${cand.anchor}"`;
            cityLabelLines.push(buildTextElement("    ", cand.sx, cand.sy, wrappedCity, cityFs, extra));
            placed = true;
            break;
          }
        }

        if (placed || ct.isCapital || ct.isWorldCity) {
          if (ct.isCapital) {
            cityMarkerLines.push(
              `    <circle cx="${cxPt.toFixed(1)}" cy="${cyPt.toFixed(1)}" r="${capOuterR}" fill="${labelHalo}" stroke="${state.city}" stroke-width="${capStrokeW}" />`
            );
            cityMarkerLines.push(
              `    <circle cx="${cxPt.toFixed(1)}" cy="${cyPt.toFixed(1)}" r="${capInnerR}" fill="${state.city}" />`
            );
          } else {
            cityMarkerLines.push(
              `    <circle cx="${cxPt.toFixed(1)}" cy="${cyPt.toFixed(1)}" r="${dotR}" fill="${state.city}" stroke="${labelHalo}" stroke-width="${dotStrokeW}" />`
            );
          }
        }
      }
    }

    // Emit city icons BELOW all label text in SVG z-order
    if (cityMarkerLines.length) {
      lines.push(`  <g id="cities">`);
      lines.push(...cityMarkerLines);
      lines.push("  </g>");
    }

    if (countryLabelLines.length) {
      lines.push(
        `  <g id="country-labels" text-anchor="middle" dominant-baseline="central" fill="${state.label}" stroke="${labelHalo}" stroke-width="${haloW}" stroke-linejoin="round" stroke-opacity="0.62" paint-order="stroke" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif" font-weight="600">`
      );
      lines.push(...countryLabelLines);
      lines.push("  </g>");
    }

    if (cityLabelLines.length) {
      lines.push(
        `  <g id="city-labels" text-anchor="start" dominant-baseline="central" fill="${state.label}" stroke="${labelHalo}" stroke-width="${(0.95 * lblScale).toFixed(2)}" stroke-linejoin="round" stroke-opacity="0.72" paint-order="stroke" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif" font-weight="400">`
      );
      lines.push(...cityLabelLines);
      lines.push("  </g>");
    }

    // Layer 10: Optional Poster Title Block
    if (state.showTitle && (state.posterTitle || state.posterSubtitle)) {
      const titleColor = getTitleColor(state.bg, state.showStars);
      const titleY = height - padBottom * 0.56;
      const subY = height - padBottom * 0.28;
      const titleSize = (32 * unitScale).toFixed(1);
      const subSize = (11.5 * unitScale).toFixed(1);
      const letterSp = (6.5 * unitScale).toFixed(1);
      const subSp = (3.4 * unitScale).toFixed(1);

      lines.push(`  <g id="title-block" text-anchor="middle" fill="${titleColor}">`);
      if (state.posterTitle) {
        lines.push(
          `    <text x="${(width * 0.5).toFixed(1)}" y="${titleY.toFixed(1)}" font-family="Georgia, 'Times New Roman', serif" font-size="${titleSize}" letter-spacing="${letterSp}" font-weight="400">${escapeXml(state.posterTitle)}</text>`
        );
      }
      if (state.posterSubtitle) {
        lines.push(
          `    <text x="${(width * 0.5).toFixed(1)}" y="${subY.toFixed(1)}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="${subSize}" letter-spacing="${subSp}" opacity="0.68">${escapeXml(state.posterSubtitle)}</text>`
        );
      }
      lines.push("  </g>");
    }

    lines.push("</svg>");
    return lines.join("\n");
  }

  /**
   * Load any Natural Earth GeoJSON file with caching.
   */
  async function loadGeoJSON(path, label) {
    if (dataCache[path]) return dataCache[path];
    if (label) $("map-stats").textContent = `Loading ${label}…`;
    const resp = await fetch(path);
    if (!resp.ok) throw new Error(`Failed to fetch ${path} (${resp.status})`);
    const json = await resp.json();
    dataCache[path] = json;
    return json;
  }

  /**
   * Recompute projection & update live SVG preview.
   */
  async function renderMap() {
    const state = getState();
    let lakesGeo = null;
    let riversGeo = null;
    let citiesGeo = null;
    let marineGeo = null;
    let stateBordersGeo = null;

    try {
      const tasks = [
        loadGeoJSON(`data/ne_${state.resolution}_admin_0_countries.geojson`, `Natural Earth 1:${state.resolution}`)
          .then(d => { currentGeoJSON = d; })
      ];
      if (state.showStateBorders) {
        tasks.push(loadGeoJSON("data/ne_50m_admin_1_states_provinces_lines.geojson").then(d => { stateBordersGeo = d; }));
      }
      if (state.showLakes) {
        tasks.push(loadGeoJSON("data/ne_50m_lakes.geojson").then(d => { lakesGeo = d; }));
      }
      if (state.showRivers) {
        tasks.push(loadGeoJSON("data/ne_50m_rivers_lake_centerlines.geojson").then(d => { riversGeo = d; }));
      }
      if (state.showCities) {
        tasks.push(loadGeoJSON("data/ne_50m_populated_places_simple.geojson").then(d => { citiesGeo = d; }));
      }
      if (state.showOceans) {
        tasks.push(loadGeoJSON("data/ne_110m_geography_marine_polys.geojson").then(d => { marineGeo = d; }));
      }
      await Promise.all(tasks);
    } catch (err) {
      $("map-stats").textContent = `Error: ${err.message}`;
      return;
    }

    const t0 = performance.now();
    const proj = window.EulerProjection.createProjection(state);
    const oceanPoly = proj.buildOceanStripPolygon();
    const graticule = state.showGraticule ? proj.buildGraticule(state.graticuleStep) : [];
    const specialParallels = state.showTropics ? proj.buildSpecialParallels() : [];
    const compasses = state.showCompasses ? proj.buildOceanCompasses() : [];
    const { countries, cutouts, countryByCode, lookupCountryAt } = proj.projectCountries(currentGeoJSON);
    const maxWaterRank = state.resolution === "50m" ? 5 : 3;
    const stateBorders = state.showStateBorders
      ? proj.projectStateBorders(stateBordersGeo, countryByCode, lookupCountryAt, ["USA", "CAN"])
      : [];
    const lakes = state.showLakes ? proj.projectLakes(lakesGeo, lookupCountryAt, maxWaterRank) : [];
    const rivers = state.showRivers ? proj.projectRivers(riversGeo, lookupCountryAt, maxWaterRank + 1) : [];
    const cities = state.showCities ? proj.projectCities(citiesGeo, countryByCode, lookupCountryAt, state.cityDensity) : [];
    const marineLabels = state.showOceans ? proj.projectMarineLabels(marineGeo) : [];
    const bounds = proj.computeBounds(oceanPoly, countries);
    const elapsed = (performance.now() - t0).toFixed(0);

    lastRenderData = {
      bounds,
      oceanPoly,
      graticule,
      specialParallels,
      compasses,
      countries,
      cutouts,
      stateBorders,
      lakes,
      rivers,
      cities,
      marineLabels
    };

    // Preview canvas keeps aspect ratio of chosen export size, scaled to ~1100px for crisp UI rendering
    const aspect = state.exportWidth / state.exportHeight;
    const prevW = aspect >= 1 ? 1100 : Math.round(1100 * aspect);
    const prevH = aspect >= 1 ? Math.round(1100 / aspect) : 1100;

    const svgMarkup = buildSvgMarkup(state, lastRenderData, {
      width: prevW,
      height: prevH,
      interactive: true
    });

    $("svg-host").innerHTML = svgMarkup;

    const protrudingCount = countries.filter(c => c.protrudes).length;
    $("map-stats").textContent =
      `1:${state.resolution} · ${countries.length} countries (${protrudingCount} protrusions, ${cutouts.length} cutouts) · ${cities.length} cities · ${lakes.length} lakes · ${rivers.length} rivers · ${elapsed} ms`;
  }

  function scheduleRender(delay = 40) {
    if (renderTimer) clearTimeout(renderTimer);
    renderTimer = setTimeout(renderMap, delay);
  }

  /**
   * Export a clean, high-resolution standalone SVG file.
   * Uses the File System Access API (Save As dialog) when available so the user
   * can pick any destination path, with automatic fallback to browser download.
   */
  async function exportSvg() {
    if (!lastRenderData) return;
    const state = getState();
    const suggestedName = `euler-spiral-map-${state.loops}loops.svg`;

    let fileHandle = null;
    if (typeof window.showSaveFilePicker === "function") {
      try {
        fileHandle = await window.showSaveFilePicker({
          id: "euler-spiral-map-svg",
          suggestedName,
          types: [
            {
              description: "SVG Vector Graphic",
              accept: { "image/svg+xml": [".svg"] }
            }
          ]
        });
      } catch (err) {
        if (err && err.name === "AbortError") return;
        fileHandle = null;
      }
    }

    const svgText = buildSvgMarkup(state, lastRenderData, {
      width: state.exportWidth,
      height: state.exportHeight,
      interactive: false
    });
    const fullSvg = '<?xml version="1.0" encoding="UTF-8"?>\n' + svgText;

    if (fileHandle) {
      const writable = await fileHandle.createWritable();
      await writable.write(fullSvg);
      await writable.close();
      return;
    }

    const blob = new Blob([fullSvg], {
      type: "image/svg+xml;charset=utf-8"
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = suggestedName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /**
   * Apply a theme preset to the color inputs.
   */
  function applyTheme(theme) {
    activeThemeId = theme.id;
    $("color-bg").value = theme.bg;
    $("color-ocean").value = theme.ocean;
    $("color-land").value = theme.land;
    $("color-border").value = theme.border;
    $("color-graticule").value = theme.graticule;
    $("color-cutout").value = theme.cutout;
    $("color-water").value = theme.water;
    $("color-label").value = theme.label;
    $("color-city").value = theme.city;
    if (theme.continents) {
      $("color-cont-na").value = theme.continents.na;
      $("color-cont-sa").value = theme.continents.sa;
      $("color-cont-eu").value = theme.continents.eu;
      $("color-cont-af").value = theme.continents.af;
      $("color-cont-as").value = theme.continents.as;
      $("color-cont-oc").value = theme.continents.oc;
      $("color-cont-an").value = theme.continents.an;
    }

    document.querySelectorAll(".theme-btn").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.id === theme.id);
    });
    scheduleRender(10);
  }

  function initThemes() {
    const grid = $("theme-grid");
    for (const theme of THEMES) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "theme-btn" + (theme.id === activeThemeId ? " active" : "");
      btn.dataset.id = theme.id;
      btn.innerHTML = `
        <span class="theme-swatches">
          <span style="background:${theme.bg}"></span>
          <span style="background:${theme.ocean}"></span>
          <span style="background:${theme.land}"></span>
        </span>
        <span>${theme.name}</span>
      `;
      btn.addEventListener("click", () => applyTheme(theme));
      grid.appendChild(btn);
    }
  }

  /**
   * Pan & zoom interactions on the stage.
   */
  function updateTransform() {
    $("svg-host").style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
    $("btn-zoom-reset").textContent = `${Math.round(zoom * 100)}%`;
  }

  function initPanZoomAndTooltip() {
    const wrap = $("canvas-wrap");
    const tooltip = $("tooltip");

    wrap.addEventListener("wheel", e => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
      zoom = Math.max(0.4, Math.min(8, zoom * factor));
      updateTransform();
    }, { passive: false });

    wrap.addEventListener("mousedown", e => {
      if (e.button !== 0) return;
      isDragging = true;
      dragStartX = e.clientX - panX;
      dragStartY = e.clientY - panY;
      wrap.classList.add("dragging");
    });

    window.addEventListener("mousemove", e => {
      if (isDragging) {
        panX = e.clientX - dragStartX;
        panY = e.clientY - dragStartY;
        updateTransform();
        tooltip.classList.add("hidden");
        return;
      }

      const target = e.target;
      if (target && target.classList && target.classList.contains("country-path") && lastRenderData) {
        const idx = parseInt(target.getAttribute("data-idx"), 10);
        const c = lastRenderData.countries[idx];
        if (c) {
          let html = `<div class="tt-name">${escapeXml(c.name)}</div>`;
          html += `<div class="tt-meta">Placed on loop ${c.assignedLoop}</div>`;
          if (c.protrudes && c.cutoutLoops.length) {
            html += `<div class="tt-badge">Cut out of loop ${c.cutoutLoops.join(", ")}</div>`;
          }
          tooltip.innerHTML = html;
          tooltip.style.left = `${e.clientX + 14}px`;
          tooltip.style.top = `${e.clientY + 14}px`;
          tooltip.classList.remove("hidden");
          return;
        }
      }
      tooltip.classList.add("hidden");
    });

    window.addEventListener("mouseup", () => {
      isDragging = false;
      wrap.classList.remove("dragging");
    });

    $("btn-zoom-in").addEventListener("click", () => {
      zoom = Math.min(8, zoom * 1.25);
      updateTransform();
    });
    $("btn-zoom-out").addEventListener("click", () => {
      zoom = Math.max(0.4, zoom / 1.25);
      updateTransform();
    });
    $("btn-zoom-reset").addEventListener("click", () => {
      zoom = 1;
      panX = 0;
      panY = 0;
      updateTransform();
    });
  }

  /**
   * Bind all UI controls.
   */
  function initControls() {
    const syncReadouts = () => {
      $("loops-val").textContent = parseFloat($("loops").value).toFixed(1);
      const cs = Math.round(parseFloat($("curvature-scale").value) * 100);
      $("curvature-scale-val").textContent = cs === 100 ? "100% (Exact)" : `${cs}%`;
      $("pole-lat-val").textContent = `${$("pole-lat").value}°N`;
      const plon = parseInt($("pole-lon").value, 10);
      $("pole-lon-val").textContent = plon === 0 ? "0°" : `${Math.abs(plon)}°${plon > 0 ? "E" : "W"}`;
      $("central-lon-val").textContent = `${$("central-lon").value}°`;
      $("rotation-val").textContent = `${$("rotation").value}°`;
      $("map-scale-val").textContent = `${Math.round(parseFloat($("map-scale").value) * 100)}%`;
      $("border-width-val").textContent = `${parseFloat($("border-width").value).toFixed(2)} px`;
      $("graticule-width-val").textContent = `${parseFloat($("graticule-width").value).toFixed(2)} px`;
      $("label-scale-val").textContent = `${Math.round(parseFloat($("label-scale").value) * 100)}%`;
      $("star-density-val").textContent = `${Math.round(parseFloat($("star-density").value) * 100)}%`;
    };

    const LAYOUT_PRESETS = {
      landscape: {
        loops: 3,
        invertSlope: true,
        polePreset: "geographic",
        poleLat: 90,
        poleLon: 0,
        centralLon: 90,
        rotation: 32,
        mapScale: 1.1,
        exportSize: "7200x3600"
      },
      portrait: {
        loops: 2,
        invertSlope: false,
        polePreset: "ocean-1",
        poleLat: 10,
        poleLon: -120,
        centralLon: -125,
        rotation: 80,
        mapScale: 1.1,
        exportSize: "2400x3600"
      }
    };

    const POLE_PRESETS = {
      geographic: { poleLat: 90, poleLon: 0, centralLon: 90, invertSlope: true },
      "ocean-1": { poleLat: 10, poleLon: -120, centralLon: -125, invertSlope: false },
      "ocean-2": { poleLat: 15, poleLon: 70, centralLon: -60, invertSlope: true }
    };

    const layoutBtns = document.querySelectorAll("#layout-preset-grid .preset-btn");
    layoutBtns.forEach(btn => {
      btn.addEventListener("click", () => {
        const preset = LAYOUT_PRESETS[btn.dataset.layout];
        if (!preset) return;
        layoutBtns.forEach(b => b.classList.toggle("active", b === btn));
        $("loops").value = preset.loops;
        $("invert-slope").checked = preset.invertSlope;
        $("pole-preset").value = preset.polePreset;
        $("pole-lat").value = preset.poleLat;
        $("pole-lon").value = preset.poleLon;
        $("central-lon").value = preset.centralLon;
        $("rotation").value = preset.rotation;
        $("map-scale").value = preset.mapScale;
        $("export-size").value = preset.exportSize;
        syncReadouts();
        scheduleRender(15);
      });
    });

    $("pole-preset").addEventListener("change", () => {
      const preset = POLE_PRESETS[$("pole-preset").value];
      if (!preset) return;
      $("pole-lat").value = preset.poleLat;
      $("pole-lon").value = preset.poleLon;
      $("central-lon").value = preset.centralLon;
      $("invert-slope").checked = preset.invertSlope;
      syncReadouts();
      scheduleRender(15);
    });

    const rangeIds = ["loops", "curvature-scale", "pole-lat", "pole-lon", "central-lon", "rotation", "map-scale", "border-width", "graticule-width", "label-scale", "star-density"];
    for (const id of rangeIds) {
      $(id).addEventListener("input", () => {
        if (id === "pole-lat" || id === "pole-lon") {
          $("pole-preset").value = parseFloat($("pole-lat").value) >= 90 ? "geographic" : "custom";
        }
        syncReadouts();
        scheduleRender(50);
      });
    }

    const changeIds = [
      "placement-mode", "invert-slope", "resolution",
      "show-country-labels", "show-cities", "city-density", "show-state-borders", "show-lakes", "show-rivers", "show-oceans", "show-compasses", "show-tropics",
      "color-bg", "color-ocean", "color-land", "color-border", "color-graticule", "color-cutout",
      "color-water", "color-label", "color-city",
      "color-by-continent", "color-cont-na", "color-cont-sa", "color-cont-eu", "color-cont-af", "color-cont-as", "color-cont-oc", "color-cont-an",
      "show-stars", "vary-land", "show-graticule", "show-graticule-labels", "graticule-step", "show-strip-edge",
      "show-cutout-outline", "show-antarctica", "show-title", "export-size"
    ];
    for (const id of changeIds) {
      $(id).addEventListener("input", () => scheduleRender(25));
      $(id).addEventListener("change", () => scheduleRender(15));
    }

    $("poster-title").addEventListener("input", () => scheduleRender(80));
    $("poster-subtitle").addEventListener("input", () => scheduleRender(80));
    $("btn-export").addEventListener("click", exportSvg);

    syncReadouts();
  }

  // Boot
  initThemes();
  initControls();
  initPanZoomAndTooltip();
  renderMap();
})();
