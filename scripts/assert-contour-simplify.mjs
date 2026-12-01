// scripts/assert-contour-simplify.ts
import { readFileSync } from "node:fs";

// src/app/editor/business/contour/algo/simplify.ts
var DEFAULT_SIMPLIFY_PX = 2;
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
var CORNER_KEEP_DEG = 30;
function straightTol(chord, epsilon) {
  void chord;
  return epsilon + 0.6;
}
function cornerIndices(ring, epsilon) {
  const n = ring.length;
  const out = [];
  if (n < 4) return out;
  const minEdge = Math.max(4, epsilon);
  for (let i = 0; i < n; i++) {
    const a = ring[(i - 1 + n) % n];
    const b = ring[i];
    const c = ring[(i + 1) % n];
    if (turnDeg(a, b, c) < CORNER_KEEP_DEG) continue;
    if (Math.hypot(b.x - a.x, b.y - a.y) < minEdge && Math.hypot(c.x - b.x, c.y - b.y) < minEdge) continue;
    out.push(i);
  }
  return out;
}
function simplifyClosedProtected(ring, epsilon) {
  const coarse = simplifyClosed(ring, epsilon);
  const n = coarse.length;
  if (n < 4) return coarse;
  const cs = cornerIndices(coarse, epsilon);
  if (cs.length < 2) return coarse;
  let oMinX = 0, oMaxX = 0, oMinY = 0, oMaxY = 0;
  for (let i = 1; i < ring.length; i++) {
    if (ring[i].x < ring[oMinX].x) oMinX = i;
    if (ring[i].x > ring[oMaxX].x) oMaxX = i;
    if (ring[i].y < ring[oMinY].y) oMinY = i;
    if (ring[i].y > ring[oMaxY].y) oMaxY = i;
  }
  const extreme = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const p = coarse[i];
    for (const oi of [oMinX, oMaxX, oMinY, oMaxY]) {
      if (p.x === ring[oi].x && p.y === ring[oi].y) extreme[i] = 1;
    }
  }
  const keep = new Uint8Array(n);
  for (const i of cs) keep[i] = 1;
  keep[0] = 1;
  for (let s = 0; s < cs.length; s++) {
    const a = cs[s];
    const b = cs[(s + 1) % cs.length];
    const idx = [];
    if (b > a) {
      for (let i = a; i <= b; i++) idx.push(i);
    } else {
      for (let i = a; i < n; i++) idx.push(i);
      for (let i = 0; i <= b; i++) idx.push(i);
    }
    if (idx.length < 3) continue;
    const A = coarse[idx[0]];
    const B = coarse[idx[idx.length - 1]];
    const dx = B.x - A.x;
    const dy = B.y - A.y;
    const chord = Math.hypot(dx, dy);
    if (!(chord > 8)) {
      for (const i of idx) keep[i] = 1;
      continue;
    }
    const nx = -dy / chord;
    const ny = dx / chord;
    let maxDev = 0;
    for (let k = 1; k < idx.length - 1; k++) {
      const p = coarse[idx[k]];
      const d = Math.abs((p.x - A.x) * nx + (p.y - A.y) * ny);
      if (d > maxDev) maxDev = d;
    }
    if (maxDev > straightTol(chord, epsilon)) {
      for (let k = 1; k < idx.length - 1; k++) keep[idx[k]] = 1;
    }
  }
  for (let i = 0; i < n; i++) if (extreme[i]) keep[i] = 1;
  const out = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push({ x: coarse[i].x, y: coarse[i].y });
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
      if (segDist(b, a, c) <= epsilon) {
        pts.splice(i, 1);
        changed = true;
        i -= 1;
      }
    }
  }
  return pts;
}
function correctArea(ring, targetAbsArea, keepIdx) {
  let cur = ring;
  for (let iter = 0; iter < 8; iter++) {
    const a = signedAreaOf(cur);
    const per = perimeterOf(cur);
    if (!(per > 0) || a === 0) return cur;
    const d = (targetAbsArea - Math.abs(a)) / per;
    if (Math.abs(d) < 1e-4) return cur;
    const s = a > 0 ? 1 : -1;
    const n = cur.length;
    cur = cur.map((p, i) => {
      if (keepIdx && keepIdx[i]) return { x: p.x, y: p.y };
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
  if (opts.keepArea !== false) {
    const aNow = Math.abs(signedAreaOf(out));
    const inward = aNow > target;
    let frozen;
    if (inward) {
      const m = out.length;
      let eMinX = 0, eMaxX = 0, eMinY = 0, eMaxY = 0;
      for (let i = 1; i < m; i++) {
        if (out[i].x < out[eMinX].x) eMinX = i;
        if (out[i].x > out[eMaxX].x) eMaxX = i;
        if (out[i].y < out[eMinY].y) eMinY = i;
        if (out[i].y > out[eMaxY].y) eMaxY = i;
      }
      frozen = new Uint8Array(m);
      frozen[eMinX] = 1;
      frozen[eMaxX] = 1;
      frozen[eMinY] = 1;
      frozen[eMaxY] = 1;
    }
    out = correctArea(out, target, frozen);
  }
  return out;
}

// src/app/editor/business/contour/algo/d3-contour-lite.ts
var e10 = Math.sqrt(50);
var e5 = Math.sqrt(10);
var e2 = Math.sqrt(2);

// src/app/editor/business/contour/algo/vision.ts
function getMinAreaRect(points) {
  if (points.length < 3) return null;
  let minArea = Infinity;
  let bestRect = null;
  const step = Math.max(1, Math.floor(points.length / 200));
  const sampled = points.filter((_, i) => i % step === 0);
  for (let angle = 0; angle < 90; angle++) {
    const rad = angle * Math.PI / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    for (const p of sampled) {
      const rx = p.x * cos - p.y * sin;
      const ry = p.x * sin + p.y * cos;
      if (rx < minX) minX = rx;
      if (rx > maxX) maxX = rx;
      if (ry < minY) minY = ry;
      if (ry > maxY) maxY = ry;
    }
    const w = maxX - minX;
    const h2 = maxY - minY;
    const area = w * h2;
    if (area < minArea) {
      minArea = area;
      const cx_rot = (minX + maxX) / 2;
      const cy_rot = (minY + maxY) / 2;
      const cx = cx_rot * cos + cy_rot * sin;
      const cy = -cx_rot * sin + cy_rot * cos;
      bestRect = {
        cx,
        cy,
        width: w,
        height: h2,
        angle
      };
    }
  }
  return bestRect;
}

// src/app/editor/business/contour/algo/bezier-utils.ts
var HANDLE_EPS = 1e-6;
function hasHandle(v) {
  return !!v && Math.hypot(v.x, v.y) > HANDLE_EPS;
}
function typeToSmooth(t) {
  return t === "smooth" || t === "smooth";
}
function toSmoothFlags(points) {
  return points.map((p) => {
    if (p.type === "corner") return false;
    if (typeToSmooth(p.type)) return true;
    return hasHandle(p.cpIn) || hasHandle(p.cpOut);
  });
}
function convertToSimplePoints(bezierPoints) {
  return bezierPoints.map((bp) => ({ x: bp.x, y: bp.y }));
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

// src/app/editor/business/contour/algo/pathModel.ts
var COINCIDENCE_EPS = 1e-8;
var HANDLE_EPS2 = 1e-6;
function hasHandle2(v) {
  return !!v && Math.hypot(v.x, v.y) > HANDLE_EPS2;
}
function isCoincident(a, b) {
  return Math.abs(a.x - b.x) < COINCIDENCE_EPS && Math.abs(a.y - b.y) < COINCIDENCE_EPS;
}
function anchorsToCommands(anchors, closed) {
  if (anchors.length === 0) return [];
  const cmds = [{ command: "move-to", params: { x: anchors[0].x, y: anchors[0].y } }];
  const push = (a, b) => {
    const aOut = hasHandle2(a.cpOut);
    const bIn = hasHandle2(b.cpIn);
    if (!aOut && !bIn) {
      cmds.push({ command: "line-to", params: { x: b.x, y: b.y } });
      return;
    }
    cmds.push({
      command: "curve-to",
      params: {
        x: b.x,
        y: b.y,
        c1x: aOut ? a.x + a.cpOut.x : a.x,
        c1y: aOut ? a.y + a.cpOut.y : a.y,
        c2x: bIn ? b.x + b.cpIn.x : b.x,
        c2y: bIn ? b.y + b.cpIn.y : b.y
      }
    });
  };
  for (let i = 1; i < anchors.length; i++) push(anchors[i - 1], anchors[i]);
  const last = anchors[anchors.length - 1];
  const first = anchors[0];
  if (closed && !isCoincident(last, first)) push(last, first);
  return cmds;
}
function sampleCommands(cmds, perSegment = 20) {
  const out = [];
  let cur = null;
  for (const c of cmds) {
    if (c.command === "move-to") {
      cur = { x: c.params.x, y: c.params.y };
      out.push(cur);
      continue;
    }
    if (c.command === "line-to") {
      cur = { x: c.params.x, y: c.params.y };
      out.push(cur);
      continue;
    }
    const p0 = cur ?? { x: c.params.c1x, y: c.params.c1y };
    const c1 = { x: c.params.c1x, y: c.params.c1y };
    const c2 = { x: c.params.c2x, y: c.params.c2y };
    const p3 = { x: c.params.x, y: c.params.y };
    const n = Math.max(1, Math.floor(perSegment));
    for (let i = 1; i <= n; i += 1) {
      const t = i / n;
      const mt = 1 - t;
      const a = mt * mt * mt;
      const b = 3 * mt * mt * t;
      const d = 3 * mt * t * t;
      const e = t * t * t;
      out.push({
        x: a * p0.x + b * c1.x + d * c2.x + e * p3.x,
        y: a * p0.y + b * c1.y + d * c2.y + e * p3.y
      });
    }
    cur = p3;
  }
  if (out.length > 2) {
    const a = out[0];
    const b = out[out.length - 1];
    if (Math.hypot(a.x - b.x, a.y - b.y) < 1e-6) out.pop();
  }
  return out;
}
function anchorsFromPoints(points) {
  return points.map((p) => ({
    x: p.x,
    y: p.y,
    cpIn: p.cpIn ? { x: p.cpIn.x, y: p.cpIn.y } : { x: 0, y: 0 },
    cpOut: p.cpOut ? { x: p.cpOut.x, y: p.cpOut.y } : { x: 0, y: 0 },
    smooth: false
  }));
}
var PATH_EPS = 1e-6;
var commandEnd = (c) => ({ x: c.params.x, y: c.params.y });
var pointsEqual = (a, b) => Math.abs(a.x - b.x) < PATH_EPS && Math.abs(a.y - b.y) < PATH_EPS;
function isCommandsClosed(cmds) {
  if (cmds.length === 0) return false;
  let start = null;
  for (const c of cmds) if (c.command === "move-to") start = commandEnd(c);
  if (!start) return false;
  const end = commandEnd(cmds[cmds.length - 1]);
  return pointsEqual(start, end);
}
function pathContentSubpaths(cmds) {
  const out = [];
  let start = -1;
  for (let i = 0; i < cmds.length; i += 1) {
    if (cmds[i].command !== "move-to") continue;
    if (start >= 0) {
      out.push({
        start,
        end: i - 1,
        closed: pointsEqual(commandEnd(cmds[i - 1]), commandEnd(cmds[start]))
      });
    }
    start = i;
  }
  if (start >= 0) {
    out.push({
      start,
      end: cmds.length - 1,
      closed: pointsEqual(commandEnd(cmds[cmds.length - 1]), commandEnd(cmds[start]))
    });
  }
  return out;
}

// src/app/editor/business/contour/algo/contourPipeline.ts
var DEFAULT_THRESHOLD = 128;
var DEFAULT_MIN_AREA = 200;
function buildPathContent(points, holes, closed) {
  const cmds = anchorsToCommands(anchorsFromPoints(points), closed);
  for (const h2 of holes ?? []) {
    if (!h2 || h2.length < 2) continue;
    cmds.push(...anchorsToCommands(anchorsFromPoints(h2), true));
  }
  return cmds;
}

// src/app/editor/business/contour/params.ts
var CONTOUR_PARAM_SPECS = [
  {
    key: "threshold",
    label: "\u524D\u666F\u5224\u5B9A",
    hint: "\u56FE\u4E0A\u591A\u6697\u7684\u50CF\u7D20\u7B97\u201C\u96F6\u4EF6\u672C\u8EAB\u201D\u3002\u8C03\u9AD8\u2192\u8F6E\u5ED3\u5F80\u5185\u6536\uFF08\u53EA\u8BA4\u5B9E\u5FC3\u90E8\u5206\uFF09\uFF1B\u8C03\u4F4E\u2192\u8FDE\u6DE1\u8FB9\u3001\u9634\u5F71\u4E5F\u7B97\u8FDB\u6765\u3002",
    default: DEFAULT_THRESHOLD,
    min: 1,
    max: 255,
    step: 1,
    control: "slider"
  },
  {
    key: "minArea",
    label: "\u6700\u5C0F\u788E\u7247",
    hint: "\u5C0F\u4E8E\u8FD9\u4E2A\u9762\u79EF\u7684\u788E\u5757\u76F4\u63A5\u4E22\u6389\uFF08\u87BA\u4E1D\u5B54\u5C51\u3001\u6807\u6CE8\u7EBF\u5934\u6700\u5BB9\u6613\u8BEF\u68C0\uFF09\u3002\u8C03\u5927\u2192\u56FE\u7EB8\u4E0A\u7684\u5C0F\u96F6\u4EF6\u4F1A\u6D88\u5931\uFF0C\u614E\u7528\u3002",
    default: DEFAULT_MIN_AREA,
    min: 0,
    max: 5e3,
    step: 50,
    control: "slider",
    unit: "px\xB2"
  },
  {
    key: "simplifyPx",
    label: "\u951A\u70B9\u7CBE\u7B80\u5EA6",
    hint: "\u8F6E\u5ED3\u6700\u591A\u79BB\u56FE\u7247\u8FB9\u7F18\u504F\u591A\u5C11\u50CF\u7D20\u3002\u8C03\u5927\u2192\u951A\u70B9\u66F4\u5C11\u3001\u8FB9\u66F4\u76F4\uFF1B\u8C03\u5C0F\u2192\u66F4\u8D34\u539F\u56FE\u3001\u951A\u70B9\u66F4\u591A\u3002\u9762\u79EF\u4F1A\u81EA\u52A8\u4FDD\u6301\u4E0D\u53D8\u3002",
    default: DEFAULT_SIMPLIFY_PX,
    min: 0.3,
    max: 3,
    step: 0.1,
    control: "number",
    unit: "px"
  }
];
function defaultContourParams() {
  const out = {};
  for (const spec2 of CONTOUR_PARAM_SPECS) out[spec2.key] = spec2.default;
  return out;
}
function clampContourParam(spec2, raw) {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return spec2.default;
  const decimals = (String(spec2.step).split(".")[1] ?? "").length;
  const stepped = Number((Math.round(n / spec2.step) * spec2.step).toFixed(decimals));
  return Math.min(spec2.max, Math.max(spec2.min, stepped));
}
function contourParamsOf(contour) {
  const base = defaultContourParams();
  const stored = contour?.params ?? {};
  for (const spec2 of CONTOUR_PARAM_SPECS) {
    if (stored[spec2.key] !== void 0) base[spec2.key] = clampContourParam(spec2, stored[spec2.key]);
  }
  return base;
}
function contourParamsFingerprint(p) {
  return CONTOUR_PARAM_SPECS.map((s) => `${s.key}=${p[s.key]}`).join("|");
}

// src/app/editor/business/contour/writeback.ts
function contourIsClosed(contour) {
  const cmds = contour?._pathContent;
  if (Array.isArray(cmds) && cmds.length > 0) return isCommandsClosed(cmds);
  return true;
}
function withSyncedGeometry(prev, next) {
  const points = next.points ?? [];
  const holes = next.holes ?? [];
  const derivedRect = points.length >= 3 ? getMinAreaRect(convertToSimplePoints(points)) : null;
  return {
    ...next,
    // 不变量 2：平滑标记与 points 等长，由 point.type 派生
    _penSmoothPoints: toSmoothFlags(points),
    // 不变量 1：命令流必须跟着点重算
    _pathContent: buildPathContent(points, holes, contourIsClosed(prev)),
    // 不变量 3：最小外接矩形纯由 points 派生
    rect: derivedRect ?? next.rect ?? prev?.rect ?? null
  };
}
function simplifyContourAnchors(contours2, ids, epsilonPx) {
  const want = ids ? new Set(ids) : null;
  let before = 0;
  let after = 0;
  let changed = 0;
  let skippedLocked = 0;
  const next = contours2.map((contour) => {
    if (want && !want.has(contour.id)) return contour;
    const points = contour.points ?? [];
    const holes = contour.holes ?? [];
    const count = points.length + holes.reduce((n, h2) => n + h2.length, 0);
    before += count;
    if (contour.locked) {
      skippedLocked += 1;
      after += count;
      return contour;
    }
    const closed = contourIsClosed(contour);
    const nextPoints = simplifyAnchorList(points, closed, epsilonPx);
    const nextHoles = holes.map((h2) => simplifyAnchorList(h2, true, epsilonPx));
    const nextCount = nextPoints.length + nextHoles.reduce((n, h2) => n + h2.length, 0);
    after += nextCount;
    if (nextCount === count) return contour;
    changed += 1;
    return withSyncedGeometry(contour, { ...contour, points: nextPoints, holes: nextHoles });
  });
  return { contours: changed ? next : contours2, before, after, changed, skippedLocked };
}
function simplifyAnchorList(list, closed, epsilonPx) {
  let pts = list.slice();
  const dup = closed && pts.length > 1 && pts[0].x === pts[pts.length - 1].x && pts[0].y === pts[pts.length - 1].y;
  if (dup) pts = pts.slice(0, -1);
  const n = pts.length;
  if (n < 4) return list.slice();
  const curvedOut = (p) => hasHandle(p.cpOut);
  const curvedIn = (p) => hasHandle(p.cpIn);
  const free = pts.map((p, i) => {
    if (curvedIn(p) || curvedOut(p)) return false;
    if (!closed && (i === 0 || i === n - 1)) return false;
    const prev = pts[(i - 1 + n) % n];
    const next = pts[(i + 1) % n];
    return !curvedOut(prev) && !curvedIn(next);
  });
  let out;
  if (closed && free.every(Boolean)) {
    out = simplifyRing(pts, { epsilon: epsilonPx }).map((p) => ({ x: p.x, y: p.y, type: "corner" }));
  } else {
    const start = closed ? free.findIndex((f) => !f) : 0;
    const order = Array.from({ length: n }, (_, k) => (start + k) % n);
    out = [];
    let run = [pts[order[0]]];
    const flush = (end) => {
      run.push(end);
      const kept = simplifyPolyline(run, epsilonPx);
      let cursor = 0;
      for (const q of kept.slice(0, -1)) {
        while (cursor < run.length && (run[cursor].x !== q.x || run[cursor].y !== q.y)) cursor += 1;
        out.push(run[Math.min(cursor, run.length - 1)]);
      }
      run = [end];
    };
    for (let k = 1; k < n; k++) {
      const p = pts[order[k]];
      if (free[order[k]]) run.push(p);
      else flush(p);
    }
    if (closed) flush(pts[order[0]]);
    else out.push(run[run.length - 1]);
  }
  if (out.length >= list.length - (dup ? 1 : 0)) return list.slice();
  if (dup && out.length) out.push({ ...out[0] });
  return out;
}

// src/app/editor/business/contour/algo/autoAlign.ts
var MIN_RECT_STEP_DEG = 0.25;
var FINE_STEP_DEG = 0.01;
function minAreaRect(poly, stepDeg = MIN_RECT_STEP_DEG) {
  if (!poly || poly.length < 3) return null;
  const step = Math.max(1, Math.floor(poly.length / 200));
  const sampled = poly.filter((_, i) => i % step === 0);
  let bestArea = Infinity;
  let best = null;
  for (let angle = 0; angle < 90; angle += stepDeg) {
    const rad = angle * Math.PI / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of sampled) {
      const rx = p.x * cos - p.y * sin;
      const ry = p.x * sin + p.y * cos;
      if (rx < minX) minX = rx;
      if (rx > maxX) maxX = rx;
      if (ry < minY) minY = ry;
      if (ry > maxY) maxY = ry;
    }
    const w = maxX - minX;
    const h2 = maxY - minY;
    const area = w * h2;
    if (area < bestArea) {
      bestArea = area;
      const cxRot = (minX + maxX) / 2;
      const cyRot = (minY + maxY) / 2;
      best = {
        cx: cxRot * cos + cyRot * sin,
        cy: -cxRot * sin + cyRot * cos,
        width: w,
        height: h2,
        angle
      };
    }
  }
  return best;
}
function refineMinAreaAngle(poly, angleDeg, spanDeg = MIN_RECT_STEP_DEG, stepDeg = FINE_STEP_DEG) {
  if (!poly || poly.length < 3) return angleDeg;
  const norm = (a) => (a % 90 + 90) % 90;
  const step = Math.max(1, Math.floor(poly.length / 200));
  const sampled = step > 1 ? poly.filter((_, i) => i % step === 0) : poly;
  const areaAt = (deg) => {
    const rad = deg * Math.PI / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of sampled) {
      const rx = p.x * cos - p.y * sin;
      const ry = p.x * sin + p.y * cos;
      if (rx < minX) minX = rx;
      if (rx > maxX) maxX = rx;
      if (ry < minY) minY = ry;
      if (ry > maxY) maxY = ry;
    }
    return (maxX - minX) * (maxY - minY);
  };
  const base = norm(angleDeg);
  let best = base;
  let bestArea = areaAt(base);
  for (let d = -spanDeg; d <= spanDeg + 1e-9; d += stepDeg) {
    const a = norm(base + d);
    const area = areaAt(a);
    if (area < bestArea - 1e-9) {
      bestArea = area;
      best = a;
    }
  }
  return best;
}
function minAreaRectRefined(poly) {
  const coarse = minAreaRect(poly);
  if (!coarse) return null;
  const angle = refineMinAreaAngle(poly, coarse.angle);
  const rad = angle * Math.PI / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    const rx = p.x * cos - p.y * sin;
    const ry = p.x * sin + p.y * cos;
    if (rx < minX) minX = rx;
    if (rx > maxX) maxX = rx;
    if (ry < minY) minY = ry;
    if (ry > maxY) maxY = ry;
  }
  const cxRot = (minX + maxX) / 2;
  const cyRot = (minY + maxY) / 2;
  return {
    cx: cxRot * cos + cyRot * sin,
    cy: -cxRot * sin + cyRot * cos,
    width: maxX - minX,
    height: maxY - minY,
    angle
  };
}

// src/app/editor/business/pen/geometry.ts
var SMOOTH_SUM_EPS = 0.5;
function isSmoothAnchor(a) {
  if (!hasHandle2(a.cpOut) || !hasHandle2(a.cpIn)) return false;
  if (a.smooth !== void 0) return a.smooth;
  return Math.abs(a.cpIn.x + a.cpOut.x) < SMOOTH_SUM_EPS && Math.abs(a.cpIn.y + a.cpOut.y) < SMOOTH_SUM_EPS;
}
var hasHandle3 = hasHandle2;
function toPenAnchors(anchors) {
  return anchors.map((a) => {
    const cpIn = a.cpIn ? { x: a.cpIn.x, y: a.cpIn.y } : { x: 0, y: 0 };
    const cpOut = a.cpOut ? { x: a.cpOut.x, y: a.cpOut.y } : { x: 0, y: 0 };
    return { x: a.x, y: a.y, cpIn, cpOut, smooth: isSmoothAnchor(a) };
  });
}
function anchorsToCommands2(anchors, closed = false) {
  if (anchors.length === 0) return [];
  return anchorsToCommands(toPenAnchors(anchors), closed);
}
function moveTo(p) {
  return { command: "move-to", params: { x: p.x, y: p.y } };
}
function lineTo(p) {
  return { command: "line-to", params: { x: p.x, y: p.y } };
}
function curveTo(p, c1, c2) {
  return { command: "curve-to", params: { x: p.x, y: p.y, c1x: c1.x, c1y: c1.y, c2x: c2.x, c2y: c2.y } };
}

// src/app/editor/business/pen/corners.ts
var DU = 1e-6;
function computeCorners(points, radius) {
  const n = points.length;
  return points.map((p, i) => {
    const prev = points[(i - 1 + n) % n];
    const next = points[(i + 1) % n];
    const enterIsStraight = !hasHandle3(prev.cpOut) && !hasHandle3(p.cpIn);
    const leaveIsStraight = !hasHandle3(p.cpOut) && !hasHandle3(next.cpIn);
    if (!enterIsStraight || !leaveIsStraight) {
      return { incoming: p, outgoing: p, rounded: false };
    }
    const lenPrev = Math.hypot(prev.x - p.x, prev.y - p.y);
    const lenNext = Math.hypot(next.x - p.x, next.y - p.y);
    if (lenPrev <= DU || lenNext <= DU) {
      return { incoming: p, outgoing: p, rounded: false };
    }
    const toPrev = { x: (prev.x - p.x) / lenPrev, y: (prev.y - p.y) / lenPrev };
    const toNext = { x: (next.x - p.x) / lenNext, y: (next.y - p.y) / lenNext };
    const dot = Math.max(-1, Math.min(1, toPrev.x * toNext.x + toPrev.y * toNext.y));
    const angle = Math.acos(dot);
    const tanHalf = Math.tan(angle / 2);
    if (angle <= DU || Math.abs(Math.PI - angle) <= DU || tanHalf <= DU) {
      return { incoming: p, outgoing: p, rounded: false };
    }
    const tangent = Math.min(radius / tanHalf, lenPrev * 0.49, lenNext * 0.49);
    if (tangent <= DU) {
      return { incoming: p, outgoing: p, rounded: false };
    }
    return {
      /* 源码 L26647-26654：朝两个邻点各退 tangent */
      incoming: { x: p.x + toPrev.x * tangent, y: p.y + toPrev.y * tangent },
      outgoing: { x: p.x + toNext.x * tangent, y: p.y + toNext.y * tangent },
      rounded: true
    };
  });
}
function roundedCornerCommands(points, closed, radius) {
  if (!closed || points.length < 3 || !Number.isFinite(radius) || radius <= 0) {
    return anchorsToCommands2(points, closed);
  }
  const n = points.length;
  const corners = computeCorners(points, radius);
  const out = [];
  out.push(moveTo(corners[0].outgoing));
  for (let i = 0; i < n; i += 1) {
    const nextIdx = (i + 1) % n;
    const cur = points[i];
    const nxt = points[nextIdx];
    const curCorner = corners[i];
    const nextCorner = corners[nextIdx];
    if (curCorner.rounded || nextCorner.rounded) {
      out.push(lineTo(nextCorner.incoming));
    } else {
      const c1 = hasHandle3(cur.cpOut) ? { x: cur.x + (cur.cpOut?.x ?? 0), y: cur.y + (cur.cpOut?.y ?? 0) } : null;
      const c2 = hasHandle3(nxt.cpIn) ? { x: nxt.x + (nxt.cpIn?.x ?? 0), y: nxt.y + (nxt.cpIn?.y ?? 0) } : null;
      if (c1 || c2) {
        out.push(curveTo(nxt, c1 || cur, c2 || nxt));
      } else {
        out.push(lineTo(nxt));
      }
    }
    if (nextCorner.rounded) {
      const c1 = {
        x: nextCorner.incoming.x + (nxt.x - nextCorner.incoming.x) * (2 / 3),
        y: nextCorner.incoming.y + (nxt.y - nextCorner.incoming.y) * (2 / 3)
      };
      const c2 = {
        x: nextCorner.outgoing.x + (nxt.x - nextCorner.outgoing.x) * (2 / 3),
        y: nextCorner.outgoing.y + (nxt.y - nextCorner.outgoing.y) * (2 / 3)
      };
      out.push(curveTo(nextCorner.outgoing, c1, c2));
    }
  }
  return out;
}

// src/app/editor/business/contour/export/geometry.ts
var EXPORT_SAMPLES_PER_CURVE = 20;
var finite = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
function outlinePixelsOf(c, samplesPerCurve = EXPORT_SAMPLES_PER_CURVE) {
  const points = c.points ?? [];
  const closed = contourIsClosed(c);
  const r = finite(c.cornerRadius);
  if (r > 0 && closed && points.length >= 3) {
    const cmds2 = roundedCornerCommands(points, true, r);
    return sampleCommands(cmds2, samplesPerCurve);
  }
  const cmds = c._pathContent;
  if (Array.isArray(cmds) && cmds.length > 0) {
    const subs = pathContentSubpaths(cmds);
    if (subs.length > 0) return sampleCommands(cmds.slice(subs[0].start, subs[0].end + 1), samplesPerCurve);
  }
  return bezierContourToPolyline(points, samplesPerCurve);
}
function holePixelsOf(c, samplesPerCurve = EXPORT_SAMPLES_PER_CURVE) {
  const holes = c.holes ?? [];
  return holes.filter((h2) => Array.isArray(h2) && h2.length >= 3).map((h2) => bezierContourToPolyline(h2, samplesPerCurve));
}
function signedArea(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}
function bbox(pts) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}
function centroidOf(pts) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    const cross = p1.x * p2.y - p2.x * p1.y;
    a += cross;
    cx += (p1.x + p2.x) * cross;
    cy += (p1.y + p2.y) * cross;
  }
  a /= 2;
  if (Math.abs(a) > 1e-12) return { x: cx / (6 * a), y: cy / (6 * a) };
  const b = bbox(pts);
  return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
}
function rectifyPixels(px) {
  if (px.length < 3) return null;
  const rect2 = minAreaRectRefined(px);
  if (!rect2) return null;
  const rad = finite(rect2.angle) * Math.PI / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rotate = (p) => {
    const dx = p.x - rect2.cx;
    const dy = p.y - rect2.cy;
    return { x: dx * cos - dy * sin, y: dx * sin + dy * cos };
  };
  const box = bbox(px.map(rotate));
  if (!(box.w > 0) || !(box.h > 0)) return null;
  return { rotate, box };
}
var SIZE_TOL_RATIO = 0.02;
var SIZE_TOL_MM = 3;
function sizeTolMm(refMm) {
  return Math.max(Math.abs(refMm) * SIZE_TOL_RATIO, SIZE_TOL_MM);
}
function checkSize(wMm, hMm, ref) {
  const geomLong = Math.max(wMm, hMm);
  const geomShort = Math.min(wMm, hMm);
  const refLong = Math.max(ref.wMm, ref.hMm);
  const refShort = Math.min(ref.wMm, ref.hMm);
  const diffLong = geomLong - refLong;
  const diffShort = geomShort - refShort;
  const longOk = Math.abs(diffLong) <= sizeTolMm(refLong) + 1e-9;
  const shortOk = Math.abs(diffShort) <= sizeTolMm(refShort) + 1e-9;
  return { geomLong, geomShort, refLong, refShort, diffLong, diffShort, longOk, shortOk, ok: longOk && shortOk, from: ref.from };
}
function cardSizeRefOf(c) {
  const w = finite(c.physicalWidth);
  const h2 = finite(c.physicalHeight);
  return w > 0 && h2 > 0 ? { wMm: w, hMm: h2, from: "card" } : null;
}
function scaleMmPerPxOf(opts, pxLong) {
  const mmPerPx = finite(opts.mmPerPx);
  if (mmPerPx > 0) return { k: mmPerPx, from: "calibration" };
  const ref = opts.ref ?? null;
  if (!ref || !(typeof pxLong === "number" && pxLong > 0)) return null;
  const k = Math.max(ref.wMm, ref.hMm) / pxLong;
  return k > 0 ? { k, from: ref.from } : null;
}
function partShapeOf(c, opts = {}) {
  const samplesPerCurve = opts.samplesPerCurve ?? EXPORT_SAMPLES_PER_CURVE;
  const outerPx = outlinePixelsOf(c, samplesPerCurve);
  if (outerPx.length < 3) return { ok: false, reason: "noGeometry" };
  const ref = opts.ref === void 0 ? cardSizeRefOf(c) : opts.ref;
  if (!(finite(opts.mmPerPx) > 0) && !ref) return { ok: false, reason: "uncalibrated" };
  const rectified = rectifyPixels(outerPx);
  if (!rectified) return { ok: false, reason: "degenerate" };
  const { rotate, box: rb } = rectified;
  const scaled = scaleMmPerPxOf({ mmPerPx: opts.mmPerPx, ref }, Math.max(rb.w, rb.h));
  if (!scaled) return { ok: false, reason: "uncalibrated" };
  const { k, from: scaleFrom } = scaled;
  const longAlongX = !(ref && ref.hMm > ref.wMm);
  const rectWLonger = rb.w >= rb.h;
  const ccx = (rb.minX + rb.maxX) / 2;
  const ccy = (rb.minY + rb.maxY) / 2;
  const map = (p) => {
    const q = rotate(p);
    const rx = (q.x - ccx) * k;
    const ry = (q.y - ccy) * k;
    const [fx, fy] = rectWLonger === longAlongX ? [rx, ry] : [-ry, rx];
    return { x: fx, y: -fy };
  };
  const outerMm = outerPx.map(map);
  const ob = bbox(outerMm);
  const shift = (p) => ({ x: p.x - ob.minX, y: p.y - ob.minY });
  const outer = outerMm.map(shift);
  if (signedArea(outer) < 0) outer.reverse();
  const holes = holePixelsOf(c, samplesPerCurve).map((h2) => {
    const pts = h2.map((p) => shift(map(p)));
    if (signedArea(pts) > 0) pts.reverse();
    return pts;
  });
  return {
    ok: true,
    shape: {
      outer,
      holes,
      wMm: ob.w,
      hMm: ob.h,
      areaMm2: Math.abs(signedArea(outer)),
      centroid: centroidOf(outer),
      scaleFrom,
      check: ref ? checkSize(ob.w, ob.h, ref) : null
    }
  };
}

