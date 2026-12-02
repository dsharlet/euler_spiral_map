/**
 * Distortion-Free Isometric Euler Spiral Strip Map Projection Engine
 *
 * Peels the unit sphere into an L-loop continuous strip and lays it flat in 2D
 * using exact Fermi / geodesic normal coordinates around the isometric unrolled
 * spherical helix. Scale is 1:1 along the entire centerline (0% distortion) and
 * approaches 0% everywhere as the number of loops increases.
 *
 * Each country is assigned intact to the single loop covering its majority area
 * (or centroid). Countries that cross a strip boundary protrude intact beyond
 * their assigned strip, while their exact footprint on the adjacent loop(s) is
 * clipped and masked out of the ocean strip and graticule.
 */

(function (global) {
  "use strict";

  const DEG2RAD = Math.PI / 180;
  const HALF_PI = Math.PI * 0.5;
  const TWO_PI = Math.PI * 2;

  function wrapRad(a) {
    let r = (a + Math.PI) % TWO_PI;
    if (r < 0) r += TWO_PI;
    return r - Math.PI;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function createProjection(params) {
    const loops = Math.max(1.5, Number(params.loops) || 5);
    const halfL = loops * 0.5;
    const slopeSign = params.invertSlope ? -1 : 1;
    const absWPhi = Math.PI / loops;
    const wPhi = slopeSign * absWPhi;
    const wLam = TWO_PI;
    const curvatureScale = clamp(Number(params.curvatureScale) || 1.0, 0.7, 1.0);
    const centralLonRad = (Number(params.centralLon) || 0) * DEG2RAD;
    const poleLatDeg = params.poleLat !== undefined ? clamp(Number(params.poleLat), 0, 90) : 90;
    const poleLonDeg = Number(params.poleLon) || 0;
    const isOblique = poleLatDeg < 89.99;
    const placementMode = params.placementMode || "area"; // "area" | "centroid"
    const rotationRad = (Number(params.rotation) || 0) * DEG2RAD;

    // Build orthonormal oblique basis (e1, e2, e3) mapping world -> oblique spiral frame
    let e1x = 1, e1y = 0, e1z = 0;
    let e2x = 0, e2y = 1, e2z = 0;
    let e3x = 0, e3y = 0, e3z = 1;
    if (isOblique) {
      const pl = poleLatDeg * DEG2RAD;
      const plo = poleLonDeg * DEG2RAD;
      e3x = Math.cos(pl) * Math.cos(plo);
      e3y = Math.cos(pl) * Math.sin(plo);
      e3z = Math.sin(pl);
      // e1 = normalize((0, 0, 1) x e3) = normalize((-e3y, e3x, 0))
      const len1 = Math.hypot(e3x, e3y) || 1;
      e1x = -e3y / len1;
      e1y = e3x / len1;
      e1z = 0;
      // e2 = e3 x e1
      e2x = e3y * e1z - e3z * e1y;
      e2y = e3z * e1x - e3x * e1z;
      e2z = e3x * e1y - e3y * e1x;
    }

    /**
     * Transform geographic (lonRad, latRad) into the oblique spiral frame (lonObl, latObl).
     */
    function worldToObliqueRad(lonRad, latRad) {
      if (!isOblique) return [lonRad, latRad];
      const cl = Math.cos(latRad);
      const wx = cl * Math.cos(lonRad);
      const wy = cl * Math.sin(lonRad);
      const wz = Math.sin(latRad);
      const qx = e1x * wx + e1y * wy + e1z * wz;
      const qy = e2x * wx + e2y * wy + e2z * wz;
      const qz = clamp(e3x * wx + e3y * wy + e3z * wz, -1, 1);
      return [Math.atan2(qy, qx), Math.asin(qz)];
    }

    /**
     * Transform a GeoJSON ring [lonDeg, latDeg][] into oblique-frame [lonDeg, latDeg][],
     * stripping Antarctica's artificial -90 deg equirectangular slit first.
     */
    function ringToObliqueDeg(coords, stripSouthPole = false) {
      const out = [];
      for (let i = 0; i < coords.length; i++) {
        if (stripSouthPole && coords[i][1] <= -89.8) continue;
        if (!isOblique) {
          out.push(coords[i]);
        } else {
          const [lo, la] = worldToObliqueRad(coords[i][0] * DEG2RAD, coords[i][1] * DEG2RAD);
          out.push([(lo * 180) / Math.PI, (la * 180) / Math.PI]);
        }
      }
      return out;
    }

    const cosRot = Math.cos(rotationRad);
    const sinRot = Math.sin(rotationRad);

    const spiral = global.EulerSpiral.buildIsometricSpiral(loops, curvatureScale, slopeSign, 2400);

    /**
     * Exact 2D logarithmic-map projection of 3D unit-sphere point (qx, qy, qz)
     * into the local tangent frame of the spherical helix at parameter u.
     *
     * When u is the exact orthogonal foot (q . T_sph = 0), dTan = 0 and this
     * reduces to pure Fermi normal coordinates. When u reaches a polar endpoint
     * (+/- halfL), preserving dTan seamlessly transitions into an exact isometric
     * azimuthal equidistant polar cap with zero flattening or seam artifacts.
     */
    function projectPointAtU(qx, qy, qz, u) {
      const phi = wPhi * u;
      const lam = wLam * u;
      const cp = Math.cos(phi);
      const sp = Math.sin(phi);
      const cl = Math.cos(lam);
      const sl = Math.sin(lam);

      const px = cp * cl;
      const py = cp * sl;
      const pz = sp;

      const dpx = -wPhi * sp * cl - wLam * cp * sl;
      const dpy = -wPhi * sp * sl + wLam * cp * cl;
      const dpz = wPhi * cp;
      const vs = Math.hypot(dpx, dpy, dpz) || 1;
      const tx = dpx / vs;
      const ty = dpy / vs;
      const tz = dpz / vs;

      // Unit normal on sphere N_sph = p x T_sph (points northward across the strip)
      const nx = py * tz - pz * ty;
      const ny = pz * tx - px * tz;
      const nz = px * ty - py * tx;

      const dotP = qx * px + qy * py + qz * pz;
      const dotT = qx * tx + qy * ty + qz * tz;
      const dotN = qx * nx + qy * ny + qz * nz;

      const r = Math.hypot(dotT, dotN);
      const rho = Math.atan2(r, dotP);
      const s = r > 1e-12 ? rho / r : 0;
      const dTan = dotT * s;
      const dPerp = dotN * s;

      const frame = spiral.sample(u);
      const mx = frame.x + dTan * frame.tx + dPerp * frame.nx;
      const my = frame.y + dTan * frame.ty + dPerp * frame.ny;

      const rx = mx * cosRot - my * sinRot;
      const ry = mx * sinRot + my * cosRot;
      // Flip Y for SVG coordinates (Y increases downward)
      return [rx, -ry];
    }

    const GOLDEN_INV = 0.6180339887498949;

    function smoothstep(edge0, edge1, x) {
      const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
      return t * t * (3 - 2 * t);
    }

    /**
     * Exact isometric projection of a spherical point (lonRad, latRad)
     * onto the unrolled strip near initial loop parameter uInit.
     *
     * Uses smooth golden-section maximization of q . p(u) in a tight window
     * around uInit (eliminating Newton basin jumps near the poles). When a
     * country protrudes far outside its strip (|v| > 1) and uAnchor is given,
     * smoothly blends u toward uAnchor so polar islands stay well-proportioned.
     */
    function projectNearU(lonRad, latRad, uInit, uAnchor = null) {
      const dlon = lonRad - centralLonRad;
      const cLat = Math.cos(latRad);
      const qx = cLat * Math.cos(dlon);
      const qy = cLat * Math.sin(dlon);
      const qz = Math.sin(latRad);

      let a = Math.max(-halfL, uInit - 0.08);
      let b = Math.min(halfL, uInit + 0.08);
      let uOpt;

      if (b <= a + 1e-9) {
        uOpt = clamp(uInit, -halfL, halfL);
      } else {
        const score = uVal => {
          const phi = wPhi * uVal;
          const lam = wLam * uVal;
          const cp = Math.cos(phi);
          return qx * cp * Math.cos(lam) + qy * cp * Math.sin(lam) + qz * Math.sin(phi);
        };
        let c = b - GOLDEN_INV * (b - a);
        let d = a + GOLDEN_INV * (b - a);
        let fc = score(c);
        let fd = score(d);
        for (let iter = 0; iter < 12; iter++) {
          if (fc > fd) {
            b = d;
            d = c;
            fd = fc;
            c = b - GOLDEN_INV * (b - a);
            fc = score(c);
          } else {
            a = c;
            c = d;
            fc = fd;
            d = a + GOLDEN_INV * (b - a);
            fd = score(d);
          }
        }
        uOpt = 0.5 * (a + b);
      }

      let uFinal = uOpt;
      if (uAnchor !== null) {
        const v = (2.0 * latRad) / absWPhi - 2.0 * slopeSign * uInit;
        const absV = Math.abs(v);
        if (absV > 1.0) {
          const blend = smoothstep(1.0, 2.2, absV);
          uFinal = clamp((1.0 - blend) * uOpt + blend * uAnchor, -halfL, halfL);
        }
      }

      return projectPointAtU(qx, qy, qz, uFinal);
    }

    /**
     * Project a point directly onto the South Pole (-halfL) or North Pole (+halfL)
     * isometric azimuthal equidistant polar cap attached seamlessly to the spiral tip.
     */
    function projectOnPolarCap(lonRad, latRad, poleU) {
      const dlon = lonRad - centralLonRad;
      const cLat = Math.cos(latRad);
      const qx = cLat * Math.cos(dlon);
      const qy = cLat * Math.sin(dlon);
      const qz = Math.sin(latRad);
      return projectPointAtU(qx, qy, qz, poleU);
    }

    /**
     * Project (lonRad, latRad) on assigned loop k (with optional country uAnchor).
     */
    function lonLatToXY(lonRad, latRad, k, uAnchor = null) {
      const uInit = k + (lonRad - centralLonRad) / TWO_PI;
      return projectNearU(lonRad, latRad, uInit, uAnchor);
    }

    /**
     * Strip-index coordinates (uMer, v) for exact strip-boundary clipping:
     *   v in [-1, +1]  <=>  point lies inside loop k's spherical strip
     *   slopeSign * uMer + 0.5 * v in [-L/2, +L/2]  <=>  lat in [-pi/2, +pi/2]
     */
    function lonLatToUV(lonRad, latRad, k) {
      const uMer = k + (lonRad - centralLonRad) / TWO_PI;
      const v = (2.0 * latRad) / absWPhi - 2.0 * slopeSign * uMer;
      return [uMer, v];
    }

    function uvToLonLat(uMer, v, k) {
      const lonRad = centralLonRad + (uMer - k) * TWO_PI;
      const latRad = clamp(wPhi * uMer + 0.5 * absWPhi * v, -HALF_PI, HALF_PI);
      return [lonRad, latRad];
    }

    function nominalLoop(lonRad, latRad) {
      const dLon = wrapRad(lonRad - centralLonRad);
      const uPhi = latRad / wPhi;
      return Math.round(uPhi - dLon / TWO_PI);
    }

    /**
     * Generate the exact closed ocean strip polygon by projecting the exact spherical
     * strip boundaries v = +1 (phiC + pi/(2L)) and v = -1 (phiC - pi/(2L)) through
     * projectNearU. Every point on the sphere lies in exactly one turn of the strip
     * with zero mid-latitude or polar ocean gaps, so protruding land and cutouts match 1:1.
     */
    function buildOceanStripPolygon() {
      // Extend u by 0.5 turns past +/-halfL so the outer edge (v = +/-1) spirals
      // smoothly all the way into both poles (width -> 0) with zero hard radial edge
      // and zero missing polar ocean wedge.
      const uMin = -halfL - 0.5;
      const uSpan = loops + 1.0;
      const steps = Math.max(600, Math.ceil(uSpan * 220));
      const northPoleU = slopeSign * halfL;
      const southPoleU = -slopeSign * halfL;
      const northEdge = [];
      const southEdge = [];

      const projectEdgePt = (lonRad, lat, u) => {
        if (lat >= HALF_PI - 1e-6) {
          return projectOnPolarCap(lonRad, HALF_PI, northPoleU);
        }
        if (lat <= -HALF_PI + 1e-6) {
          return projectOnPolarCap(lonRad, -HALF_PI, southPoleU);
        }
        if (lat > 75 * DEG2RAD) {
          const t = smoothstep(75 * DEG2RAD, HALF_PI, lat);
          const uBlend = (1 - t) * clamp(u, -halfL, halfL) + t * northPoleU;
          return projectNearU(lonRad, lat, uBlend);
        }
        if (lat < -75 * DEG2RAD) {
          const t = smoothstep(75 * DEG2RAD, HALF_PI, -lat);
          const uBlend = (1 - t) * clamp(u, -halfL, halfL) + t * southPoleU;
          return projectNearU(lonRad, lat, uBlend);
        }
        return projectNearU(lonRad, lat, u);
      };

      for (let i = 0; i <= steps; i++) {
        const u = uMin + (uSpan * i) / steps;
        const phiC = wPhi * u;
        const lonRad = centralLonRad + wLam * u;
        const latN = clamp(phiC + 0.5 * absWPhi, -HALF_PI, HALF_PI);
        const latS = clamp(phiC - 0.5 * absWPhi, -HALF_PI, HALF_PI);
        northEdge.push(projectEdgePt(lonRad, latN, u));
        southEdge.push(projectEdgePt(lonRad, latS, u));
      }
      southEdge.reverse();
      return northEdge.concat(southEdge);
    }

    /**
     * Compute bounding box across both the ocean strip and all projected countries
     * so protruding countries are never clipped by the SVG viewport.
     */
    function computeBounds(oceanPoly, countries) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      const feed = pt => {
        if (pt[0] < minX) minX = pt[0];
        if (pt[0] > maxX) maxX = pt[0];
        if (pt[1] < minY) minY = pt[1];
        if (pt[1] > maxY) maxY = pt[1];
      };
      for (const pt of oceanPoly) feed(pt);
      if (countries) {
        for (const c of countries) {
          for (const ring of c.rings) {
            for (const pt of ring) feed(pt);
          }
        }
      }
      return { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY };
    }

    /**
     * Helper for oblique graticules: trace a geographic curve [lonRad, latRad][]
     * and split it cleanly whenever its nominal oblique loop changes.
     */
    function traceObliqueCurve(geoPts, kind, deg, label) {
      const out = [];
      let curPts = [];
      for (let i = 0; i < geoPts.length; i++) {
        const [lo, la] = worldToObliqueRad(geoPts[i][0], geoPts[i][1]);
        const dLon = wrapRad(lo - centralLonRad);
        const k = nominalLoop(centralLonRad + dLon, la);
        const uMer = k + dLon / TWO_PI;
        if (uMer < -halfL - 0.5 || uMer > halfL + 0.5) {
          if (curPts.length >= 2) out.push({ pts: curPts, kind, deg, label });
          curPts = [];
          continue;
        }
        const xy = Math.abs(uMer) >= halfL
          ? projectOnPolarCap(centralLonRad + dLon, la, uMer > 0 ? halfL : -halfL)
          : lonLatToXY(centralLonRad + dLon, la, k);
        if (curPts.length > 0) {
          const prev = curPts[curPts.length - 1];
          // Consecutive 2.5 deg samples are <= 0.044 rad apart; split on any larger jump
          // so crossing a loop boundary near a polar cap never draws a stray chord.
          if (Math.hypot(xy[0] - prev[0], xy[1] - prev[1]) > 0.09) {
            if (curPts.length >= 2) out.push({ pts: curPts, kind, deg, label });
            curPts = [];
          }
        }
        curPts.push(xy);
      }
      if (curPts.length >= 2) out.push({ pts: curPts, kind, deg, label });
      return out;
    }

    /**
     * Generate graticule polylines (parallels & meridians) clipped cleanly to the strip.
     */
    function buildGraticule(stepDeg) {
      const step = Math.max(5, Number(stepDeg) || 30);
      const lines = [];

      if (isOblique) {
        // Geographic parallels
        for (let latDeg = -90 + step; latDeg < 90; latDeg += step) {
          const phi = latDeg * DEG2RAD;
          const geoPts = [];
          for (let lonDeg = -180; lonDeg <= 180; lonDeg += 2.5) {
            geoPts.push([lonDeg * DEG2RAD, phi]);
          }
          const label = latDeg === 0 ? "0°" : `${Math.abs(latDeg)}°${latDeg > 0 ? "N" : "S"}`;
          const kind = latDeg === 0 ? "equator" : "parallel";
          lines.push(...traceObliqueCurve(geoPts, kind, latDeg, label));
        }
        // Geographic meridians
        for (let lonDeg = -180; lonDeg < 180; lonDeg += step) {
          const lam = lonDeg * DEG2RAD;
          const geoPts = [];
          for (let latDeg = -88; latDeg <= 88; latDeg += 2.5) {
            geoPts.push([lam, latDeg * DEG2RAD]);
          }
          const label = lonDeg === 0 ? "0°" : lonDeg === -180 ? "180°" : `${Math.abs(lonDeg)}°${lonDeg > 0 ? "E" : "W"}`;
          const kind = (lonDeg === 0 || lonDeg === -180) ? "prime" : "meridian";
          lines.push(...traceObliqueCurve(geoPts, kind, lonDeg, label));
        }
        return lines;
      }

      // 1. Parallels of latitude: full opacity up to uFadeStart (120W at L=3/cLon=90),
      //    then smoothly fading out over the next 4 graticule lines toward each pole.
      const uFadeStart = halfL + 1 / 12;
      const uFadeSpan = (4 * step) / 360;
      const uFadeEnd = uFadeStart + uFadeSpan;
      const pushParallelRange = (phi, a, b, kind, deg, label, opacity) => {
        if (b - a < 1e-4) return;
        const segs = Math.max(8, Math.ceil((b - a) * 100));
        const pts = [];
        for (let i = 0; i <= segs; i++) {
          const u = a + ((b - a) * i) / segs;
          pts.push(projectNearU(centralLonRad + TWO_PI * u, phi, u));
        }
        lines.push({ pts, kind, deg, label, opacity });
      };

      for (let latDeg = -90 + step; latDeg < 90; latDeg += step) {
        const phi = latDeg * DEG2RAD;
        const uPhi = phi / wPhi;
        const u0 = Math.max(-uFadeEnd, uPhi - 0.54);
        const u1 = Math.min(uFadeEnd, uPhi + 0.54);
        if (u1 - u0 < 1e-4) continue;
        const kind = latDeg === 0 ? "equator" : "parallel";
        const label = latDeg === 0 ? "0°" : `${Math.abs(latDeg)}°${latDeg > 0 ? "N" : "S"}`;

        // Full-opacity interior segment
        const main0 = Math.max(u0, -uFadeStart);
        const main1 = Math.min(u1, uFadeStart);
        if (main1 - main0 >= 1e-4) {
          pushParallelRange(phi, main0, main1, kind, latDeg, label, 1.0);
        }

        // Smooth polar fade tails (8 sub-segments across uFadeSpan)
        const fadeSteps = 8;
        if (u0 < -uFadeStart) {
          for (let s = 0; s < fadeSteps; s++) {
            const segHi = -uFadeStart - (uFadeSpan * s) / fadeSteps;
            const segLo = -uFadeStart - (uFadeSpan * (s + 1)) / fadeSteps;
            const a = Math.max(u0, segLo);
            const b = Math.min(u1, segHi);
            if (b - a >= 1e-4) {
              const op = 1 - (s + 0.5) / fadeSteps;
              pushParallelRange(phi, a, b, kind, latDeg, "", op);
            }
          }
        }
        if (u1 > uFadeStart) {
          for (let s = 0; s < fadeSteps; s++) {
            const segLo = uFadeStart + (uFadeSpan * s) / fadeSteps;
            const segHi = uFadeStart + (uFadeSpan * (s + 1)) / fadeSteps;
            const a = Math.max(u0, segLo);
            const b = Math.min(u1, segHi);
            if (b - a >= 1e-4) {
              const op = 1 - (s + 0.5) / fadeSteps;
              pushParallelRange(phi, a, b, kind, latDeg, "", op);
            }
          }
        }
      }

      // 2. Meridians of longitude (fade smoothly over the 4 lines past uFadeStart)
      const kMin = Math.floor(-uFadeEnd) - 1;
      const kMax = Math.ceil(uFadeEnd) + 1;
      const northPoleU = slopeSign * halfL;
      const southPoleU = -slopeSign * halfL;
      for (let lonDeg = -180; lonDeg < 180; lonDeg += step) {
        const lonRad = lonDeg * DEG2RAD;
        const dLon = wrapRad(lonRad - centralLonRad);
        const label = lonDeg === 0
          ? "0°"
          : lonDeg === -180
            ? "180°"
            : `${Math.abs(lonDeg)}°${lonDeg > 0 ? "E" : "W"}`;
        for (let k = kMin; k <= kMax; k++) {
          const uMer = k + dLon / TWO_PI;
          const absU = Math.abs(uMer);
          if (absU >= uFadeEnd - 1e-6) continue;
          const opacity = absU <= uFadeStart + 1e-6
            ? 1.0
            : clamp(1.0 - (absU - uFadeStart) / uFadeSpan, 0, 1);
          if (opacity <= 0.01) continue;
          const phiCenter = wPhi * uMer;
          const phiLo = Math.max(-HALF_PI, phiCenter - 0.54 * absWPhi);
          const phiHi = Math.min(HALF_PI, phiCenter + 0.54 * absWPhi);
          if (phiHi - phiLo < 1e-3) continue;
          const hitsNorthPole = phiHi >= HALF_PI - 1e-6;
          const hitsSouthPole = phiLo <= -HALF_PI + 1e-6;
          const pts = [];
          const segs = 16;
          for (let i = 0; i <= segs; i++) {
            const phi = phiLo + ((phiHi - phiLo) * i) / segs;
            if (hitsNorthPole && phi >= HALF_PI - 1e-6) {
              pts.push(projectOnPolarCap(centralLonRad + dLon, HALF_PI, northPoleU));
            } else if (hitsSouthPole && phi <= -HALF_PI + 1e-6) {
              pts.push(projectOnPolarCap(centralLonRad + dLon, -HALF_PI, southPoleU));
            } else if (hitsNorthPole && phi > 70 * DEG2RAD) {
              const t = smoothstep(70 * DEG2RAD, HALF_PI, phi);
              const uBlend = (1 - t) * clamp(uMer, -halfL, halfL) + t * northPoleU;
              pts.push(projectNearU(centralLonRad + dLon, phi, uBlend));
            } else if (hitsSouthPole && phi < -70 * DEG2RAD) {
              const t = smoothstep(70 * DEG2RAD, HALF_PI, -phi);
              const uBlend = (1 - t) * clamp(uMer, -halfL, halfL) + t * southPoleU;
              pts.push(projectNearU(centralLonRad + dLon, phi, uBlend));
            } else {
              pts.push(projectNearU(centralLonRad + dLon, phi, uMer));
            }
          }
          lines.push({ pts, kind: (lonDeg === 0 || lonDeg === -180) ? "prime" : "meridian", deg: lonDeg, label, opacity });
        }
      }

      return lines;
    }

    /**
     * Build special cartographic parallels: Tropics of Cancer/Capricorn (+/-23.436 deg)
     * and Arctic/Antarctic Circles (+/-66.564 deg).
     */
    function buildSpecialParallels() {
      const specials = [
        { lat: 23.436, name: "Tropic of Cancer" },
        { lat: -23.436, name: "Tropic of Capricorn" },
        { lat: 66.564, name: "Arctic Circle" },
        { lat: -66.564, name: "Antarctic Circle" }
      ];
      const lines = [];
      if (isOblique) {
        for (const sp of specials) {
          const phi = sp.lat * DEG2RAD;
          const geoPts = [];
          for (let lonDeg = -180; lonDeg <= 180; lonDeg += 2.5) {
            geoPts.push([lonDeg * DEG2RAD, phi]);
          }
          for (const seg of traceObliqueCurve(geoPts, "special", sp.lat, sp.name)) {
            lines.push({ pts: seg.pts, name: sp.name });
          }
        }
        return lines;
      }
      const spFadeStart = halfL + 1 / 12;
      const spFadeSpan = 1 / 6;
      const spFadeEnd = spFadeStart + spFadeSpan;
      const pushSpRange = (phi, a, b, name, opacity) => {
        if (b - a < 1e-4) return;
        const segs = Math.max(8, Math.ceil((b - a) * 110));
        const pts = [];
        for (let i = 0; i <= segs; i++) {
          const u = a + ((b - a) * i) / segs;
          pts.push(projectNearU(centralLonRad + TWO_PI * u, phi, u));
        }
        lines.push({ pts, name, opacity });
      };
      for (const sp of specials) {
        const phi = sp.lat * DEG2RAD;
        const uPhi = phi / wPhi;
        const u0 = Math.max(-spFadeEnd, uPhi - 0.54);
        const u1 = Math.min(spFadeEnd, uPhi + 0.54);
        if (u1 - u0 < 1e-4) continue;
        const main0 = Math.max(u0, -spFadeStart);
        const main1 = Math.min(u1, spFadeStart);
        if (main1 - main0 >= 1e-4) {
          pushSpRange(phi, main0, main1, sp.name, 1.0);
        }
        const fadeSteps = 8;
        if (u0 < -spFadeStart) {
          for (let s = 0; s < fadeSteps; s++) {
            const segHi = -spFadeStart - (spFadeSpan * s) / fadeSteps;
            const segLo = -spFadeStart - (spFadeSpan * (s + 1)) / fadeSteps;
            const a = Math.max(u0, segLo);
            const b = Math.min(u1, segHi);
            if (b - a >= 1e-4) pushSpRange(phi, a, b, sp.name, 1 - (s + 0.5) / fadeSteps);
          }
        }
        if (u1 > spFadeStart) {
          for (let s = 0; s < fadeSteps; s++) {
            const segLo = spFadeStart + (spFadeSpan * s) / fadeSteps;
            const segHi = spFadeStart + (spFadeSpan * (s + 1)) / fadeSteps;
            const a = Math.max(u0, segLo);
            const b = Math.min(u1, segHi);
            if (b - a >= 1e-4) pushSpRange(phi, a, b, sp.name, 1 - (s + 0.5) / fadeSteps);
          }
        }
      }
      return lines;
    }

    /**
     * Compute local readable tangent angle (in SVG degrees, normalized to [-90, +90])
     * at (lonRad, latRad) on loop k so text flows naturally along the spiral.
     */
    function localTangentAngleDeg(lonRad, latRad, k, isAntarctica = false) {
      if (isAntarctica) return 0;
      const d = 0.008;
      const p0 = lonLatToXY(lonRad - d, latRad, k);
      const p1 = lonLatToXY(lonRad + d, latRad, k);
      let deg = (Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) * 180) / Math.PI;
      if (deg > 90) deg -= 180;
      else if (deg < -90) deg += 180;
      return deg;
    }

    /**
     * Ray-casting point-in-ring test in (lonDeg, latDeg) coordinates.
     */
    function pointInRingDeg(lon, lat, ring) {
      let inside = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const xi = ring[i][0], yi = ring[i][1];
        const xj = ring[j][0], yj = ring[j][1];
        if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi) {
          inside = !inside;
        }
      }
      return inside;
    }

    /**
     * Sutherland-Hodgman polygon clipping in (uMer, v) space against:
     *   v in [-vLimit, +vLimit]  and  slopeSign * uMer + 0.5*v in [-halfL, +halfL]
     */
    function clipPolygonUV(ring, vLimit = 1.0) {
      const clipEdge = (poly, insideFn, intersectFn) => {
        if (!poly.length) return [];
        const out = [];
        let prev = poly[poly.length - 1];
        let prevIn = insideFn(prev);
        for (let i = 0; i < poly.length; i++) {
          const curr = poly[i];
          const currIn = insideFn(curr);
          if (currIn) {
            if (!prevIn) out.push(intersectFn(prev, curr));
            out.push(curr);
          } else if (prevIn) {
            out.push(intersectFn(prev, curr));
          }
          prev = curr;
          prevIn = currIn;
        }
        return out;
      };

      const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

      let poly = ring;
      poly = clipEdge(poly, p => p[1] >= -vLimit, (a, b) => lerp(a, b, (-vLimit - a[1]) / (b[1] - a[1])));
      poly = clipEdge(poly, p => p[1] <= vLimit, (a, b) => lerp(a, b, (vLimit - a[1]) / (b[1] - a[1])));
      poly = clipEdge(
        poly,
        p => slopeSign * p[0] + 0.5 * p[1] >= -halfL,
        (a, b) => {
          const fa = slopeSign * a[0] + 0.5 * a[1] + halfL;
          const fb = slopeSign * b[0] + 0.5 * b[1] + halfL;
          return lerp(a, b, fa / (fa - fb));
        }
      );
      poly = clipEdge(
        poly,
        p => slopeSign * p[0] + 0.5 * p[1] <= halfL,
        (a, b) => {
          const fa = halfL - (slopeSign * a[0] + 0.5 * a[1]);
          const fb = halfL - (slopeSign * b[0] + 0.5 * b[1]);
          return lerp(a, b, fa / (fa - fb));
        }
      );
      return poly;
    }

    /**
     * Subdivide long segments in (lonRad, latRad) space so straight borders
     * curve smoothly with the isometric spiral.
     */
    function densifyLonLatRing(ring, maxStepRad = 2.5 * DEG2RAD) {
      if (ring.length < 2) return ring;
      const out = [];
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        out.push(a);
        const dLon = b[0] - a[0];
        const dLat = b[1] - a[1];
        const n = Math.max(1, Math.ceil(Math.hypot(dLon, dLat) / maxStepRad));
        if (n > 1) {
          for (let s = 1; s < n; s++) {
            const f = s / n;
            out.push([a[0] + dLon * f, a[1] + dLat * f]);
          }
        }
      }
      return out;
    }

    function ringStats(coords) {
      let area2 = 0;
      let cx = 0;
      let cy = 0;
      const n = coords.length;
      if (n < 3) return { area: 0, lon: 0, lat: 0 };

      let prevLon = coords[0][0];
      const unwrapped = [[prevLon, coords[0][1]]];
      for (let i = 1; i < n; i++) {
        let lon = coords[i][0];
        const d = lon - prevLon;
        if (d > 180) lon -= 360;
        else if (d < -180) lon += 360;
        unwrapped.push([lon, coords[i][1]]);
        prevLon = lon;
      }

      for (let i = 0; i < n; i++) {
        const [x0, y0] = unwrapped[i];
        const [x1, y1] = unwrapped[(i + 1) % n];
        const cross = x0 * y1 - x1 * y0;
        area2 += cross;
        cx += (x0 + x1) * cross;
        cy += (y0 + y1) * cross;
      }

      const absArea = Math.abs(0.5 * area2);
      if (absArea < 1e-9) {
        return { area: 0, lon: unwrapped[0][0], lat: unwrapped[0][1] };
      }
      const meanLat = cy / (3 * area2);
      const meanLon = cx / (3 * area2);
      const sphWeight = Math.max(0.05, Math.cos(clamp(meanLat, -89, 89) * DEG2RAD));
      return { area: absArea * sphWeight, lon: meanLon, lat: meanLat };
    }

    function getFeaturePolygons(geometry) {
      if (!geometry) return [];
      if (geometry.type === "Polygon") return [geometry.coordinates];
      if (geometry.type === "MultiPolygon") return geometry.coordinates;
      return [];
    }

    function unwrapRingToRad(coords, refLonRad, isAntarctica) {
      const out = [];
      if (!coords.length) return out;
      if (isAntarctica) {
        // Strip Natural Earth's artificial -90 deg equirectangular pole-closing slit
        // so Antarctica forms a single seamless ring around the South Pole.
        for (let i = 0; i < coords.length; i++) {
          if (coords[i][1] <= -89.8) continue;
          out.push([coords[i][0] * DEG2RAD, coords[i][1] * DEG2RAD]);
        }
        return out;
      }
      let prevLon = refLonRad + wrapRad(coords[0][0] * DEG2RAD - refLonRad);
      out.push([prevLon, coords[0][1] * DEG2RAD]);
      for (let i = 1; i < coords.length; i++) {
        const rawLon = coords[i][0] * DEG2RAD;
        const lon = prevLon + wrapRad(rawLon - prevLon);
        out.push([lon, coords[i][1] * DEG2RAD]);
        prevLon = lon;
      }
      return out;
    }

    /**
     * Cluster closely adjacent polygons (e.g. islands separated by a narrow strait
     * like Cook Strait in New Zealand, Japan's main islands, Italy + Sicily) while
     * limiting latitude span so stepping-stone archipelagos (like northern Canada's
     * Arctic islands) do not daisy-chain across multiple spiral loops.
     */
    function clusterPolygons(polygons, maxGapDeg = 0.75, maxSpanDeg = 15.0) {
      const n = polygons.length;
      if (n <= 1) return [polygons];

      const bboxes = new Array(n);
      for (let i = 0; i < n; i++) {
        const ring = polygons[i][0];
        let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
        for (let k = 0; k < ring.length; k++) {
          const lo = ring[k][0], la = ring[k][1];
          if (lo < minLon) minLon = lo;
          if (lo > maxLon) maxLon = lo;
          if (la < minLat) minLat = la;
          if (la > maxLat) maxLat = la;
        }
        bboxes[i] = [minLon, maxLon, minLat, maxLat];
      }

      const maxGapSq = maxGapDeg * maxGapDeg;
      const edges = [];
      for (let i = 0; i < n; i++) {
        const bi = bboxes[i];
        const ri = polygons[i][0];
        for (let j = i + 1; j < n; j++) {
          const bj = bboxes[j];
          const g0 = Math.max(0, Math.max(bi[0] - bj[1], bj[0] - bi[1]));
          const gPlus = Math.max(0, Math.max(bi[0] - (bj[1] + 360), (bj[0] + 360) - bi[1]));
          const gMinus = Math.max(0, Math.max(bi[0] - (bj[1] - 360), (bj[0] - 360) - bi[1]));
          const dLonBox = Math.min(g0, gPlus, gMinus);
          const dLatBox = Math.max(0, Math.max(bi[2] - bj[3], bj[2] - bi[3]));
          const avgLatRad = 0.25 * (bi[2] + bi[3] + bj[2] + bj[3]) * DEG2RAD;
          const cosLat = Math.cos(avgLatRad);
          if (dLonBox * cosLat * (dLonBox * cosLat) + dLatBox * dLatBox > maxGapSq) continue;

          // Compute exact minimum vertex-to-vertex angular distance (degrees)
          const rj = polygons[j][0];
          let bestSq = Infinity;
          for (let a = 0; a < ri.length; a++) {
            const ax = ri[a][0], ay = ri[a][1];
            for (let b = 0; b < rj.length; b++) {
              let dl = Math.abs(ax - rj[b][0]);
              if (dl > 180) dl = 360 - dl;
              const dx = dl * cosLat;
              const dy = ay - rj[b][1];
              const d2 = dx * dx + dy * dy;
              if (d2 < bestSq) bestSq = d2;
            }
          }
          if (bestSq <= maxGapSq) {
            edges.push([bestSq, i, j]);
          }
        }
      }

      edges.sort((a, b) => a[0] - b[0]);

      const parent = new Int32Array(n);
      const latLo = new Float64Array(n);
      const latHi = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        parent[i] = i;
        latLo[i] = bboxes[i][2];
        latHi[i] = bboxes[i][3];
      }
      const find = x => {
        while (parent[x] !== x) {
          parent[x] = parent[parent[x]];
          x = parent[x];
        }
        return x;
      };

      for (let e = 0; e < edges.length; e++) {
        const ri = find(edges[e][1]);
        const rj = find(edges[e][2]);
        if (ri === rj) continue;
        const nlo = Math.min(latLo[ri], latLo[rj]);
        const nhi = Math.max(latHi[ri], latHi[rj]);
        const spanI = latHi[ri] - latLo[ri];
        const spanJ = latHi[rj] - latLo[rj];
        if (nhi - nlo <= maxSpanDeg) {
          parent[ri] = rj;
          latLo[rj] = nlo;
          latHi[rj] = nhi;
        } else if (spanI > maxSpanDeg && nlo >= latLo[ri] - 1.5 && nhi <= latHi[ri] + 1.5) {
          parent[rj] = ri;
          latLo[ri] = nlo;
          latHi[ri] = nhi;
        } else if (spanJ > maxSpanDeg && nlo >= latLo[rj] - 1.5 && nhi <= latHi[rj] + 1.5) {
          parent[ri] = rj;
          latLo[rj] = nlo;
          latHi[rj] = nhi;
        }
      }

      const groupMap = new Map();
      for (let i = 0; i < n; i++) {
        const root = find(i);
        let arr = groupMap.get(root);
        if (!arr) {
          arr = [];
          groupMap.set(root, arr);
        }
        arr.push(polygons[i]);
      }
      return Array.from(groupMap.values());
    }

    /**
     * Seamlessly stitch polygon pairs that Natural Earth splits along the +/-180 deg
     * antimeridian (e.g. Russia's Chukotka Peninsula, Wrangel Island, and Fiji) into
     * single continuous rings so no artificial vertical border line appears at 180 deg.
     */
    function stitchAntimeridianPolygons(polygons) {
      if (polygons.length <= 1) return polygons;

      const findSeam = (ring, side) => {
        const last = ring.length - 1;
        const pts =
          last > 0 && ring[0][0] === ring[last][0] && ring[0][1] === ring[last][1]
            ? ring.slice(0, last)
            : ring;
        const n = pts.length;
        if (n < 3) return null;
        let onCount = 0;
        const on = new Uint8Array(n);
        for (let i = 0; i < n; i++) {
          if (side > 0 ? pts[i][0] >= 179.999 : pts[i][0] <= -179.999) {
            on[i] = 1;
            onCount++;
          }
        }
        if (onCount < 2 || onCount === n) return null;
        let s0 = -1, s1 = -1, runs = 0;
        for (let i = 0; i < n; i++) {
          if (on[i] && !on[(i - 1 + n) % n]) {
            runs++;
            if (runs > 1) return null;
            s0 = i;
            let j = i;
            while (on[(j + 1) % n]) j = (j + 1) % n;
            s1 = j;
          }
        }
        if (runs !== 1) return null;
        return { pts, s0, s1, lat0: pts[s0][1], lat1: pts[s1][1] };
      };

      const eastList = [];
      const westList = [];
      for (let i = 0; i < polygons.length; i++) {
        const se = findSeam(polygons[i][0], 1);
        if (se) eastList.push({ idx: i, seam: se });
        const sw = findSeam(polygons[i][0], -1);
        if (sw) westList.push({ idx: i, seam: sw });
      }
      if (!eastList.length || !westList.length) return polygons;

      const used = new Uint8Array(polygons.length);
      const outPolys = [];
      for (const e of eastList) {
        if (used[e.idx]) continue;
        for (const w of westList) {
          if (used[w.idx] || w.idx === e.idx) continue;
          if (
            Math.abs(e.seam.lat0 - w.seam.lat1) < 0.015 &&
            Math.abs(e.seam.lat1 - w.seam.lat0) < 0.015
          ) {
            const ePts = e.seam.pts;
            const wPts = w.seam.pts;
            const en = ePts.length;
            const wn = wPts.length;
            const merged = [];
            let k = e.seam.s1;
            while (true) {
              merged.push(ePts[k]);
              if (k === e.seam.s0) break;
              k = (k + 1) % en;
            }
            k = (w.seam.s1 + 1) % wn;
            while (k !== w.seam.s0) {
              merged.push([wPts[k][0] + 360, wPts[k][1]]);
              k = (k + 1) % wn;
            }
            merged.push(merged[0]);
            const holes = polygons[e.idx].slice(1).concat(
              polygons[w.idx].slice(1).map(h => h.map(p => [p[0] + 360, p[1]]))
            );
            outPolys.push([merged, ...holes]);
            used[e.idx] = 1;
            used[w.idx] = 1;
            break;
          }
        }
      }
      for (let i = 0; i < polygons.length; i++) {
        if (!used[i]) outPolys.push(polygons[i]);
      }
      return outPolys;
    }

    /**
     * Project all countries intact onto their assigned loop, and compute exact
     * missing-space cutouts for every other loop they overlap.
     * Also returns a spatial/code lookup table so cities, lakes, and rivers
     * stay aligned on the exact same loop as their containing country.
     */
    function projectCountries(geojson) {
      const countries = [];
      const cutouts = [];
      const countryByCode = Object.create(null);
      const countrySpatial = []; // for point-in-country lookup of lakes & rivers
      const features = geojson.features || [];

      for (let fIdx = 0; fIdx < features.length; fIdx++) {
        const feat = features[fIdx];
        const props = feat.properties || {};
        const name = props.ADMIN || props.NAME || props.SOVEREIGNT || `Country ${fIdx + 1}`;
        const labelName = props.NAME || props.ADMIN || name;
        const iso = props.ISO_A3 || props.ADM0_A3 || "";
        const adm0 = props.ADM0_A3 || iso;
        const rawContinent = props.CONTINENT || "Other";
        const mapColor = Number(props.MAPCOLOR7) || ((fIdx % 7) + 1);
        const labelRank = Number(props.LABELRANK) || 5;
        const popEst = Number(props.POP_EST) || 0;
        const allPolygons = getFeaturePolygons(feat.geometry);
        if (!allPolygons.length) continue;

        const isAntarctica = name === "Antarctica" || iso === "ATA";
        const usePolarCap = isAntarctica && !isOblique;
        const stitchedPolygons = isAntarctica ? allPolygons : stitchAntimeridianPolygons(allPolygons);
        // Group closely adjacent islands (e.g. New Zealand's North & South Islands) while
        // keeping distant archipelagos (e.g. northern Canada's Arctic islands) independent
        // so they land cleanly on their own local ocean strip.
        const polyClusters = usePolarCap ? [stitchedPolygons] : clusterPolygons(stitchedPolygons, 0.75, 15.0);

        // Identify the primary (largest-area) polygon so only it receives the country label
        const clusterAreas = polyClusters.map(cl =>
          cl.reduce((acc, poly) => acc + Math.max(ringStats(poly[0]).area, 1e-6), 0)
        );
        const totalCountryGeoArea = clusterAreas.reduce((a, b) => a + b, 0);
        let primaryIdx = 0;
        for (let ci = 1; ci < clusterAreas.length; ci++) {
          if (clusterAreas[ci] > clusterAreas[primaryIdx]) primaryIdx = ci;
        }

        for (let clIdx = 0; clIdx < polyClusters.length; clIdx++) {
          const geoPolygons = polyClusters[clIdx];
          const isPrimary = clIdx === primaryIdx;

          // Keep geographic bbox for spatial lookup of cities/lakes/rivers/state borders
          let minLonDeg = Infinity, maxLonDeg = -Infinity, minLatDeg = Infinity, maxLatDeg = -Infinity;
          let geoArea = 0, geoSin = 0, geoCos = 0, geoLatSum = 0;
          for (const poly of geoPolygons) {
            const gst = ringStats(poly[0]);
            const gw = Math.max(gst.area, 1e-6);
            geoArea += gw;
            geoSin += gw * Math.sin(gst.lon * DEG2RAD);
            geoCos += gw * Math.cos(gst.lon * DEG2RAD);
            geoLatSum += gw * gst.lat;
            for (const pt of poly[0]) {
              if (pt[0] < minLonDeg) minLonDeg = pt[0];
              if (pt[0] > maxLonDeg) maxLonDeg = pt[0];
              if (pt[1] < minLatDeg) minLatDeg = pt[1];
              if (pt[1] > maxLatDeg) maxLatDeg = pt[1];
            }
          }
          const geoRefLonRad = Math.atan2(geoSin, geoCos);
          const geoCentroidLatRad = (geoLatSum / geoArea) * DEG2RAD;

          // Convert polygons into the oblique spiral frame (identity when poleLat === 90)
          const polygons = isOblique
            ? geoPolygons.map(poly => poly.map(ring => ringToObliqueDeg(ring, isAntarctica)))
            : geoPolygons;

          // 1. Area-weighted circular reference longitude & centroid in the spiral frame
          let totalArea = 0;
          let sinSum = 0;
          let cosSum = 0;
          let latSum = 0;

          for (const poly of polygons) {
            const st = ringStats(poly[0]);
            const w = Math.max(st.area, 1e-6);
            totalArea += w;
            const lr = st.lon * DEG2RAD;
            sinSum += w * Math.sin(lr);
            cosSum += w * Math.cos(lr);
            latSum += w * st.lat;
          }

          const rawRefLonRad = usePolarCap ? centralLonRad : Math.atan2(sinSum, cosSum);
          const refLonRad = centralLonRad + wrapRad(rawRefLonRad - centralLonRad);
          const centroidLatRad = (latSum / totalArea) * DEG2RAD;

          // 2. Unwrap polygons continuously around refLonRad
          const unwrappedPolys = polygons.map(poly =>
            poly.map(ring => unwrapRingToRad(ring, refLonRad, usePolarCap))
          );

          // 3. Assign cluster to a single loop k*
          let assignedLoop;
          const southPoleU = -slopeSign * halfL;
          if (usePolarCap) {
            assignedLoop = Math.round(southPoleU);
          } else if (placementMode === "centroid") {
            assignedLoop = nominalLoop(refLonRad, centroidLatRad);
          } else {
            const baseK = nominalLoop(refLonRad, centroidLatRad);
            let bestK = baseK;
            let bestScore = -Infinity;
            const ringAreaUV = pts => {
              if (pts.length < 3) return 0;
              let a2 = 0;
              for (let i = 0; i < pts.length; i++) {
                const p0 = pts[i];
                const p1 = pts[(i + 1) % pts.length];
                a2 += p0[0] * p1[1] - p1[0] * p0[1];
              }
              return Math.abs(a2) * 0.5;
            };
            for (let dk = -2; dk <= 2; dk++) {
              const k = baseK + dk;
              let inStripArea = 0;
              let totalUVArea = 0;
              for (const poly of unwrappedPolys) {
                const outerUV = poly[0].map(([lo, la]) => lonLatToUV(lo, la, k));
                totalUVArea += ringAreaUV(outerUV);
                const clipped = clipPolygonUV(outerUV, 1.0);
                inStripArea += ringAreaUV(clipped);
              }
              const frac = totalUVArea > 1e-12 ? inStripArea / totalUVArea : 0;
              // Small penalty proportional to |k| so near-50/50 boundary countries
              // favor lower-distortion equatorial / outer loops (smaller |k|).
              const score = frac > 0 ? frac - 0.15 * Math.abs(k) : -Infinity;
              if (score > bestScore) {
                bestScore = score;
                bestK = k;
              }
            }
            assignedLoop = bestK;
          }

          // 4. Project intact cluster onto assignedLoop (using cluster's uAnchor for smooth polar protrusions)
          const uAnchor = clamp(assignedLoop + (refLonRad - centralLonRad) / TWO_PI, -halfL, halfL);
          const projectedRings = [];
          let vMin = Infinity;
          let vMax = -Infinity;
          let protrudes = false;

          if (usePolarCap) {
            for (const poly of unwrappedPolys) {
              for (let rIdx = 0; rIdx < poly.length; rIdx++) {
                const ringRad = poly[rIdx];
                if (ringRad.length < 3) continue;
                const xyRing = ringRad.map(([lo, la]) => projectOnPolarCap(lo, la, southPoleU));
                projectedRings.push(xyRing);
              }
            }
          } else {
            for (const poly of unwrappedPolys) {
              for (let rIdx = 0; rIdx < poly.length; rIdx++) {
                const ringRad = poly[rIdx];
                if (rIdx === 0) {
                  for (let i = 0; i < ringRad.length; i++) {
                    const uv = lonLatToUV(ringRad[i][0], ringRad[i][1], assignedLoop);
                    if (uv[1] < vMin) vMin = uv[1];
                    if (uv[1] > vMax) vMax = uv[1];
                  }
                }
                const denseRad = densifyLonLatRing(ringRad, 2.5 * DEG2RAD);
                const xyRing = denseRad.map(([lo, la]) => lonLatToXY(lo, la, assignedLoop, uAnchor));
                if (xyRing.length >= 3) {
                  projectedRings.push(xyRing);
                }
              }
            }
          }

          // 5. Compute exact missing-space cutout on every other loop k != assignedLoop
          const cutoutLoops = [];
          if (usePolarCap) {
            // Antarctica sits on the South Pole azimuthal cap at southPoleU, so cut out
            // any portion of Antarctica that overlaps earlier turns of the ocean strip
            // (e.g. the Antarctic Peninsula south of South America), stopping 0.35 turns
            // before the pole cap itself so there is no halo around the polar cap coast.
            const kMinCut = Math.floor(-halfL) - 1;
            const kMaxCut = Math.ceil(halfL) + 1;
            const uCapLimit = southPoleU > 0 ? southPoleU - 0.35 : southPoleU + 0.35;
            const clipBeforeCap = poly => {
              if (!poly.length) return [];
              const inside = p => (southPoleU > 0 ? p[0] <= uCapLimit : p[0] >= uCapLimit);
              const out = [];
              let prev = poly[poly.length - 1];
              let prevIn = inside(prev);
              for (let i = 0; i < poly.length; i++) {
                const curr = poly[i];
                const currIn = inside(curr);
                if (currIn) {
                  if (!prevIn) {
                    const t = (uCapLimit - prev[0]) / (curr[0] - prev[0]);
                    out.push([uCapLimit, prev[1] + (curr[1] - prev[1]) * t]);
                  }
                  out.push(curr);
                } else if (prevIn) {
                  const t = (uCapLimit - prev[0]) / (curr[0] - prev[0]);
                  out.push([uCapLimit, prev[1] + (curr[1] - prev[1]) * t]);
                }
                prev = curr;
                prevIn = currIn;
              }
              return out;
            };

            for (let k = kMinCut; k <= kMaxCut; k++) {
              const ghostRingsXY = [];
              for (const poly of unwrappedPolys) {
                const outerUV = poly[0].map(([lo, la]) => lonLatToUV(lo, la, k));
                const clippedOuter = clipBeforeCap(clipPolygonUV(outerUV, 1.15));
                if (clippedOuter.length >= 3) {
                  const outerRad = densifyLonLatRing(
                    clippedOuter.map(([u, v]) => uvToLonLat(u, v, k)),
                    2.5 * DEG2RAD
                  );
                  ghostRingsXY.push(outerRad.map(([lo, la]) => lonLatToXY(lo, la, k)));
                }
              }
              if (ghostRingsXY.length > 0) {
                protrudes = true;
                cutoutLoops.push(k);
                cutouts.push({
                  rings: ghostRingsXY,
                  countryName: name,
                  fromLoop: assignedLoop,
                  onLoop: k
                });
              }
            }
          } else if (vMin < -1.0 || vMax > 1.0) {
            protrudes = true;
            const sLo = Math.floor((vMin + 1.0) * 0.5);
            const sHi = Math.ceil((vMax - 1.0) * 0.5);
            const kLo = slopeSign === 1 ? assignedLoop + sLo : assignedLoop - sHi;
            const kHi = slopeSign === 1 ? assignedLoop + sHi : assignedLoop - sLo;

            for (let k = kLo; k <= kHi; k++) {
              if (k === assignedLoop) continue;
              const ghostRingsXY = [];
              for (const poly of unwrappedPolys) {
                const outerUV = poly[0].map(([lo, la]) => lonLatToUV(lo, la, k));
                // Slightly pad vLimit (1.15) so the cutout mask extends cleanly past the
                // ocean strip's outer edge near the equator without leaving a hairline sliver.
                const clippedOuter = clipPolygonUV(outerUV, 1.15);
                if (clippedOuter.length >= 3) {
                  const outerRad = densifyLonLatRing(
                    clippedOuter.map(([u, v]) => uvToLonLat(u, v, k)),
                    2.5 * DEG2RAD
                  );
                  ghostRingsXY.push(outerRad.map(([lo, la]) => lonLatToXY(lo, la, k)));

                  for (let h = 1; h < poly.length; h++) {
                    const holeUV = poly[h].map(([lo, la]) => lonLatToUV(lo, la, k));
                    const clippedHole = clipPolygonUV(holeUV, 1.15);
                    if (clippedHole.length >= 3) {
                      const holeRad = densifyLonLatRing(
                        clippedHole.map(([u, v]) => uvToLonLat(u, v, k)),
                        2.5 * DEG2RAD
                      );
                      ghostRingsXY.push(holeRad.map(([lo, la]) => lonLatToXY(lo, la, k)));
                    }
                  }
                }
              }
              if (ghostRingsXY.length > 0) {
                cutoutLoops.push(k);
                cutouts.push({
                  rings: ghostRingsXY,
                  countryName: name,
                  fromLoop: assignedLoop,
                  onLoop: k
                });
              }
            }
          }

          if (projectedRings.length > 0) {
            let labelXY = null;
            let labelAngle = 0;
            if (isPrimary) {
              let lxDeg = (geoRefLonRad * 180) / Math.PI;
              let lyDeg = (geoCentroidLatRad * 180) / Math.PI;
              if (typeof props.LABEL_X === "number" && typeof props.LABEL_Y === "number") {
                const dLo = Math.abs(wrapRad(props.LABEL_X * DEG2RAD - geoRefLonRad));
                const dLa = Math.abs(props.LABEL_Y * DEG2RAD - geoCentroidLatRad);
                if (dLo < 0.6 && dLa < 0.45) {
                  lxDeg = props.LABEL_X;
                  lyDeg = props.LABEL_Y;
                }
              }
              const [oblLo, oblLa] = worldToObliqueRad(lxDeg * DEG2RAD, clamp(lyDeg * DEG2RAD, -HALF_PI + 0.01, HALF_PI - 0.01));
              const labelLonRad = refLonRad + wrapRad(oblLo - refLonRad);
              const labelLatRad = clamp(oblLa, -HALF_PI + 0.01, HALF_PI - 0.01);
              labelXY = usePolarCap
                ? projectOnPolarCap(labelLonRad, -82 * DEG2RAD, southPoleU)
                : lonLatToXY(labelLonRad, labelLatRad, assignedLoop, uAnchor);
              labelAngle = localTangentAngleDeg(labelLonRad, labelLatRad, assignedLoop, usePolarCap);

              const meta = {
                assignedLoop,
                refLonRad,
                uAnchor,
                isAntarctica: usePolarCap,
                minLon: minLonDeg,
                maxLon: maxLonDeg,
                minLat: minLatDeg,
                maxLat: maxLatDeg
              };
              if (adm0) countryByCode[adm0] = meta;
              if (iso) countryByCode[iso] = meta;
              countryByCode[name.toLowerCase()] = meta;
            }

            if (!usePolarCap) {
              countrySpatial.push({
                minLon: minLonDeg,
                maxLon: maxLonDeg,
                minLat: minLatDeg,
                maxLat: maxLatDeg,
                polygons: geoPolygons,
                assignedLoop,
                refLonRad,
                uAnchor
              });
            }

            let continent = rawContinent;
            const geoLonDeg = (wrapRad(geoRefLonRad) * 180) / Math.PI;
            const cLatDeg = (geoCentroidLatRad * 180) / Math.PI;
            if (
              continent === "Seven seas (open ocean)" ||
              (!isPrimary && continent === "Europe" && name !== "Russia" && (geoLonDeg < -30 || cLatDeg < 25))
            ) {
              if (cLatDeg < -60) continent = "Antarctica";
              else if (geoLonDeg > -85 && geoLonDeg < -30 && cLatDeg < 15) continent = "South America";
              else if (geoLonDeg > -170 && geoLonDeg < -50 && cLatDeg >= 15) continent = "North America";
              else if (cLatDeg < 35 && geoLonDeg > -25 && geoLonDeg < 60) continent = "Africa";
              else if (cLatDeg >= 35 && geoLonDeg > -25 && geoLonDeg < 45) continent = "Europe";
              else if (geoLonDeg >= 110 || geoLonDeg <= -120) continent = "Oceania";
              else continent = "Asia";
            }

            countries.push({
              name,
              labelName,
              iso,
              continent,
              mapColor,
              labelRank,
              popEst,
              areaScore: isPrimary ? totalCountryGeoArea : geoArea,
              assignedLoop,
              protrudes,
              cutoutLoops,
              labelXY,
              labelAngle,
              rings: projectedRings
            });
          }
        }
      }

      function lookupCountryAt(lonDeg, latDeg, maxSnapDeg = 0) {
        for (let i = 0; i < countrySpatial.length; i++) {
          const cs = countrySpatial[i];
          if (lonDeg < cs.minLon || lonDeg > cs.maxLon || latDeg < cs.minLat || latDeg > cs.maxLat) {
            continue;
          }
          for (let p = 0; p < cs.polygons.length; p++) {
            if (pointInRingDeg(lonDeg, latDeg, cs.polygons[p][0])) {
              return cs;
            }
          }
        }
        if (maxSnapDeg > 0) {
          const cosLat = Math.max(0.15, Math.cos(latDeg * DEG2RAD));
          const maxLonPad = maxSnapDeg / cosLat;
          const maxSq = maxSnapDeg * maxSnapDeg;
          let best = null;
          let bestSq = maxSq;
          for (let i = 0; i < countrySpatial.length; i++) {
            const cs = countrySpatial[i];
            if (
              latDeg < cs.minLat - maxSnapDeg ||
              latDeg > cs.maxLat + maxSnapDeg ||
              (lonDeg < cs.minLon - maxLonPad && lonDeg + 360 < cs.minLon - maxLonPad) ||
              (lonDeg > cs.maxLon + maxLonPad && lonDeg - 360 > cs.maxLon + maxLonPad)
            ) {
              continue;
            }
            for (let p = 0; p < cs.polygons.length; p++) {
              const ring = cs.polygons[p][0];
              for (let v = 0; v < ring.length; v++) {
                let dl = Math.abs(lonDeg - ring[v][0]);
                if (dl > 180) dl = 360 - dl;
                const dx = dl * cosLat;
                const dy = latDeg - ring[v][1];
                const d2 = dx * dx + dy * dy;
                if (d2 < bestSq) {
                  bestSq = d2;
                  best = cs;
                }
              }
            }
          }
          if (best) return best;
        }
        return null;
      }

      return { countries, cutouts, countryByCode, lookupCountryAt };
    }

    /**
     * Project Natural Earth lakes onto their containing country's loop (or nominalLoop).
     */
    function projectLakes(geojson, lookupCountryAt, maxScaleRank = 4) {
      const lakes = [];
      if (!geojson || !geojson.features) return lakes;

      for (const feat of geojson.features) {
        const props = feat.properties || {};
        const rank = Number(props.scalerank ?? 0);
        if (rank > maxScaleRank) continue;
        const polygons = getFeaturePolygons(feat.geometry);
        if (!polygons.length) continue;

        const st = ringStats(polygons[0][0]);
        const cMatch = lookupCountryAt ? lookupCountryAt(st.lon, st.lat) : null;
        const [oblStLon, oblStLat] = worldToObliqueRad(st.lon * DEG2RAD, st.lat * DEG2RAD);
        const refLonRad = cMatch
          ? cMatch.refLonRad
          : centralLonRad + wrapRad(oblStLon - centralLonRad);
        const k = cMatch
          ? cMatch.assignedLoop
          : nominalLoop(oblStLon, oblStLat);

        const uAnchor = cMatch ? cMatch.uAnchor : null;
        const rings = [];
        for (const poly of polygons) {
          for (const ring of poly) {
            const oblRing = isOblique ? ringToObliqueDeg(ring, false) : ring;
            const unwrapped = unwrapRingToRad(oblRing, refLonRad, false);
            const dense = densifyLonLatRing(unwrapped, 2.0 * DEG2RAD);
            const xy = dense.map(([lo, la]) => lonLatToXY(lo, la, k, uAnchor));
            if (xy.length >= 3) rings.push(xy);
          }
        }
        if (rings.length) {
          lakes.push({ name: props.name || "", rings });
        }
      }
      return lakes;
    }

    /**
     * Project Natural Earth rivers onto their containing country's loop (or nominalLoop).
     */
    function projectRivers(geojson, lookupCountryAt, maxScaleRank = 4) {
      const rivers = [];
      if (!geojson || !geojson.features) return rivers;

      for (const feat of geojson.features) {
        const props = feat.properties || {};
        const rank = Number(props.scalerank ?? 0);
        if (rank > maxScaleRank) continue;
        const geom = feat.geometry;
        if (!geom) continue;
        const lines = geom.type === "LineString"
          ? [geom.coordinates]
          : geom.type === "MultiLineString"
            ? geom.coordinates
            : [];
        if (!lines.length) continue;

        // Sample start, midpoint, and end of the river so transboundary rivers spanning
        // two loops appear cleanly inside countries on each loop (clipped to land in SVG)
        const samplePts = [];
        for (const seg of lines) {
          if (!seg.length) continue;
          samplePts.push(seg[0], seg[Math.floor(seg.length / 2)], seg[seg.length - 1]);
        }
        const loopTargets = new Map(); // k -> { k, refLonRad, uAnchor }
        for (const pt of samplePts) {
          const cMatch = lookupCountryAt ? lookupCountryAt(pt[0], pt[1]) : null;
          if (!cMatch) continue;
          if (!loopTargets.has(cMatch.assignedLoop)) {
            loopTargets.set(cMatch.assignedLoop, {
              k: cMatch.assignedLoop,
              refLonRad: cMatch.refLonRad,
              uAnchor: cMatch.uAnchor
            });
          }
        }
        if (loopTargets.size === 0 && samplePts.length) {
          const midPt = samplePts[Math.floor(samplePts.length / 2)];
          const [oblMidLon, oblMidLat] = worldToObliqueRad(midPt[0] * DEG2RAD, midPt[1] * DEG2RAD);
          const k = nominalLoop(oblMidLon, oblMidLat);
          loopTargets.set(k, {
            k,
            refLonRad: centralLonRad + wrapRad(oblMidLon - centralLonRad),
            uAnchor: null
          });
        }

        const projectedLines = [];
        for (const target of loopTargets.values()) {
          for (const coords of lines) {
            if (coords.length < 2) continue;
            const oblCoords = isOblique ? ringToObliqueDeg(coords, false) : coords;
            const unwrapped = unwrapRingToRad(oblCoords, target.refLonRad, false);
            const dense = [];
            const maxStep = 2.0 * DEG2RAD;
            for (let i = 0; i < unwrapped.length - 1; i++) {
              const a = unwrapped[i];
              const b = unwrapped[i + 1];
              dense.push(a);
              const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / maxStep));
              for (let s = 1; s < n; s++) {
                const f = s / n;
                dense.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
              }
            }
            dense.push(unwrapped[unwrapped.length - 1]);
            projectedLines.push(dense.map(([lo, la]) => lonLatToXY(lo, la, target.k, target.uAnchor)));
          }
        }

        if (projectedLines.length) {
          rivers.push({ name: props.name || "", rank, lines: projectedLines });
        }
      }
      return rivers;
    }

    /**
     * Project Natural Earth populated places (major cities & capitals) onto their
     * country's exact assignedLoop so every city sits accurately inside its country.
     */
    function projectCities(geojson, countryByCode, lookupCountryAt, maxCount = 85) {
      const cities = [];
      if (!geojson || !geojson.features) return cities;

      const sorted = geojson.features
        .filter(f => f.geometry && f.geometry.type === "Point")
        .slice()
        .sort((a, b) => {
          const pa = a.properties || {};
          const pb = b.properties || {};
          const scoreA = (pa.worldcity ? 5e7 : 0) + (pa.adm0cap ? 8e6 : 0) + (Number(pa.pop_max) || 0);
          const scoreB = (pb.worldcity ? 5e7 : 0) + (pb.adm0cap ? 8e6 : 0) + (Number(pb.pop_max) || 0);
          return scoreB - scoreA;
        });

      const limit = Math.min(maxCount, sorted.length);
      for (let i = 0; i < limit; i++) {
        const feat = sorted[i];
        const props = feat.properties || {};
        const [lonDeg, latDeg] = feat.geometry.coordinates;
        const name = props.name || props.nameascii || "";
        if (!name) continue;

        const code = props.adm0_a3 || "";
        const admName = (props.adm0name || "").toLowerCase();
        // Snap coastal/small-island cities to their actual local island cluster (within 1.5 deg)
        // instead of falling back to a distant mainland (e.g. Fort-de-France -> mainland France).
        const spatialMatch = lookupCountryAt ? lookupCountryAt(lonDeg, latDeg, 1.5) : null;
        let cInfo = spatialMatch;
        if (!cInfo && countryByCode) {
          const codeMeta = countryByCode[code] || countryByCode[admName] || null;
          if (
            codeMeta &&
            (codeMeta.isAntarctica ||
              (lonDeg >= codeMeta.minLon - 3 &&
                lonDeg <= codeMeta.maxLon + 3 &&
                latDeg >= codeMeta.minLat - 3 &&
                latDeg <= codeMeta.maxLat + 3))
          ) {
            cInfo = codeMeta;
          }
        }

        const [oblLonRad, oblLatRad] = worldToObliqueRad(lonDeg * DEG2RAD, latDeg * DEG2RAD);
        let xy, angle;
        if (cInfo && cInfo.isAntarctica) {
          xy = projectOnPolarCap(oblLonRad, oblLatRad, -slopeSign * halfL);
          angle = 0;
        } else if (cInfo) {
          const lonRad = cInfo.refLonRad + wrapRad(oblLonRad - cInfo.refLonRad);
          xy = lonLatToXY(lonRad, oblLatRad, cInfo.assignedLoop, cInfo.uAnchor ?? null);
          angle = localTangentAngleDeg(lonRad, oblLatRad, cInfo.assignedLoop, false);
        } else {
          const lonRad = centralLonRad + wrapRad(oblLonRad - centralLonRad);
          const k = nominalLoop(lonRad, oblLatRad);
          xy = lonLatToXY(lonRad, oblLatRad, k);
          angle = localTangentAngleDeg(lonRad, oblLatRad, k, false);
        }

        cities.push({
          name,
          isCapital: Boolean(props.adm0cap),
          isWorldCity: Boolean(props.worldcity),
          pop: Number(props.pop_max) || 0,
          xy,
          angle
        });
      }
      return cities;
    }

    /**
     * Project Natural Earth ocean & major sea labels onto the ocean strip.
     */
    function projectMarineLabels(geojson) {
      const labels = [];
      if (!geojson || !geojson.features) return labels;

      for (const feat of geojson.features) {
        const props = feat.properties || {};
        const rawName = (props.name || "").trim();
        if (!rawName) continue;
        const polygons = getFeaturePolygons(feat.geometry);
        if (!polygons.length) continue;

        // Pick largest polygon ring for label placement
        let best = null;
        for (const poly of polygons) {
          const st = ringStats(poly[0]);
          if (!best || st.area > best.area) best = st;
        }
        if (!best) continue;

        const [oblBestLon, oblBestLat] = worldToObliqueRad(best.lon * DEG2RAD, clamp(best.lat * DEG2RAD, -HALF_PI + 0.08, HALF_PI - 0.08));
        const lonRad = centralLonRad + wrapRad(oblBestLon - centralLonRad);
        const latRad = clamp(oblBestLat, -HALF_PI + 0.08, HALF_PI - 0.08);
        const k = nominalLoop(lonRad, latRad);
        const xy = lonLatToXY(lonRad, latRad, k);
        const angle = localTangentAngleDeg(lonRad, latRad, k, false);
        const isOcean = /ocean/i.test(rawName);
        const displayName = isOcean
          ? rawName.toUpperCase()
          : rawName;

        labels.push({
          name: displayName,
          isOcean,
          rank: Number(props.scalerank ?? 2),
          xy,
          angle
        });
      }
      return labels;
    }

    /**
     * Project Natural Earth admin-1 internal state/province border lines for the
     * requested country codes (e.g. ["USA", "CAN"]), aligned to each country's exact loop.
     */
    function projectStateBorders(geojson, countryByCode, lookupCountryAt, allowedCodes = ["USA", "CAN"]) {
      const borders = [];
      if (!geojson || !geojson.features) return borders;
      const allowed = new Set(allowedCodes);

      for (const feat of geojson.features) {
        const props = feat.properties || {};
        const code = props.ADM0_A3 || props.adm0_a3 || "";
        if (!allowed.has(code)) continue;
        const geom = feat.geometry;
        if (!geom) continue;
        const lines = geom.type === "LineString"
          ? [geom.coordinates]
          : geom.type === "MultiLineString"
            ? geom.coordinates
            : [];
        if (!lines.length) continue;

        const midLine = lines[0];
        const midPt = midLine[Math.floor(midLine.length / 2)];
        if (!midPt) continue;

        const spatialMatch = lookupCountryAt ? lookupCountryAt(midPt[0], midPt[1]) : null;
        const cInfo = spatialMatch || (countryByCode && countryByCode[code]) || null;
        const [oblMidLon, oblMidLat] = worldToObliqueRad(midPt[0] * DEG2RAD, midPt[1] * DEG2RAD);
        const refLonRad = cInfo
          ? cInfo.refLonRad
          : centralLonRad + wrapRad(oblMidLon - centralLonRad);
        const k = cInfo
          ? cInfo.assignedLoop
          : nominalLoop(oblMidLon, oblMidLat);

        const uAnchor = cInfo ? (cInfo.uAnchor ?? null) : null;
        const projectedLines = [];
        for (const coords of lines) {
          if (coords.length < 2) continue;
          const oblCoords = isOblique ? ringToObliqueDeg(coords, false) : coords;
          const unwrapped = unwrapRingToRad(oblCoords, refLonRad, false);
          const dense = [];
          const maxStep = 1.5 * DEG2RAD;
          for (let i = 0; i < unwrapped.length - 1; i++) {
            const a = unwrapped[i];
            const b = unwrapped[i + 1];
            dense.push(a);
            const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / maxStep));
            for (let s = 1; s < n; s++) {
              const f = s / n;
              dense.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
            }
          }
          dense.push(unwrapped[unwrapped.length - 1]);
          projectedLines.push(dense.map(([lo, la]) => lonLatToXY(lo, la, k, uAnchor)));
        }

        if (projectedLines.length) {
          borders.push({ code, lines: projectedLines });
        }
      }
      return borders;
    }

    /**
     * Place classic compass roses in open ocean basins, each rotated to point
     * in the exact local geographic True North direction of the projection.
     */
    function buildOceanCompasses() {
      const spots = isOblique
        ? [
            { name: "East Pacific", lon: -127.5, lat: 7.5 },
            { name: "South Pacific", lon: -142.5, lat: -52.5 },
            { name: "Indian Ocean", lon: 67.5, lat: -37.5 }
          ]
        : [
            { name: "North Pacific", lon: -157.5, lat: 37.5 },
            { name: "South Pacific", lon: -157.5, lat: -37.5 },
            { name: "Southern Ocean", lon: -157.5, lat: -57.5 }
          ];
      const compasses = [];
      for (const s of spots) {
        const [oblLon0, oblLat0] = worldToObliqueRad(s.lon * DEG2RAD, s.lat * DEG2RAD);
        const [oblLonN, oblLatN] = worldToObliqueRad(s.lon * DEG2RAD, clamp(s.lat * DEG2RAD + 0.015, -HALF_PI + 0.001, HALF_PI - 0.001));
        const lonRad0 = centralLonRad + wrapRad(oblLon0 - centralLonRad);
        const lonRadN = lonRad0 + wrapRad(oblLonN - lonRad0);
        const k = nominalLoop(lonRad0, oblLat0);
        const p0 = lonLatToXY(lonRad0, oblLat0, k);
        const pN = lonLatToXY(lonRadN, oblLatN, k);
        const northDeg = (Math.atan2(pN[1] - p0[1], pN[0] - p0[0]) * 180) / Math.PI + 90;
        compasses.push({
          name: s.name,
          xy: p0,
          northDeg
        });
      }
      return compasses;
    }

    return {
      params: { loops, curvatureScale, centralLonRad, placementMode, rotationRad },
      spiral,
      lonLatToXY,
      computeBounds,
      buildOceanStripPolygon,
      buildGraticule,
      buildSpecialParallels,
      buildOceanCompasses,
      projectCountries,
      projectLakes,
      projectRivers,
      projectCities,
      projectMarineLabels,
      projectStateBorders
    };
  }

  global.EulerProjection = {
    createProjection
  };
})(typeof window !== "undefined" ? window : globalThis);
