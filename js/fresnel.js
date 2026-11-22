/**
 * Exact Isometric Euler Spiral (Spherical Peel / Clothoid) Integrator.
 *
 * Unrolls an L-loop spherical helix
 *   phi(u) = (pi / L) * u,   lambda(u) = 2 * pi * u,   u in [-L/2, +L/2]
 * from the unit sphere onto the Euclidean plane while preserving BOTH
 * exact spherical arc length ds and exact geodesic curvature kappa_g(s).
 *
 * Because kappa_g(s) = tan(phi) ~ s / (2L) near the equator and grows
 * monotonically toward the poles, the unrolled centerline forms a classic
 * double-ended Euler (Cornu) spiral with asymptotically zero map distortion.
 */

(function (global) {
  "use strict";

  const TWO_PI = Math.PI * 2;

  /**
   * Build a high-accuracy RK4 lookup table for the isometric unrolled spiral
   * on u in [0, L/2] (extended by exact antisymmetry to [-L/2, +L/2]).
   *
   * @param {number} loops - Total number of loops L from South Pole to North Pole.
   * @param {number} curvatureScale - 1.0 = exact isometric unrolling (0% centerline distortion).
   *                                  Slightly < 1.0 gently opens the spiral for extra gap clearance.
   * @param {number} steps - RK4 integration steps for the northern half.
   */
  function buildIsometricSpiral(loops, curvatureScale = 1.0, slopeSign = 1, steps = 2400) {
    const L = Math.max(1.0, loops);
    const halfL = L * 0.5;
    const wPhi = slopeSign * (Math.PI / L);
    const wLam = TWO_PI;
    const du = halfL / steps;

    const xs = new Float64Array(steps + 1);
    const ys = new Float64Array(steps + 1);
    const ss = new Float64Array(steps + 1);
    const thetas = new Float64Array(steps + 1);

    function deriv(u, th) {
      const phi = wPhi * u;
      const cphi = Math.cos(phi);
      const sphi = Math.sin(phi);
      const vs = Math.sqrt(wPhi * wPhi + (wLam * cphi) * (wLam * cphi));
      // Exact geodesic curvature * speed: d(theta)/du = kg * vs
      const dth = curvatureScale * wLam * sphi * (1.0 + (wPhi * wPhi) / (vs * vs));
      const dx = vs * Math.cos(th);
      const dy = vs * Math.sin(th);
      return [dth, dx, dy, vs];
    }

    for (let i = 0; i < steps; i++) {
      const u0 = i * du;
      const th0 = thetas[i];
      const k1 = deriv(u0, th0);
      const k2 = deriv(u0 + 0.5 * du, th0 + 0.5 * du * k1[0]);
      const k3 = deriv(u0 + 0.5 * du, th0 + 0.5 * du * k2[0]);
      const k4 = deriv(u0 + du, th0 + du * k3[0]);

      thetas[i + 1] = th0 + (du / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
      xs[i + 1] = xs[i] + (du / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
      ys[i + 1] = ys[i] + (du / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
      ss[i + 1] = ss[i] + (du / 6) * (k1[3] + 2 * k2[3] + 2 * k3[3] + k4[3]);
    }

    /**
     * Sample the 2D unrolled centerline frame { x, y, s, theta, tx, ty, nx, ny } at any u in [-L/2, +L/2].
     */
    function sample(u) {
      const sgn = u < 0 ? -1 : 1;
      let au = Math.abs(u);
      if (au > halfL) au = halfL;

      const fi = au / du;
      const i0 = Math.min(steps - 1, fi | 0);
      const f = fi - i0;
      const f1 = 1 - f;

      const x = sgn * (f1 * xs[i0] + f * xs[i0 + 1]);
      const y = sgn * (f1 * ys[i0] + f * ys[i0 + 1]);
      const s = sgn * (f1 * ss[i0] + f * ss[i0 + 1]);
      const theta = f1 * thetas[i0] + f * thetas[i0 + 1];
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      return {
        x,
        y,
        s,
        theta,
        tx: cosT,
        ty: sinT,
        nx: -sinT,
        ny: cosT
      };
    }

    return {
      loops: L,
      halfL,
      wPhi,
      wLam,
      totalHalfTurns: thetas[steps] / TWO_PI,
      sample
    };
  }

  global.EulerSpiral = {
    buildIsometricSpiral
  };
})(typeof window !== "undefined" ? window : globalThis);