// scripts/assert-contour-simplify.ts
var pass = 0;
var fails = [];
var ok = (name, cond, detail = "") => {
  if (cond) pass += 1;
  else fails.push(`${name}${detail ? `
    ${detail}` : ""}`);
};
var fixture = JSON.parse(readFileSync(new URL("./fixtures/contour-rings-real.json", import.meta.url), "utf8"));
var OLD_TOTAL = 1767;
var zigzagCount = (ring) => {
  const n = ring.length;
  let z = 0;
  const turn = (a, b, c) => {
    const x1 = b.x - a.x, y1 = b.y - a.y, x2 = c.x - b.x, y2 = c.y - b.y;
    return Math.atan2(x1 * y2 - y1 * x2, x1 * x2 + y1 * y2) * 180 / Math.PI;
  };
  for (let k = 0; k < n; k++) {
    const t = turn(ring[(k - 1 + n) % n], ring[k], ring[(k + 1) % n]);
    const t2 = turn(ring[k], ring[(k + 1) % n], ring[(k + 2) % n]);
    if (Math.sign(t) !== Math.sign(t2) && Math.abs(t) < 25 && Math.abs(t2) < 25) z += 1;
  }
  return z;
};
var LAYOUT_MM_PER_PX = 0.5;
var shapeSides = (pts, opts) => {
  const c = { id: "t", label: "t", points: pts.map((p) => ({ ...p, type: "corner" })), holes: [], visible: true, locked: false };
  const r = partShapeOf(c, opts);
  if (!r.ok) throw new Error(r.reason);
  return { long: Math.max(r.shape.wMm, r.shape.hMm), short: Math.min(r.shape.wMm, r.shape.hMm) };
};
var segDist2 = (p, a, b) => {
  const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};
