// scripts/assert-contour-fit.ts
import { readFileSync } from "node:fs";

// src/app/editor/business/contour/algo/simplify.ts
var DEFAULT_SIMPLIFY_PX = 2;
var COLLINEAR_DEG = 4;
var segDist = (p, a, b) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};
var turnDeg = (a, b, c) => {
  const v1x = b.x - a.x, v1y = b.y - a.y, v2x = c.x - b.x, v2y = c.y - b.y;
  const den = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (!(den > 0)) return 0;
  return Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / den))) * 180 / Math.PI;
};
function signedAreaOf(ring) {
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}
var perimeterOf = (ring) => {
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    s += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return s;
};
function simplifyPolyline(pts, epsilon = DEFAULT_SIMPLIFY_PX) {
  const n = pts.length;
  if (n < 3) return pts.map((p) => ({ x: p.x, y: p.y }));
  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;
  const stack = [[0, n - 1]];
  while (stack.length) {
    const [i0, i1] = stack.pop();
    let dmax = 0;
    let idx = -1;
    for (let i = i0 + 1; i < i1; i++) {
      const d = segDist(pts[i], pts[i0], pts[i1]);
      if (d > dmax) {
        dmax = d;
        idx = i;
      }
    }
    if (idx >= 0 && dmax > epsilon) {
      keep[idx] = 1;
      stack.push([i0, idx], [idx, i1]);
    }
  }
  const out = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push({ x: pts[i].x, y: pts[i].y });
  return out;
}
function simplifyClosed(ring, epsilon) {
  const n = ring.length;
  let i0 = 0;
  let best = -1;
  for (let i = 0; i < n; i++) {
    const d = Math.hypot(ring[i].x - ring[0].x, ring[i].y - ring[0].y);
    if (d > best) {
      best = d;
      i0 = i;
    }
  }
  const rot = ring.slice(i0).concat(ring.slice(0, i0));
  let j = 0;
  best = -1;
  for (let i = 0; i < n; i++) {
    const d = Math.hypot(rot[i].x - rot[0].x, rot[i].y - rot[0].y);
    if (d > best) {
      best = d;
      j = i;
    }
  }
  if (j === 0) return rot.map((p) => ({ x: p.x, y: p.y }));
  const h1 = simplifyPolyline(rot.slice(0, j + 1), epsilon);
  const h2 = simplifyPolyline(rot.slice(j).concat([rot[0]]), epsilon);
  return h1.slice(0, -1).concat(h2.slice(0, -1));
}
function mergeCollinear(ring, epsilon) {
  const pts = ring.slice();
  let changed = true;
  while (changed && pts.length > 3) {
    changed = false;
    for (let i = 0; i < pts.length && pts.length > 3; i++) {
      const a = pts[(i - 1 + pts.length) % pts.length];
      const b = pts[i];
      const c = pts[(i + 1) % pts.length];
      if (turnDeg(a, b, c) < COLLINEAR_DEG && segDist(b, a, c) <= epsilon) {
        pts.splice(i, 1);
        changed = true;
        i -= 1;
      }
    }
  }
  return pts;
}
function correctArea(ring, targetAbsArea) {
  let cur = ring;
  for (let iter = 0; iter < 2; iter++) {
    const a = signedAreaOf(cur);
    const per = perimeterOf(cur);
    if (!(per > 0) || a === 0) return cur;
    const d = (targetAbsArea - Math.abs(a)) / per;
    if (Math.abs(d) < 1e-9) return cur;
    const s = a > 0 ? 1 : -1;
    const n = cur.length;
    cur = cur.map((p, i) => {
      const prev = cur[(i - 1 + n) % n];
      const next = cur[(i + 1) % n];
      const e1x = p.x - prev.x, e1y = p.y - prev.y, e2x = next.x - p.x, e2y = next.y - p.y;
      const l1 = Math.hypot(e1x, e1y) || 1;
      const l2 = Math.hypot(e2x, e2y) || 1;
      const n1x = s * e1y / l1, n1y = -s * e1x / l1;
      const n2x = s * e2y / l2, n2y = -s * e2x / l2;
      let mx = n1x + n2x;
      let my = n1y + n2y;
      const ml = Math.hypot(mx, my);
      if (!(ml > 1e-9)) return { x: p.x, y: p.y };
      mx /= ml;
      my /= ml;
      const k = d / Math.max(mx * n1x + my * n1y, 0.5);
      return { x: p.x + mx * k, y: p.y + my * k };
    });
  }
  return cur;
}
function simplifyRing(ring, opts = {}) {
  const epsilon = Number.isFinite(opts.epsilon) && opts.epsilon > 0 ? opts.epsilon : DEFAULT_SIMPLIFY_PX;
  let pts = ring.map((p) => ({ x: p.x, y: p.y }));
  if (pts.length > 1) {
    const f = pts[0];
    const l = pts[pts.length - 1];
    if (f.x === l.x && f.y === l.y) pts = pts.slice(0, -1);
  }
  if (pts.length < 4) return pts;
  const target = Math.abs(signedAreaOf(pts));
  let out = mergeCollinear(simplifyClosed(pts, epsilon), epsilon);
  if (out.length < 3 || out.length === pts.length) return pts;
  const k = out.findIndex((p) => p.x === pts[0].x && p.y === pts[0].y);
  if (k > 0) out = out.slice(k).concat(out.slice(0, k));
  if (opts.keepArea !== false) out = correctArea(out, target);
  return out;
}

