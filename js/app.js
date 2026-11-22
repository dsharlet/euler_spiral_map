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
      ocean: "#cad8e3",
      land: "#c97b52",
      border: "#3d352e",
      graticule: "#6e8699",
      cutout: "#8c7a6b",
      water: "#5a87a8",
      label: "#241e18",
      city: "#1e1a16",
      titleColor: "#2c241d"
    },
    {
      id: "midnight-gold",
      name: "Midnight Gold",
      bg: "#0f141e",
      ocean: "#1a2538",
      land: "#d6ad60",
      border: "#0f141e",
      graticule: "#3c4f70",
      cutout: "#9c7e44",
      water: "#33527a",
      label: "#f5e6c4",
      city: "#fff6e0",
      titleColor: "#e6cfa0"
    },
    {
      id: "blueprint",
      name: "Blueprint",
      bg: "#163554",
      ocean: "#1e4770",
      land: "#eef5fb",
      border: "#163554",
      graticule: "#5c8bb8",
      cutout: "#89b4db",
      water: "#4c80b3",
      label: "#102840",
      city: "#163554",
      titleColor: "#eef5fb"
    },
    {
      id: "terracotta",
      name: "Terracotta",
      bg: "#efe6d8",
      ocean: "#dfcfb8",
      land: "#b8543a",
      border: "#5c2a1d",
      graticule: "#a8947a",
      cutout: "#8a5a44",
      water: "#738c8c",
      label: "#2b1610",
      city: "#2b1610",
      titleColor: "#422217"
    },
    {
      id: "nordic-sage",
      name: "Nordic Sage",
      bg: "#f2f4f0",
      ocean: "#d5e0db",
      land: "#5c7a6b",
      border: "#2a3b32",
      graticule: "#8fa69b",
      cutout: "#6e8278",
      water: "#6e9aa3",
      label: "#1a2620",
      city: "#16211b",
      titleColor: "#24332b"
    },
    {
      id: "monochrome",
      name: "Ink & Paper",
      bg: "#ffffff",
      ocean: "#e6e8ec",
      land: "#22252a",
      border: "#ffffff",
      graticule: "#a3aab5",
      cutout: "#555c66",
      water: "#6d7480",
      label: "#f2f4f7",
      city: "#ffffff",
      titleColor: "#181a1e"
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
      centralLon: parseFloat($("central-lon").value),
      rotation: parseFloat($("rotation").value),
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
      varyLand: $("vary-land").checked,
      showCountryLabels: $("show-country-labels").checked,
      showCities: $("show-cities").checked,
      cityDensity: parseInt($("city-density").value, 10),
      showLakes: $("show-lakes").checked,
      showRivers: $("show-rivers").checked,
      showOceans: $("show-oceans").checked,
      showTropics: $("show-tropics").checked,
      labelScale: parseFloat($("label-scale").value),
      showGraticule: $("show-graticule").checked,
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
   * Subtle tonal variation around a base hex color for MAPCOLOR7 (1..7).
   */
  function varyHexColor(hex, index) {
    const clean = hex.replace("#", "");
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    // Gentle lightness offsets from -11% to +11%
    const offsets = [-22, -12, -4, 4, 12, 20, -16];
    const delta = offsets[(index - 1) % offsets.length] || 0;
    const clampByte = v => Math.max(0, Math.min(255, Math.round(v)));
    const nr = clampByte(r + delta);
    const ng = clampByte(g + delta * 0.92);
    const nb = clampByte(b + delta * 0.85);
    return `#${nr.toString(16).padStart(2, "0")}${ng.toString(16).padStart(2, "0")}${nb.toString(16).padStart(2, "0")}`;
  }

  /**
   * Pick a high-contrast title color based on background luminance.
   */
  function getTitleColor(bgHex) {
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
   * Build the complete standalone SVG markup (used for both live preview and SVG export!).
   */
  function buildSvgMarkup(state, renderData, options = {}) {
    const { width, height, interactive } = options;
    const {
      bounds,
      oceanPoly,
      graticule,
      specialParallels,
      countries,
      cutouts,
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
    const scale = Math.min(availW / bounds.width, availH / bounds.height);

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
    const borderW = (state.borderWidth * unitScale).toFixed(2);
    const gratW = (0.45 * unitScale).toFixed(2);
    const gratStrongW = (0.85 * unitScale).toFixed(2);
    const tropicW = (0.65 * unitScale).toFixed(2);
    const tropicDash = `${(4.5 * unitScale).toFixed(1)},${(3.2 * unitScale).toFixed(1)}`;
    const stripEdgeW = (0.85 * unitScale).toFixed(2);
    const cutoutW = (0.65 * unitScale).toFixed(2);
    const cutoutDash = `${(3.2 * unitScale).toFixed(1)},${(2.4 * unitScale).toFixed(1)}`;
    const riverW = (0.75 * unitScale).toFixed(2);
    const lakeStrokeW = (0.45 * unitScale).toFixed(2);
    const haloW = (2.2 * lblScale).toFixed(2);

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
      const d = ringsToPathD(c.rings, mapPt, true);
      if (d) cutoutPaths.push({ d, countryName: c.countryName, fromLoop: c.fromLoop, onLoop: c.onLoop });
    }

    const maskId = "strip-cutout-mask";
    const clipId = "ocean-strip-clip";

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

    const lines = [];
    lines.push(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`
    );
    lines.push("  <defs>");
    lines.push(`    <clipPath id="${clipId}">`);
    lines.push(`      <path d="${oceanPathD}" />`);
    lines.push("    </clipPath>");

    // Mask: white = visible strip, black = space occupied by a country placed on another loop!
    lines.push(`    <mask id="${maskId}">`);
    lines.push(`      <rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff" />`);
    for (const cp of cutoutPaths) {
      lines.push(`      <path d="${cp.d}" fill="#000000" fill-rule="evenodd" />`);
    }
    lines.push("    </mask>");
    lines.push("  </defs>");

    // Layer 1: Background Paper
    lines.push(`  <g id="background">`);
    lines.push(`    <rect x="0" y="0" width="${width}" height="${height}" fill="${state.bg}" />`);
    lines.push(`  </g>`);

    // Layer 2: Ocean Strip + Graticules + Special Parallels + Ocean Names (masked by cutouts!)
    lines.push(`  <g id="ocean-strip" mask="url(#${maskId})">`);
    lines.push(`    <path d="${oceanPathD}" fill="${state.ocean}" />`);

    if (state.showGraticule && graticule.length) {
      lines.push(`    <g id="graticule" clip-path="url(#${clipId})" fill="none" stroke="${state.graticule}" stroke-linecap="round">`);
      const normalParts = [];
      const strongParts = [];
      for (const gLine of graticule) {
        const d = ringsToPathD([gLine.pts], mapPt, false);
        if (!d) continue;
        if (gLine.kind === "equator" || gLine.kind === "prime") {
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
      lines.push("    </g>");
    }

    if (state.showTropics && specialParallels && specialParallels.length) {
      const spParts = [];
      for (const sp of specialParallels) {
        const d = ringsToPathD([sp.pts], mapPt, false);
        if (d) spParts.push(d);
      }
      if (spParts.length) {
        lines.push(
          `    <g id="special-parallels" clip-path="url(#${clipId})" fill="none" stroke="${state.graticule}" stroke-width="${tropicW}" stroke-dasharray="${tropicDash}" stroke-opacity="0.72">`
        );
        lines.push(`      <path d="${spParts.join("")}" />`);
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
        const fontSize = (m.isOcean ? 9.5 : 6.8) * lblScale;
        const tracking = (m.isOcean ? 2.4 : 0.7) * lblScale;
        const estW = m.name.length * (fontSize * 0.62 + tracking * 0.8);
        const estH = fontSize * 1.25;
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
          `      <text x="${mx.toFixed(1)}" y="${my.toFixed(1)}" transform="rotate(${m.angle.toFixed(1)},${mx.toFixed(1)},${my.toFixed(1)})" font-size="${fontSize.toFixed(1)}" letter-spacing="${tracking.toFixed(1)}" opacity="${op}">${escapeXml(m.name)}</text>`
        );
      }
      lines.push("    </g>");
    }

    if (state.showStripEdge) {
      lines.push(`    <path d="${oceanPathD}" fill="none" stroke="${state.graticule}" stroke-width="${stripEdgeW}" stroke-opacity="0.7" />`);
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
    for (let i = 0; i < countries.length; i++) {
      const c = countries[i];
      if (!state.showAntarctica && (c.name === "Antarctica" || c.iso === "ATA")) continue;
      const d = ringsToPathD(c.rings, mapPt, true);
      if (!d) continue;
      const fill = state.varyLand ? varyHexColor(state.land, c.mapColor) : state.land;
      if (interactive) {
        const extra = ` class="country-path" data-idx="${i}"`;
        lines.push(`    <path${extra} d="${d}" fill="${fill}" fill-rule="evenodd" />`);
      } else {
        lines.push(`    <path id="country-${escapeXml(c.iso || String(i))}" data-name="${escapeXml(c.name)}" d="${d}" fill="${fill}" fill-rule="evenodd" />`);
      }
    }
    lines.push("  </g>");

    // Layer 5: Major Rivers
    if (state.showRivers && rivers && rivers.length) {
      const riverParts = [];
      for (const r of rivers) {
        const d = ringsToPathD(r.lines, mapPt, false);
        if (d) riverParts.push(d);
      }
      if (riverParts.length) {
        lines.push(
          `  <g id="rivers" fill="none" stroke="${state.water}" stroke-width="${riverW}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.88">`
        );
        lines.push(`    <path d="${riverParts.join("")}" />`);
        lines.push("  </g>");
      }
    }

    // Layer 6: Large Lakes
    if (state.showLakes && lakes && lakes.length) {
      const lakeParts = [];
      for (const lk of lakes) {
        const d = ringsToPathD(lk.rings, mapPt, true);
        if (d) lakeParts.push(d);
      }
      if (lakeParts.length) {
        lines.push(
          `  <g id="lakes" fill="${state.ocean}" stroke="${state.water}" stroke-width="${lakeStrokeW}" stroke-linejoin="round">`
        );
        lines.push(`    <path d="${lakeParts.join("")}" fill-rule="evenodd" />`);
        lines.push("  </g>");
      }
    }

    // Layer 7: Country Labels (priority by geographic area & labelrank, collision-avoided)
    if (state.showCountryLabels) {
      const sortedCountries = countries
        .filter(c => state.showAntarctica || (c.name !== "Antarctica" && c.iso !== "ATA"))
        .slice()
        .sort((a, b) => (b.areaScore || 0) - (a.areaScore || 0));

      lines.push(
        `  <g id="country-labels" text-anchor="middle" dominant-baseline="central" fill="${state.label}" stroke="${labelHalo}" stroke-width="${haloW}" stroke-linejoin="round" stroke-opacity="0.6" paint-order="stroke" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif" font-weight="600">`
      );
      for (const c of sortedCountries) {
        if (!c.labelXY) continue;
        const [lx, ly] = mapPt(c.labelXY[0], c.labelXY[1]);
        const isBig = c.areaScore > 120;
        const isMed = c.areaScore > 25;
        const fontSize = (isBig ? 8.0 : isMed ? 6.4 : 5.2) * lblScale;
        const tracking = (isBig ? 1.5 : 0.6) * lblScale;
        const text = (c.labelName || c.name).toUpperCase();
        const estW = text.length * (fontSize * 0.58 + tracking * 0.7);
        const estH = fontSize * 1.15;
        if (!tryPlaceBox(lx, ly, estW, estH, 2.2 * unitScale)) continue;
        lines.push(
          `    <text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" transform="rotate(${c.labelAngle.toFixed(1)},${lx.toFixed(1)},${ly.toFixed(1)})" font-size="${fontSize.toFixed(1)}" letter-spacing="${tracking.toFixed(1)}">${escapeXml(text)}</text>`
        );
      }
      lines.push("  </g>");
    }

    // Layer 8 & 9: Large Cities (markers + collision-avoided labels)
    if (state.showCities && cities && cities.length) {
      const dotR = (1.6 * unitScale).toFixed(2);
      const capOuterR = (2.4 * unitScale).toFixed(2);
      const capInnerR = (0.9 * unitScale).toFixed(2);
      const capStrokeW = (0.75 * unitScale).toFixed(2);
      const cityFontSize = (5.4 * lblScale).toFixed(1);
      const cityOffset = 4.2 * unitScale;

      const markerLines = [];
      const labelLines = [];

      for (const ct of cities) {
        const [cxPt, cyPt] = mapPt(ct.xy[0], ct.xy[1]);
        if (ct.isCapital) {
          markerLines.push(
            `    <circle cx="${cxPt.toFixed(1)}" cy="${cyPt.toFixed(1)}" r="${capOuterR}" fill="${labelHalo}" stroke="${state.city}" stroke-width="${capStrokeW}" />`
          );
          markerLines.push(
            `    <circle cx="${cxPt.toFixed(1)}" cy="${cyPt.toFixed(1)}" r="${capInnerR}" fill="${state.city}" />`
          );
        } else {
          markerLines.push(
            `    <circle cx="${cxPt.toFixed(1)}" cy="${cyPt.toFixed(1)}" r="${dotR}" fill="${state.city}" stroke="${labelHalo}" stroke-width="${(0.5 * unitScale).toFixed(2)}" />`
          );
        }

        // Try placing city label just to the right along the local tangent
        const rad = (ct.angle * Math.PI) / 180;
        const estW = ct.name.length * (5.4 * lblScale * 0.56);
        const estH = 5.4 * lblScale * 1.15;
        const tx = cxPt + Math.cos(rad) * (cityOffset + estW * 0.5);
        const ty = cyPt + Math.sin(rad) * (cityOffset + estW * 0.5);

        if (tryPlaceBox(tx, ty, estW, estH, 1.5 * unitScale)) {
          const sx = cxPt + Math.cos(rad) * cityOffset;
          const sy = cyPt + Math.sin(rad) * cityOffset;
          labelLines.push(
            `    <text x="${sx.toFixed(1)}" y="${sy.toFixed(1)}" transform="rotate(${ct.angle.toFixed(1)},${sx.toFixed(1)},${sy.toFixed(1)})" font-size="${cityFontSize}">${escapeXml(ct.name)}</text>`
          );
        }
      }

      lines.push(`  <g id="cities">`);
      lines.push(...markerLines);
      lines.push("  </g>");

      if (labelLines.length) {
        lines.push(
          `  <g id="city-labels" text-anchor="start" dominant-baseline="central" fill="${state.label}" stroke="${labelHalo}" stroke-width="${(1.8 * lblScale).toFixed(2)}" stroke-linejoin="round" stroke-opacity="0.72" paint-order="stroke" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif" font-weight="400">`
        );
        lines.push(...labelLines);
        lines.push("  </g>");
      }
    }

    // Layer 10: Optional Poster Title Block
    if (state.showTitle && (state.posterTitle || state.posterSubtitle)) {
      const titleColor = getTitleColor(state.bg);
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

    try {
      const tasks = [
        loadGeoJSON(`data/ne_${state.resolution}_admin_0_countries.geojson`, `Natural Earth 1:${state.resolution}`)
          .then(d => { currentGeoJSON = d; })
      ];
      if (state.showLakes) {
        tasks.push(loadGeoJSON("data/ne_50m_lakes.geojson").then(d => { lakesGeo = d; }));
      }
      if (state.showRivers) {
        tasks.push(loadGeoJSON("data/ne_50m_rivers_lake_centerlines.geojson").then(d => { riversGeo = d; }));
      }
      if (state.showCities) {
        tasks.push(loadGeoJSON("data/ne_110m_populated_places_simple.geojson").then(d => { citiesGeo = d; }));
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
    const { countries, cutouts, countryByCode, lookupCountryAt } = proj.projectCountries(currentGeoJSON);
    const maxWaterRank = state.resolution === "50m" ? 5 : 3;
    const lakes = state.showLakes ? proj.projectLakes(lakesGeo, lookupCountryAt, maxWaterRank) : [];
    const rivers = state.showRivers ? proj.projectRivers(riversGeo, lookupCountryAt, maxWaterRank + 1) : [];
    const cities = state.showCities ? proj.projectCities(citiesGeo, countryByCode, state.cityDensity) : [];
    const marineLabels = state.showOceans ? proj.projectMarineLabels(marineGeo) : [];
    const bounds = proj.computeBounds(oceanPoly, countries);
    const elapsed = (performance.now() - t0).toFixed(0);

    lastRenderData = {
      bounds,
      oceanPoly,
      graticule,
      specialParallels,
      countries,
      cutouts,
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
   */
  function exportSvg() {
    if (!lastRenderData) return;
    const state = getState();
    const svgText = buildSvgMarkup(state, lastRenderData, {
      width: state.exportWidth,
      height: state.exportHeight,
      interactive: false
    });

    const blob = new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + svgText], {
      type: "image/svg+xml;charset=utf-8"
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `euler-spiral-map-${state.loops}loops.svg`;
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
      $("central-lon-val").textContent = `${$("central-lon").value}°`;
      $("rotation-val").textContent = `${$("rotation").value}°`;
      $("border-width-val").textContent = `${parseFloat($("border-width").value).toFixed(1)} px`;
      $("label-scale-val").textContent = `${Math.round(parseFloat($("label-scale").value) * 100)}%`;
    };

    const rangeIds = ["loops", "curvature-scale", "central-lon", "rotation", "border-width", "label-scale"];
    for (const id of rangeIds) {
      $(id).addEventListener("input", () => {
        syncReadouts();
        scheduleRender(50);
      });
    }

    const changeIds = [
      "placement-mode", "invert-slope", "resolution",
      "show-country-labels", "show-cities", "city-density", "show-lakes", "show-rivers", "show-oceans", "show-tropics",
      "color-bg", "color-ocean", "color-land", "color-border", "color-graticule", "color-cutout",
      "color-water", "color-label", "color-city",
      "vary-land", "show-graticule", "graticule-step", "show-strip-edge",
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