var ringDist = (p, r) => {
  let m = Infinity;
  for (let i = 0; i < r.length; i++) m = Math.min(m, segDist2(p, r[i], r[(i + 1) % r.length]));
  return m;
};
var densify = (r) => {
  const o = [];
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
    for (let k = 0; k < n; k++) o.push({ x: a.x + (b.x - a.x) * k / n, y: a.y + (b.y - a.y) * k / n });
  }
  return o;
};
var hausdorff = (a, b) => {
  let m = 0;
  for (const p of densify(a)) m = Math.max(m, ringDist(p, b));
  for (const p of densify(b)) m = Math.max(m, ringDist(p, a));
  return m;
};
var boxIn = (r, deg) => {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  let x02 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of r) {
    const x = p.x * c - p.y * s, y = p.x * s + p.y * c;
    x02 = Math.min(x02, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  return { L: Math.max(x1 - x02, y1 - y0), S: Math.min(x1 - x02, y1 - y0) };
};
var total = 0;
var zig1Total = 0;
var zig2Total = 0;
for (const [i, { img, ring }] of fixture.rings.entries()) {
  const raw = ring.map(([x, y]) => ({ x, y }));
  const out = simplifyRing(raw);
  total += out.length;
  const a0 = Math.abs(signedAreaOf(raw.slice(0, -1)));
  const da = (Math.abs(signedAreaOf(out)) / a0 - 1) * 100;
  const h2 = hausdorff(raw.slice(0, -1), out);
  const deg = getMinAreaRect(raw).angle;
  const b0 = boxIn(raw, deg), b1 = boxIn(out, deg);
  const tag = `${img}#${i}`;
  ok(`1.${i}a ${tag} \u9762\u79EF\u4E0D\u53D8\uFF08|\u0394| \u2264 0.01%\uFF09`, Math.abs(da) <= 0.01, `\u0394=${da.toFixed(4)}%`);
  ok(`1.${i}b ${tag} \u6700\u5927\u504F\u5DEE \u2264 \u03B5+0.6px`, h2 <= DEFAULT_SIMPLIFY_PX + 0.6, `h=${h2.toFixed(2)}`);
  ok(`1.${i}c ${tag} \u5916\u63A5\u6846\u53D8\u5316 \u2264 \u03B5+0.6px\uFF08\u62C9\u76F4\u56E0\u679C\u4E0A\u754C\uFF09`, Math.abs(b1.L - b0.L) <= DEFAULT_SIMPLIFY_PX + 0.6 && Math.abs(b1.S - b0.S) <= DEFAULT_SIMPLIFY_PX + 0.6, `\u0394L=${(b1.L - b0.L).toFixed(2)} \u0394S=${(b1.S - b0.S).toFixed(2)}`);
  ok(`1.${i}d ${tag} \u7ED5\u5411\u4E0D\u53D8`, Math.sign(signedAreaOf(out)) === Math.sign(signedAreaOf(raw)));
  ok(`1.${i}e ${tag} \u4E0D\u542B\u9996\u5C3E\u91CD\u590D\u70B9`, !(out[0].x === out[out.length - 1].x && out[0].y === out[out.length - 1].y));
  const rawOpen = raw.slice(0, -1);
  const out1 = simplifyRing(raw, { epsilon: 1 });
  const z1 = zigzagCount(out1);
  const z2 = zigzagCount(out);
  zig1Total += z1;
  zig2Total += z2;
  ok(`1.${i}f ${tag} \u4EA4\u66FF\u6298\u89D2\u660E\u663E\u5C11\u4E8E 1px`, z2 <= z1 && (z1 === 0 || z2 <= Math.ceil(z1 * 0.3)), `1px:${z1} \u2192 \u9ED8\u8BA4:${z2}`);
  const box0 = rectifyPixels(rawOpen);
  if (!box0) throw new Error(`rectify failed ${tag}`);
  const L0 = Math.max(box0.box.w, box0.box.h);
  const S0 = Math.min(box0.box.w, box0.box.h);
  const ref = { wMm: L0 * LAYOUT_MM_PER_PX, hMm: S0 * LAYOUT_MM_PER_PX, from: "row" };
  const row0 = shapeSides(rawOpen, { ref });
  const row2 = shapeSides(out, { ref });
  ok(`1.${i}g ${tag} \u884C\u5C3A\u5BF8\u8DEF\u5F84\u957F\u8FB9\u4E0D\u53D8\uFF08\u6392\u7248\u6BD4\u4F8B\u9501\uFF09`, Math.abs(row2.long - row0.long) <= 1e-6, `\u0394L=${(row2.long - row0.long).toFixed(4)}mm`);
  ok(`1.${i}h ${tag} \u884C\u5C3A\u5BF8\u8DEF\u5F84\u77ED\u8FB9\u53D8\u5316 \u2264 0.5mm`, Math.abs(row2.short - row0.short) <= 0.5, `\u0394S=${(row2.short - row0.short).toFixed(4)}mm`);
  const cal0 = shapeSides(rawOpen, { mmPerPx: LAYOUT_MM_PER_PX, ref });
  const cal2 = shapeSides(out, { mmPerPx: LAYOUT_MM_PER_PX, ref });
  const calTol = (DEFAULT_SIMPLIFY_PX + 0.6) * LAYOUT_MM_PER_PX;
  ok(`1.${i}i ${tag} \u6821\u51C6\u8DEF\u5F84\u6BCF\u8FB9\u53D8\u5316 \u2264 \u03B5+0.6px \u6362\u7B97 mm\uFF08\u62C9\u76F4\u56E0\u679C\u4E0A\u754C\uFF09`, Math.abs(cal2.long - cal0.long) <= calTol && Math.abs(cal2.short - cal0.short) <= calTol, `\u0394L=${(cal2.long - cal0.long).toFixed(3)} \u0394S=${(cal2.short - cal0.short).toFixed(3)}mm`);
}
ok("1.9 \u951A\u70B9\u5408\u8BA1\u8F83\u65E7\u5B9E\u73B0\u51CF\u5C11 \u2265 75%", total <= OLD_TOTAL * 0.25, `${OLD_TOTAL} \u2192 ${total}\uFF08\u2212${((1 - total / OLD_TOTAL) * 100).toFixed(1)}%\uFF09`);
ok("1.10 \u4E94\u6761\u4EA4\u66FF\u6298\u89D2\u5408\u8BA1\u6BD4 1px \u4E0B\u964D \u2265 75%", zig2Total <= zig1Total * 0.25, `${zig1Total} \u2192 ${zig2Total}`);
console.log(`  \u771F\u5B9E 5 \u6761\uFF1A\u951A\u70B9 ${OLD_TOTAL} \u2192 ${total}\uFF08\u2212${((1 - total / OLD_TOTAL) * 100).toFixed(1)}%\uFF09\uFF1B\u4EA4\u66FF\u6298\u89D2 1px ${zig1Total} \u2192 \u9ED8\u8BA4 ${zig2Total}`);
var rect = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }, { x: 0, y: 50 }];
ok("2.1 4 \u70B9\u77E9\u5F62\u539F\u6837\uFF08\u4E0D\u518D\u80FD\u7B80\uFF09", JSON.stringify(simplifyRing(rect)) === JSON.stringify(rect));
var tri = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }];
ok("2.2 \u4E09\u89D2\u5F62\u539F\u6837", simplifyRing(tri).length === 3);
var stair = [];
for (let x = 0; x < 200; x += 1) stair.push({ x, y: x % 2 ? 0.5 : 0 });
for (let y = 0; y < 100; y += 1) stair.push({ x: 200 + (y % 2 ? 0.5 : 0), y });
for (let x = 200; x > 0; x -= 1) stair.push({ x, y: 100 + (x % 2 ? 0.5 : 0) });
for (let y = 100; y > 0; y -= 1) stair.push({ x: x0(y), y });
function x0(y) {
  return y % 2 ? -0.5 : 0;
}
var st = simplifyRing(stair);
ok("2.3 \u952F\u9F7F\u77E9\u5F62 \u2192 \u2264 8 \u4E2A\u951A\u70B9", st.length <= 8, `${stair.length} \u2192 ${st.length}`);
ok("2.4 \u952F\u9F7F\u77E9\u5F62\u9762\u79EF\u4E0D\u53D8", Math.abs(Math.abs(signedAreaOf(st)) / Math.abs(signedAreaOf(stair)) - 1) < 1e-4);
ok("2.5 \u03B5 \u8C03\u5927 \u2192 \u951A\u70B9\u4E0D\u589E", simplifyRing(fixture.rings[0].ring.map(([x, y]) => ({ x, y })), { epsilon: 3 }).length <= simplifyRing(fixture.rings[0].ring.map(([x, y]) => ({ x, y }))).length);
ok("2.6 \u9996\u5C3E\u91CD\u590D\u70B9\u8F93\u5165\u7B49\u4EF7", simplifyRing([...rect, rect[0]]).length === 4);
ok("2.7 keepArea:false \u4E0D\u56DE\u6B63", Math.abs(signedAreaOf(simplifyRing(stair, { keepArea: false })) - signedAreaOf(stair)) > 1e-6);
var line = simplifyPolyline([{ x: 0, y: 0 }, { x: 5, y: 0.2 }, { x: 10, y: 0 }]);
ok("2.8 \u5F00\u653E\u6298\u7EBF\u9996\u5C3E\u5FC5\u7559\u3001\u5C0F\u6296\u52A8\u53BB\u6389", line.length === 2 && line[0].x === 0 && line[1].x === 10);
var longRing = Array.from({ length: 2e5 }, (_, i) => ({ x: Math.cos(i / 2e5 * Math.PI * 2) * 5e3, y: Math.sin(i / 2e5 * Math.PI * 2) * 5e3 }));
ok("2.9 20 \u4E07\u70B9\u5706\u4E0D\u7206\u6808", simplifyRing(longRing).length > 10);
var spec = CONTOUR_PARAM_SPECS.find((x) => x.key === "simplifyPx");
ok("3.1 \u53EA\u5269 3 \u4E2A\u65CB\u94AE\u4E14\u542B\u951A\u70B9\u7CBE\u7B80\u5EA6", CONTOUR_PARAM_SPECS.map((x) => x.key).join(",") === "threshold,minArea,simplifyPx");
ok("3.2 \u9ED8\u8BA4 2px\u3001\u8303\u56F4 0.3~3", defaultContourParams().simplifyPx === DEFAULT_SIMPLIFY_PX && DEFAULT_SIMPLIFY_PX === 2 && spec.min === 0.3 && spec.max === 3);
ok("3.3 \u6B65\u957F\u6536\u5C3E\u65E0\u6D6E\u70B9\u5C3E\u5DF4", clampContourParam(spec, 0.3) === 0.3 && clampContourParam(spec, 0.7) === 0.7 && clampContourParam(spec, 9) === 3 && clampContourParam(spec, NaN) === DEFAULT_SIMPLIFY_PX);
var legacy = contourParamsOf({ params: { threshold: 100, smoothingIterations: 4, cornerDeg: 160 } });
ok("3.4 \u8001\u5B58\u6863\u5E73\u6ED1\u952E\u88AB\u5FFD\u7565\u3001\u7CBE\u7B80\u5EA6\u53D6\u9ED8\u8BA4", legacy.threshold === 100 && legacy.simplifyPx === DEFAULT_SIMPLIFY_PX && !("cornerDeg" in legacy));
ok("3.5 \u6307\u7EB9\u5E26\u4E0A\u7CBE\u7B80\u5EA6", contourParamsFingerprint(defaultContourParams()).includes(`simplifyPx=${DEFAULT_SIMPLIFY_PX}`));
var mkContour = (id, pts, extra = {}) => ({ id, label: id, points: pts, holes: [], visible: true, locked: false, ...extra });
var rawPts = fixture.rings[0].ring.map(([x, y]) => ({ x, y, type: "corner" }));
var cA = mkContour("a", rawPts);
var cL = mkContour("l", rawPts, { locked: true });
var r1 = simplifyContourAnchors([cA, cL], null, 1);
var outA = r1.contours[0];
ok("4.1 \u81EA\u52A8\u63D0\u53D6\u4EF6\u951A\u70B9\u5927\u5E45\u51CF\u5C11", outA.points.length < rawPts.length * 0.25, `${rawPts.length} \u2192 ${outA.points.length}`);
ok("4.2 \u9996\u5C3E\u95ED\u5408\u70B9\u5951\u7EA6\u4FDD\u7559", outA.points[0].x === outA.points[outA.points.length - 1].x && outA.points[0].y === outA.points[outA.points.length - 1].y);
ok("4.3 \u547D\u4EE4\u6D41\u968F\u4E4B\u91CD\u5EFA\uFF08withSyncedGeometry\uFF09", Array.isArray(outA._pathContent) && outA._pathContent.length > 0);
ok("4.4 \u9501\u5B9A\u4EF6\u539F\u6837\uFF08\u540C\u4E00\u5F15\u7528\uFF09\u3001\u8BA1\u6570\u6B63\u786E", r1.contours[1] === cL && r1.skippedLocked === 1 && r1.changed === 1);
ok("4.5 \u9762\u79EF\u4E0D\u53D8", Math.abs(Math.abs(signedAreaOf(outA.points.slice(0, -1))) / Math.abs(signedAreaOf(rawPts.slice(0, -1))) - 1) <= 1e-4);
var r2 = simplifyContourAnchors(r1.contours, null, 1);
ok("4.6 \u518D\u6574\u7406\u4E00\u6B21\uFF1A\u65E0\u53D8\u5316\u3001\u8FD4\u56DE\u539F\u6570\u7EC4\uFF08\u4E0D\u767D\u63A8\u64A4\u9500\uFF09", r2.changed === 0 && r2.contours === r1.contours);
var h = (x, y) => ({ x, y });
var curvePts = [
  { x: 0, y: 0, type: "smooth", cpIn: h(0, 20), cpOut: h(20, 0) },
  { x: 50, y: 0.3, type: "corner" },
  { x: 100, y: -0.2, type: "corner" },
  { x: 150, y: 0.1, type: "corner" },
  { x: 200, y: 0, type: "corner" },
  { x: 200, y: 100, type: "smooth", cpIn: h(0, -20), cpOut: h(-20, 0) },
  { x: 0, y: 100, type: "corner" }
];
var r3 = simplifyContourAnchors([mkContour("c", curvePts)], null, 1);
var outC = r3.contours[0].points;
ok("4.7 \u76F4\u7EBF\u6BB5\u6296\u52A8\u70B9\u53BB\u6389", outC.length < curvePts.length && !outC.some((p) => p.x === 100), JSON.stringify(outC.map((p) => [p.x, p.y])));
ok("4.8 \u5E26\u624B\u67C4\u7684\u70B9\u4E0E\u624B\u67C4\u539F\u6837", outC.filter((p) => p.cpIn || p.cpOut).length === 2 && JSON.stringify(outC.find((p) => p.x === 200 && p.y === 100)?.cpIn) === JSON.stringify(h(0, -20)));
ok("4.9 \u66F2\u7EBF\u6BB5\u7AEF\u70B9\uFF08\u4E0E\u624B\u67C4\u76F8\u90BB\u7684\u70B9\uFF09\u4FDD\u7559", outC.some((p) => p.x === 0 && p.y === 100) && outC.some((p) => p.x === 200 && p.y === 0));
ok("4.10 \u53EA\u6574\u7406\u6307\u5B9A id", simplifyContourAnchors([cA], ["zzz"], 1).changed === 0);
{
  const bump = [];
  for (let x = 0; x <= 100; x += 5) bump.push({ x, y: -1.5 * Math.sin(x / 100 * Math.PI) });
  const keptBump = simplifyPolyline(bump, 2);
  ok("5.1 \u6D45\u6BDB\u523A\uFF081.5px \u2264 \u03B5\uFF09\u5220\u5230\u53EA\u5269\u9996\u5C3E", keptBump.length === 2, JSON.stringify(keptBump.map((p) => [p.x, +p.y.toFixed(2)])));
  const stair2 = [{ x: 0, y: 0 }];
  for (let x = 5; x < 100; x += 5) stair2.push({ x, y: x / 5 % 2 === 0 ? -1.5 : 1.5 });
  stair2.push({ x: 100, y: 0 });
  ok("5.2 \u632F\u8361\u53F0\u9636\uFF081.5px \u2264 \u03B5\uFF09\u5220\u5230\u53EA\u5269\u9996\u5C3E", simplifyPolyline(stair2, 2).length === 2);
  const deep = [];
  for (let x = 0; x <= 100; x += 5) deep.push({ x, y: -4 * Math.sin(x / 100 * Math.PI) });
  ok("5.3 \u771F\u526A\u53E3\u6DF1\u5EA6\uFF084px > \u03B5\uFF09\u5CF0\u70B9\u4FDD\u7559", simplifyPolyline(deep, 2).some((p) => p.x === 50));
}
console.log(`
\u8F6E\u5ED3\u951A\u70B9\u7CBE\u7B80\uFF1A${pass} \u901A\u8FC7 / ${fails.length} \u5931\u8D25`);
for (const f of fails) console.log(`  \u2717 ${f}`);
if (fails.length) process.exit(1);