// src/app/editor/business/contour/algo/fit.ts
var CORNER_DEG = 30;
var MAX_ARC_SWEEP_DEG = 90;
var LINE_SLACK = 1.15;
var ARC_RADIUS_SPREAD = 0.06;
var ARC_MIN_SWEEP_DEG = 20;
var finite = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
var dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
function stripClosing(ring) {
  if (ring.length < 2) return ring.map((p) => ({ x: p.x, y: p.y }));
  const f = ring[0];
  const l = ring[ring.length - 1];
  return f.x === l.x && f.y === l.y ? ring.slice(0, -1).map((p) => ({ x: p.x, y: p.y })) : ring.map((p) => ({ x: p.x, y: p.y }));
}
function turnDegAt(a, b, c) {
  const v1x = b.x - a.x, v1y = b.y - a.y;
  const v2x = c.x - b.x, v2y = c.y - b.y;
  const den = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (!(den > 0)) return 0;
  return Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / den))) * 180 / Math.PI;
}
function segDist2(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
function findCorners(ring, n) {
  const raw = [];
  for (let i = 0; i < n; i++) {
    const a = ring[(i - 1 + n) % n];
    const b = ring[i];
    const c = ring[(i + 1) % n];
    const deg = turnDegAt(a, b, c);
    if (deg > CORNER_DEG) raw.push({ i, deg });
  }
  const keep = [];
  for (let k = 0; k < raw.length; k++) {
    const cur = raw[k];
    const prev = raw[k - 1];
    const adjacent = prev !== void 0 && (cur.i - prev.i + n) % n <= 2;
    if (adjacent) {
      const at = keep.length - 1;
      if (prev && cur.deg > prev.deg) keep[at] = cur.i;
      continue;
    }
    keep.push(cur.i);
  }
  return keep;
}
function lineError(pts) {
  if (pts.length < 3) return 0;
  const a = pts[0];
  const b = pts[pts.length - 1];
  if (dist(a, b) < 1e-9) return 0;
  let m = 0;
  for (let i = 1; i < pts.length - 1; i++) m = Math.max(m, segDist2(pts[i], a, b));
  return m;
}
function fitCircleLS(pts) {
  if (pts.length < 3) return null;
  let Sx = 0, Sy = 0, Sxx = 0, Syy = 0, Sxy = 0;
  let Sx3 = 0, Sy3 = 0, Sx2y = 0, Sxy2 = 0, Sz = 0;
  for (const p of pts) {
    const x = p.x, y = p.y, x2 = x * x, y2 = y * y;
    Sx += x;
    Sy += y;
    Sxx += x2;
    Syy += y2;
    Sxy += x * y;
    Sx3 += x2 * x;
    Sy3 += y2 * y;
    Sx2y += x2 * y;
    Sxy2 += x * y2;
    Sz += x2 + y2;
  }
  const m = pts.length;
  const M = [
    [Sxx, Sxy, Sx, -(Sx3 + Sxy2)],
    [Sxy, Syy, Sy, -(Sx2y + Sy3)],
    [Sx, Sy, m, -Sz]
  ];
  const det = (a) => a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
  const D = det(M);
  if (!(Math.abs(D) > 1e-9)) return null;
  const Mx = [[M[0][3], M[0][1], M[0][2]], [M[1][3], M[1][1], M[1][2]], [M[2][3], M[2][1], M[2][2]]];
  const My = [[M[0][0], M[0][3], M[0][2]], [M[1][0], M[1][3], M[1][2]], [M[2][0], M[2][3], M[2][2]]];
  const Mz = [[M[0][0], M[0][1], M[0][3]], [M[1][0], M[1][1], M[1][3]], [M[2][0], M[2][1], M[2][3]]];
  const A = det(Mx) / D, B = det(My) / D, C = det(Mz) / D;
  const cx = -A / 2, cy = -B / 2;
  const r2 = cx * cx + cy * cy - C;
  if (!(r2 > 0)) return null;
  return { cx, cy, r: Math.sqrt(r2) };
}
function circleError(pts, c) {
  if (pts.length < 3) return null;
  let err = 0;
  let minR = Infinity;
  let maxR = -Infinity;
  for (const p of pts) {
    const d = Math.hypot(p.x - c.cx, p.y - c.cy);
    err = Math.max(err, Math.abs(d - c.r));
    if (d < minR) minR = d;
    if (d > maxR) maxR = d;
  }
  const ang = (p) => Math.atan2(p.y - c.cy, p.x - c.cx);
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    let d = ang(pts[i]) - ang(pts[i - 1]);
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    acc += d;
  }
  return {
    err,
    spread: c.r > 0 ? (maxR - minR) / c.r : 1,
    sweep: Math.abs(acc),
    cw: acc < 0
  };
}
function chordParams(pts) {
  const t = [0];
  for (let i = 1; i < pts.length; i++) t.push(t[i - 1] + dist(pts[i - 1], pts[i]));
  const total = t[t.length - 1] || 1;
  return t.map((v) => v / total);
}
function fitCubicFixedTangent(pts, t0, t3) {
  if (pts.length < 2) return null;
  const p0 = pts[0];
  const p3 = pts[pts.length - 1];
  const ts = chordParams(pts);
  let A11 = 0, A12 = 0, A22 = 0, b1 = 0, b2 = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const t = ts[i];
    const u = 1 - t;
    const f1 = 3 * u * u * t;
    const f2 = 3 * u * t * t;
    const v1x = f1 * t0.x, v1y = f1 * t0.y;
    const v2x = f2 * t3.x, v2y = f2 * t3.y;
    const bx = pts[i].x - (u * u * u * p0.x + 3 * u * u * t * p0.x + 3 * u * t * t * p3.x + t * t * t * p3.x);
    const by = pts[i].y - (u * u * u * p0.y + 3 * u * u * t * p0.y + 3 * u * t * t * p3.y + t * t * t * p3.y);
    A11 += v1x * v1x + v1y * v1y;
    A12 += v1x * v2x + v1y * v2y;
    A22 += v2x * v2x + v2y * v2y;
    b1 += v1x * bx + v1y * by;
    b2 += v2x * bx + v2y * by;
  }
  const det = A11 * A22 - A12 * A12;
  if (!(Math.abs(det) > 1e-12)) return null;
  let alpha = (b1 * A22 - b2 * A12) / det;
  let beta = (A11 * b2 - A12 * b1) / det;
  const chord = dist(p0, p3) || 1;
  const cap = chord * 0.55;
  alpha = Math.max(0, Math.min(cap, alpha));
  beta = Math.max(0, Math.min(cap, beta));
  const c1 = { x: p0.x + alpha * t0.x, y: p0.y + alpha * t0.y };
  const c2 = { x: p3.x + beta * t3.x, y: p3.y + beta * t3.y };
  let err = 0;
  for (let i = 1; i < pts.length - 1; i++) err = Math.max(err, dist(bezAt(p0, c1, c2, p3, ts[i]), pts[i]));
  return { p0, c1, c2, p3, err };
}
function bezAt(p0, c1, c2, p3, t) {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p3.y
  };
}
function tangentAt(pts, i, k = 2) {
  const n = pts.length;
  const a = pts[Math.max(0, i - k)];
  const b = pts[Math.min(n - 1, i + k)];
  const dx = b.x - a.x, dy = b.y - a.y;
  const l = Math.hypot(dx, dy) || 1;
  return { x: dx / l, y: dy / l };
}
function fitCubicChain(pts, tol, depth = 0) {
  if (pts.length < 2) return [];
  const t0 = tangentAt(pts, 0);
  const t3 = tangentAt(pts, pts.length - 1);
  const one = fitCubicFixedTangent(pts, t0, t3);
  if (one && (one.err <= tol || depth >= 4 || pts.length < 6)) {
    return [{ p0: one.p0, c1: one.c1, c2: one.c2, p3: one.p3 }];
  }
  let worst = Math.floor(pts.length / 2);
  let wm = -1;
  if (one) {
    const ts = chordParams(pts);
    for (let i = 1; i < pts.length - 1; i++) {
      const d = dist(bezAt(one.p0, one.c1, one.c2, one.p3, ts[i]), pts[i]);
      if (d > wm) {
        wm = d;
        worst = i;
      }
    }
  }
  worst = Math.max(2, Math.min(pts.length - 2, worst));
  if (pts.length < 5 || worst <= 1 || worst >= pts.length - 1) {
    if (one) return [{ p0: one.p0, c1: one.c1, c2: one.c2, p3: one.p3 }];
    return [{ p0: pts[0], c1: pts[0], c2: pts[pts.length - 1], p3: pts[pts.length - 1] }];
  }
  const left = fitCubicChain(pts.slice(0, worst + 1), tol, depth + 1);
  const right = fitCubicChain(pts.slice(worst), tol, depth + 1);
  return left.concat(right);
}
function fitSpan(pts, tol) {
  const n = pts.length;
  if (n < 2) return [];
  const first = pts[0];
  const last = pts[n - 1];
  const le = lineError(pts);
  if (le <= tol * LINE_SLACK) {
    return [{ kind: "line", err: le, a: { ...first }, b: { ...last } }];
  }
  if (n >= 3) {
    const c = fitCircleLS(pts);
    if (c) {
      const ce = circleError(pts, c);
      const sweepDeg = ce ? ce.sweep * 180 / Math.PI : 0;
      if (ce && ce.err <= tol && ce.spread <= ARC_RADIUS_SPREAD && sweepDeg >= ARC_MIN_SWEEP_DEG && sweepDeg <= 350) {
        const a0 = Math.atan2(first.y - c.cy, first.x - c.cx);
        const a1 = Math.atan2(last.y - c.cy, last.x - c.cx);
        return [{ kind: "arc", err: ce.err, cx: c.cx, cy: c.cy, r: c.r, a0, a1, cw: ce.cw }];
      }
    }
  }
  const chain = fitCubicChain(pts, tol);
  if (chain.length === 0) {
    return [{ kind: "line", err: le, a: { ...first }, b: { ...last } }];
  }
  return [{ kind: "cubic", err: 0, segs: chain }];
}
function fitRing(ring, opts = {}) {
  const tol = Math.max(0.5, finite(opts.tolPx) || 2);
  const pts = stripClosing(ring);
  const n = pts.length;
  const fallback = () => ({
    anchors: pts.map((p) => ({ x: p.x, y: p.y, type: "corner" })),
    arcs: [],
    maxDeviation: 0,
    corners: n,
    isCircle: false
  });
  if (n < 4) return fallback();
  const whole = fitCircleLS(pts);
  if (whole) {
    const we = circleError(pts.concat([pts[0]]), whole);
    const sweepDeg = we ? we.sweep * 180 / Math.PI : 0;
    if (we && we.err <= tol && we.spread <= ARC_RADIUS_SPREAD && sweepDeg > 320) {
      const anchors2 = arcToAnchors(whole.cx, whole.cy, whole.r, 0, Math.PI * 2, false);
      return {
        anchors: anchors2,
        arcs: [{ cx: whole.cx, cy: whole.cy, r: whole.r, a0: 0, a1: Math.PI * 2, cw: !!we.cw, full: true }],
        maxDeviation: we.err,
        corners: 0,
        isCircle: true
      };
    }
  }
  const corners = findCorners(pts, n);
  const cuts = corners.length >= 2 ? corners : [0];
  const prims = [];
  for (let s = 0; s < cuts.length; s++) {
    const from = cuts[s];
    const to = cuts[(s + 1) % cuts.length];
    const span = [];
    if (to > from) {
      for (let i = from; i <= to; i++) span.push(pts[i]);
    } else {
      for (let i = from; i < n; i++) span.push(pts[i]);
      for (let i = 0; i <= to; i++) span.push(pts[i]);
    }
    if (span.length < 2) continue;
    prims.push(...fitSpan(span, tol));
  }
  if (prims.length === 0) return fallback();
  const anchors = [];
  const arcs = [];
  let maxDev = 0;
  for (const p of prims) {
    maxDev = Math.max(maxDev, p.err);
    if (p.kind === "line") {
      pushAnchor(anchors, p.a, "corner");
      pushAnchor(anchors, p.b, "corner");
    } else if (p.kind === "arc") {
      arcs.push({ cx: p.cx, cy: p.cy, r: p.r, a0: p.a0, a1: p.a1, cw: p.cw, full: false });
      const seg = arcToAnchors(p.cx, p.cy, p.r, p.a0, p.a1, p.cw);
      for (const s of seg) pushAnchor(anchors, s, s.type === "corner" ? "corner" : "smooth", s.cpIn, s.cpOut);
    } else {
      for (let k = 0; k < p.segs.length; k++) {
        const s = p.segs[k];
        if (k === 0) pushAnchor(anchors, s.p0, "corner");
        const prev = anchors[anchors.length - 1];
        if (prev && prev.x === s.p0.x && prev.y === s.p0.y) {
          prev.cpOut = { x: s.c1.x - s.p0.x, y: s.c1.y - s.p0.y };
          if (prev.cpIn) prev.type = "smooth";
        }
        pushAnchor(anchors, s.p3, "smooth", { x: s.c2.x - s.p3.x, y: s.c2.y - s.p3.y }, void 0);
      }
    }
  }
  const merged = dedupeAnchors(anchors);
  if (merged.length < 3) return fallback();
  const cornerCount = merged.filter((a) => a.type === "corner").length;
  return { anchors: merged, arcs, maxDeviation: maxDev, corners: cornerCount, isCircle: false };
}
function pushAnchor(list, p, type, cpIn, cpOut) {
  const hit = list.find((a) => a.x === p.x && a.y === p.y);
  if (hit) {
    if (cpIn && !hit.cpIn) hit.cpIn = cpIn;
    if (cpOut && !hit.cpOut) hit.cpOut = cpOut;
    if (hit.type === "corner" && type === "smooth" && (hit.cpIn || hit.cpOut)) hit.type = "smooth";
    return;
  }
  const bp = { x: p.x, y: p.y, type };
  if (cpIn) bp.cpIn = cpIn;
  if (cpOut) bp.cpOut = cpOut;
  list.push(bp);
}
function dedupeAnchors(list) {
  const out = [];
  for (const a of list) {
    const prev = out[out.length - 1];
    if (prev && prev.x === a.x && prev.y === a.y) {
      if (a.cpIn && !prev.cpIn) prev.cpIn = a.cpIn;
      if (a.cpOut && !prev.cpOut) prev.cpOut = a.cpOut;
      if (prev.type === "corner" && (prev.cpIn || prev.cpOut)) prev.type = "smooth";
      continue;
    }
    out.push({ ...a });
  }
  if (out.length > 2) {
    const f = out[0], l = out[out.length - 1];
    if (f.x === l.x && f.y === l.y) {
      if (l.cpOut && !f.cpOut) f.cpOut = l.cpOut;
      if (l.cpIn && !f.cpIn) f.cpIn = l.cpIn;
      out.pop();
    }
  }
  return out;
}
function arcToAnchors(cx, cy, r, a0, a1, cw) {
  let span = a1 - a0;
  if (!cw) {
    while (span < 0) span += 2 * Math.PI;
  } else {
    while (span > 0) span -= 2 * Math.PI;
  }
  const total = Math.abs(span);
  if (!(total > 1e-9) || !(r > 0)) return [];
  const dir = span >= 0 ? 1 : -1;
  const pieces = Math.max(1, Math.ceil(total * 180 / Math.PI / MAX_ARC_SWEEP_DEG));
  const step = total / pieces * dir;
  const L = 4 / 3 * Math.tan(Math.abs(step) / 4) * r;
  const out = [];
  for (let i = 0; i <= pieces; i++) {
    const a = a0 + step * i;
    const px = cx + r * Math.cos(a);
    const py = cy + r * Math.sin(a);
    const tx = -Math.sin(a) * dir;
    const ty = Math.cos(a) * dir;
    const bp = { x: px, y: py, type: "smooth" };
    if (i > 0) bp.cpIn = { x: -tx * L, y: -ty * L };
    if (i < pieces) bp.cpOut = { x: tx * L, y: ty * L };
    out.push(bp);
  }
  return out;
}

