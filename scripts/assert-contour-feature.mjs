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
function simplifyClosedProtected(ring, epsilon) {
  const coarse = simplifyClosed(ring, epsilon);
  const n = ring.length;
  if (coarse.length < 4 || n < 4) return coarse;
  const at = /* @__PURE__ */ new Map();
  for (let i = 0; i < n; i++) {
    const k = `${ring[i].x}|${ring[i].y}`;
    if (!at.has(k)) at.set(k, i);
  }
  const seen = /* @__PURE__ */ new Set();
  for (const t of coarse) {
    const k = at.get(`${t.x}|${t.y}`);
    if (k !== void 0) seen.add(k);
  }
  const cuts = [...seen].sort((a, b) => a - b);
  if (cuts.length < 3) return coarse;
  const out = [];
  for (let s = 0; s < cuts.length; s++) {
    const a = cuts[s];
    const b = cuts[(s + 1) % cuts.length];
    const seg = [];
    if (b > a) {
      for (let i = a; i <= b; i++) seg.push(ring[i]);
    } else {
      for (let i = a; i < n; i++) seg.push(ring[i]);
      for (let i = 0; i <= b; i++) seg.push(ring[i]);
    }
    const sm = simplifyPolyline(seg, epsilon);
    for (let i = out.length === 0 ? 0 : 1; i < sm.length; i++) out.push(sm[i]);
  }
  if (out.length > 1) {
    const f = out[0];
    const l = out[out.length - 1];
    if (f.x === l.x && f.y === l.y) out.pop();
  }
  return out.length >= 3 ? out : coarse;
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
  const reduced = opts.protectCorners === false ? simplifyClosed(pts, epsilon) : simplifyClosedProtected(pts, epsilon);
  let out = mergeCollinear(reduced, epsilon);
  if (out.length < 3 || out.length === pts.length) return pts;
  const k = out.findIndex((p) => p.x === pts[0].x && p.y === pts[0].y);
  if (k > 0) out = out.slice(k).concat(out.slice(0, k));
  if (opts.keepArea !== false) out = correctArea(out, target);
  return out;
}

// scripts/assert-contour-feature.ts
var seed = 999;
var jit = () => {
  seed = seed * 1103515245 + 12345 & 2147483647;
  return seed / 2147483647 - 0.5;
};
function trace(V, step = 1) {
  const pts = [];
  for (let e = 0; e < V.length; e++) {
    const a = V[e], b = V[(e + 1) % V.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    for (let s = 0; s < len; s += step) {
      const t = s / len;
      pts.push({ x: a.x + (b.x - a.x) * t + jit(), y: a.y + (b.y - a.y) * t + jit() });
    }
  }
  return pts;
}
var V_TAB = [
  { x: 0, y: 0 },
  { x: 560, y: 0 },
  { x: 560, y: -3 },
  { x: 580, y: -3 },
  { x: 580, y: 0 },
  { x: 600, y: 0 },
  { x: 600, y: 100 },
  { x: 0, y: 100 }
];
var V_NOTCH = [{ x: 0, y: 0 }, { x: 600, y: 0 }, { x: 600, y: 100 }];
for (let x = 600; x >= 0; x -= 40) {
  V_NOTCH.push({ x, y: 100 });
  V_NOTCH.push({ x: x - 20, y: 95 });
  V_NOTCH.push({ x: x - 40, y: 100 });
}
var turn = (a, b, c) => {
  const v1x = b.x - a.x, v1y = b.y - a.y, v2x = c.x - b.x, v2y = c.y - b.y;
  const d = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  return d > 0 ? Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / d))) * 180 / Math.PI : 0;
};
var feats = (r) => {
  const n = r.length;
  let c = 0;
  for (let i = 0; i < n; i++) {
    const a = r[(i - 1 + n) % n], b = r[i], d = r[(i + 1) % n];
    if (turn(a, b, d) < 30) continue;
    if (Math.hypot(b.x - a.x, b.y - a.y) < 4 && Math.hypot(d.x - b.x, d.y - b.y) < 4) continue;
    c++;
  }
  return c;
};
for (const [name, V, expect] of [["\u7A81\u51FA\u89D2\u53F0\u9636", V_TAB, 2], ["V \u5F62\u526A\u53E3\u4E00\u6392", V_NOTCH, 14]]) {
  const raw = trace(V);
  const off = simplifyRing(raw, { epsilon: 2, protectCorners: false });
  const on = simplifyRing(raw, { epsilon: 2, protectCorners: true });
  console.log(`
\u3010${name}\u3011\u539F\u59CB ${raw.length} \u70B9\uFF0C\u7406\u60F3\u7279\u5F81\u89D2 ${expect} \u4E2A`);
  console.log(`  \u5173\u4FDD\u62A4(\u65E7\u7248): ${off.length} \u70B9\uFF0C\u7279\u5F81\u89D2 ${feats(off)} \u4E2A`);
  console.log(`  \u5F00\u4FDD\u62A4(\u65B0\u7248): ${on.length} \u70B9\uFF0C\u7279\u5F81\u89D2 ${feats(on)} \u4E2A`);
  console.log(`  \u2192 \u65B0\u7248\u6BD4\u65E7\u7248\u591A\u4FDD\u4F4F ${feats(on) - feats(off)} \u4E2A\u7279\u5F81\u89D2${feats(on) >= expect ? " \u2705" : " \u26A0 \u4ECD\u4E0D\u8DB3"}`);
}