// src/app/editor/business/contour/algo/bezier-utils.ts
var HANDLE_EPS = 1e-6;
function hasHandle(v) {
  return !!v && Math.hypot(v.x, v.y) > HANDLE_EPS;
}
function subdivideBezierCurve(p0, cp1, cp2, p1, segments = 20) {
  const points = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const t1 = 1 - t;
    const x = t1 ** 3 * p0.x + 3 * t1 ** 2 * t * cp1.x + 3 * t1 * t ** 2 * cp2.x + t ** 3 * p1.x;
    const y = t1 ** 3 * p0.y + 3 * t1 ** 2 * t * cp1.y + 3 * t1 * t ** 2 * cp2.y + t ** 3 * p1.y;
    points.push({ x, y });
  }
  return points;
}
function bezierContourToPolyline(contour, segmentsPerCurve = 20) {
  if (contour.length < 2) {
    return contour.map((p) => ({ x: p.x, y: p.y }));
  }
  const result = [];
  for (let i = 0; i < contour.length; i++) {
    const curr = contour[i];
    const next = contour[(i + 1) % contour.length];
    if (hasHandle(curr.cpOut) || hasHandle(next.cpIn)) {
      const cp1 = hasHandle(curr.cpOut) ? { x: curr.x + curr.cpOut.x, y: curr.y + curr.cpOut.y } : { x: curr.x, y: curr.y };
      const cp2 = hasHandle(next.cpIn) ? { x: next.x + next.cpIn.x, y: next.y + next.cpIn.y } : { x: next.x, y: next.y };
      const subdivided = subdivideBezierCurve(
        { x: curr.x, y: curr.y },
        cp1,
        cp2,
        { x: next.x, y: next.y },
        segmentsPerCurve
      );
      result.push(...subdivided.slice(0, -1));
    } else {
      result.push({ x: curr.x, y: curr.y });
    }
  }
  return result;
}

// scripts/assert-contour-fit.ts
var pass = 0;
var fails = [];
var ok = (name, cond, detail = "") => {
  if (cond) pass += 1;
  else fails.push(`${name}${detail ? `
    ${detail}` : ""}`);
};
function jaggedRect(w, h, step = 3, amp = 0.5) {
  const pts = [];
  const push = (x, y, nx, ny) => {
    const j = pts.length * 2654435761 % 1e3 / 1e3 - 0.5;
    pts.push({ x: x + nx * j * 2 * amp, y: y + ny * j * 2 * amp });
  };
  for (let x = 0; x < w; x += step) push(x, 0, 0, -1);
  for (let y = 0; y < h; y += step) push(w, y, 1, 0);
  for (let x = w; x > 0; x -= step) push(x, h, 0, 1);
  for (let y = h; y > 0; y -= step) push(0, y, -1, 0);
  return pts;
}
function jaggedCircle(cx, cy, r, degStep = 3, amp = 0.5) {
  const pts = [];
  let i = 0;
  for (let a = 0; a < 360; a += degStep) {
    const rad = a * Math.PI / 180;
    const j = (i++ * 40503 % 1e3 / 1e3 - 0.5) * 2 * amp;
    pts.push({ x: cx + (r + j) * Math.cos(rad), y: cy + (r + j) * Math.sin(rad) });
  }
  return pts;
}
function jaggedL(step = 3, amp = 0.5) {
  const V = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 40 },
    { x: 40, y: 40 },
    { x: 40, y: 100 },
    { x: 0, y: 100 }
  ];
  const pts = [];
  let i = 0;
  for (let e = 0; e < V.length; e++) {
    const a = V[e], b = V[(e + 1) % V.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const nx = (b.y - a.y) / len, ny = -(b.x - a.x) / len;
    for (let s = 0; s < len; s += step) {
      const t = s / len;
      const j = (i++ * 2246822519 % 1e3 / 1e3 - 0.5) * 2 * amp;
      pts.push({ x: a.x + (b.x - a.x) * t + nx * j, y: a.y + (b.y - a.y) * t + ny * j });
    }
  }
  return pts;
}
function maxDeviation(ring, fitted) {
  let worst = 0;
  for (const p of ring) {
    let best = Infinity;
    for (let i = 0; i < fitted.length; i++) {
      const a = fitted[i], b = fitted[(i + 1) % fitted.length];
      best = Math.min(best, segDist3(p, a, b));
    }
    worst = Math.max(worst, best);
  }
  return worst;
}
function segDist3(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
var anchorsToPoly = (r) => bezierContourToPolyline(r.anchors, 24);
{
  const ring = jaggedRect(120, 80);
  const r = fitRing(ring, { tolPx: 2 });
  const poly = anchorsToPoly(r);
  ok("1.1 \u77E9\u5F62\u951A\u70B9\u6781\u5C11\uFF08\u226412\uFF0C\u4E0D\u662F\u51E0\u767E\uFF09", r.anchors.length <= 12, `\u5B9E\u9645 ${r.anchors.length}\uFF08\u539F ${ring.length} \u70B9\uFF09`);
  ok("1.2 \u56DB\u4E2A\u89D2\u90FD\u5224\u6210 corner", r.anchors.filter((a) => a.type === "corner").length >= 4, `corner=${r.anchors.filter((a) => a.type === "corner").length}`);
  ok(
    "1.3 \u9762\u79EF\u4E0D\u7F29\u6C34\uFF08\xB13%\uFF09",
    Math.abs(Math.abs(signedAreaOf(poly)) - Math.abs(signedAreaOf(ring))) / Math.abs(signedAreaOf(ring)) < 0.03,
    `\u62DF\u5408 ${Math.abs(signedAreaOf(poly)).toFixed(0)} vs \u539F ${Math.abs(signedAreaOf(ring)).toFixed(0)}`
  );
  ok("1.4 \u952F\u9F7F\u88AB\u538B\u8FDB\u5BB9\u5DEE\uFF08\u6700\u5927\u504F\u5DEE \u2264 2.5px\uFF09", maxDeviation(ring, poly) <= 2.5, `\u6700\u5927\u504F\u5DEE ${maxDeviation(ring, poly).toFixed(2)}px`);
  ok("1.5 \u65E0\u5706\u5F27\u8BEF\u5224\uFF08\u77E9\u5F62\u4E0D\u8BE5\u51FA ARC\uFF09", r.arcs.length === 0, `arcs=${r.arcs.length}`);
}
{
  const ring = jaggedCircle(100, 100, 60);
  const r = fitRing(ring, { tolPx: 2 });
  ok("2.1 \u8BC6\u522B\u4E3A\u6574\u5706", r.isCircle, `isCircle=${r.isCircle} anchors=${r.anchors.length}`);
  ok("2.2 \u53EA\u6709\u4E00\u4E2A ARC \u4E14\u662F full", r.arcs.length === 1 && r.arcs[0].full === true, JSON.stringify(r.arcs.map((a) => ({ full: a.full, r: +a.r.toFixed(1) }))));
  ok("2.3 \u534A\u5F84 \u2248 60\uFF08\xB12\uFF09", r.arcs.length === 1 && Math.abs(r.arcs[0].r - 60) <= 2, r.arcs[0] ? `r=${r.arcs[0].r.toFixed(2)}` : "\u65E0\u5F27");
  ok("2.4 \u5706\u5FC3 \u2248 (100,100)", r.arcs.length === 1 && Math.hypot(r.arcs[0].cx - 100, r.arcs[0].cy - 100) <= 2, r.arcs[0] ? `c=(${r.arcs[0].cx.toFixed(1)},${r.arcs[0].cy.toFixed(1)})` : "\u65E0\u5F27");
  ok("2.5 \u951A\u70B9\u5C11\uFF08\u22648\uFF0CKAPPA \u56DB\u6BB5\uFF09", r.anchors.length <= 8, `\u5B9E\u9645 ${r.anchors.length}`);
  ok(
    "2.6 \u9762\u79EF \u2248 \u03C0r\xB2\uFF08\xB13%\uFF09",
    Math.abs(Math.abs(signedAreaOf(anchorsToPoly(r))) - Math.PI * 3600) / (Math.PI * 3600) < 0.03,
    `\u62DF\u5408 ${Math.abs(signedAreaOf(anchorsToPoly(r))).toFixed(0)} vs \u7406\u8BBA ${(Math.PI * 3600).toFixed(0)}`
  );
}
{
  const ring = jaggedL();
  const r = fitRing(ring, { tolPx: 2 });
  ok("3.1 L \u5F62\u951A\u70B9 \u2264 14", r.anchors.length <= 14, `\u5B9E\u9645 ${r.anchors.length}\uFF08\u539F ${ring.length} \u70B9\uFF09`);
  ok("3.2 \u516D\u4E2A\u89D2\u90FD\u5224 corner\uFF08\u51F9\u89D2\u4E5F\u7B97\uFF09", r.anchors.filter((a) => a.type === "corner").length >= 6, `corner=${r.anchors.filter((a) => a.type === "corner").length}`);
  ok("3.3 \u952F\u9F7F\u538B\u8FDB\u5BB9\u5DEE\uFF08\u22642.5px\uFF09", maxDeviation(ring, anchorsToPoly(r)) <= 2.5, `\u6700\u5927\u504F\u5DEE ${maxDeviation(ring, anchorsToPoly(r)).toFixed(2)}px`);
  ok("3.4 \u4E0D\u8BEF\u5224\u6210\u5706", !r.isCircle && r.arcs.length === 0, `isCircle=${r.isCircle} arcs=${r.arcs.length}`);
}
{
  const tri = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 8 }, { x: 0, y: 0 }];
  const r = fitRing(tri, { tolPx: 2 });
  ok("4.1 \u70B9\u592A\u5C11\uFF08<4\uFF09\u539F\u6837\u8FD4\u56DE corner", r.anchors.length === 3 && r.anchors.every((a) => a.type === "corner"), JSON.stringify(r.anchors.map((a) => a.type)));
  const two = [{ x: 0, y: 0 }, { x: 5, y: 5 }];
  ok("4.2 \u4E24\u70B9\u73AF\u4E0D\u629B\u9519", (() => {
    try {
      fitRing(two, { tolPx: 2 });
      return true;
    } catch {
      return false;
    }
  })());
  const allSame = Array.from({ length: 20 }, () => ({ x: 3, y: 4 }));
  ok("4.3 \u5168\u91CD\u5408\u70B9\u4E0D\u629B\u9519\u3001\u4E0D\u4EA7\u51FA NaN", (() => {
    try {
      const x = fitRing(allSame, { tolPx: 2 });
      return x.anchors.every((a) => Number.isFinite(a.x) && Number.isFinite(a.y));
    } catch {
      return false;
    }
  })());
}
{
  const raw = jaggedRect(160, 120, 2, 0.8);
  const ring = simplifyRing(raw, { epsilon: 2 });
  const a2 = fitRing(ring, { tolPx: 2 }).anchors.length;
  const a6 = fitRing(ring, { tolPx: 6 }).anchors.length;
  ok("5.1 \u5BB9\u5DEE 6px \u7684\u951A\u70B9 \u2264 \u5BB9\u5DEE 2px", a6 <= a2, `tol2=${a2} tol6=${a6}`);
  ok(
    "5.2 \u62DF\u5408\u540E\u951A\u70B9\u8FDC\u5C11\u4E8E\u7CBE\u7B80\u540E\u70B9\u6570",
    a2 <= Math.max(8, ring.length / 3) && a6 <= Math.max(8, ring.length / 3),
    `\u7CBE\u7B80\u540E ${ring.length}\uFF0Ctol2=${a2}\uFF0Ctol6=${a6}`
  );
  ok("5.3 \u76F8\u5BF9\u539F\u59CB\u70B9\u6570\u4ECD\u662F\u6570\u91CF\u7EA7\u4E0B\u964D", a2 < raw.length / 10, `\u539F ${raw.length} \u2192 \u7CBE\u7B80 ${ring.length} \u2192 \u62DF\u5408 ${a2}`);
}
{
  const fixture = JSON.parse(readFileSync(new URL("./fixtures/contour-rings-real.json", import.meta.url), "utf8"));
  let sumBefore = 0, sumAfter = 0;
  const rows = [];
  for (const f of fixture.rings) {
    const raw = f.ring.map((p) => ({ x: p[0], y: p[1] }));
    const simp = simplifyRing(raw, { epsilon: 2 });
    const r = fitRing(simp, { tolPx: 2 });
    sumBefore += raw.length;
    sumAfter += r.anchors.length;
    const dev = maxDeviation(simp, anchorsToPoly(r));
    const areaBefore = Math.abs(signedAreaOf(simp));
    const areaAfter = Math.abs(signedAreaOf(anchorsToPoly(r)));
    const drift = areaBefore > 0 ? Math.abs(areaAfter - areaBefore) / areaBefore : 0;
    rows.push(`  ${f.img.padEnd(10)} \u539F${String(raw.length).padStart(5)} \u2192 \u7CBE\u7B80${String(simp.length).padStart(4)} \u2192 \u62DF\u5408${String(r.anchors.length).padStart(3)}  \u504F\u5DEE${dev.toFixed(1)}px  \u9762\u79EF\u6F02${(drift * 100).toFixed(1)}%  \u5F27${r.arcs.length}`);
    ok(`6.${rows.length} ${f.img} \u62DF\u5408\u540E\u951A\u70B9 \u2264 \u7CBE\u7B80\u540E\u70B9\u6570`, r.anchors.length <= simp.length, `${r.anchors.length} vs ${simp.length}`);
    ok(`6.${rows.length}b ${f.img} \u9762\u79EF\u6F02\u79FB \u2264 5%`, drift <= 0.05, `\u6F02\u79FB ${(drift * 100).toFixed(2)}%`);
  }
  console.log("\n\u2500\u2500 \u771F\u5B9E\u5939\u5177\u9010\u6761 \u2500\u2500");
  for (const line of rows) console.log(line);
  ok("6.9 \u771F\u5B9E\u4EF6\u5408\u8BA1\u951A\u70B9\u964D\u5230\u539F\u59CB\u7684 5% \u4EE5\u4E0B", sumAfter / sumBefore < 0.05, `\u539F ${sumBefore} \u2192 \u62DF\u5408 ${sumAfter}\uFF08${(sumAfter / sumBefore * 100).toFixed(2)}%\uFF09`);
}
{
  const ring = [];
  for (let i = 0; i < 40; i++) {
    const a = i / 40 * Math.PI;
    ring.push({ x: 100 + 80 * Math.cos(a), y: 100 + 80 * Math.sin(a) });
  }
  const r = fitRing(ring, { tolPx: 1.5 });
  ok("7.1 \u7F13\u6298\uFF08\u6BCF\u70B9 <10\xB0\uFF09\u4E0D\u88AB\u8BEF\u5224\u6210\u51E0\u5341\u4E2A\u89D2", r.corners <= 4, `corners=${r.corners}\uFF0840 \u70B9\uFF0C\u6BCF\u70B9\u7EA6 4.5\xB0\uFF09`);
  ok("7.2 \u62D0\u89D2\u9608\u503C\u5E38\u91CF\u5B58\u5728\u4E14\u5408\u7406\uFF0820~45\xB0\uFF09", CORNER_DEG >= 20 && CORNER_DEG <= 45, `CORNER_DEG=${CORNER_DEG}`);
}
console.log(`
\u8F6E\u5ED3\u51E0\u4F55\u62DF\u5408\uFF1A${pass} \u901A\u8FC7 / ${fails.length} \u5931\u8D25`);
for (const f of fails) console.log(`  \u2717 ${f}`);
process.exit(fails.length ? 1 : 0);
