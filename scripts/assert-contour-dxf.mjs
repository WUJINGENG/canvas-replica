// src/app/editor/business/contour/export/gbk.ts
var REPLACEMENT = "\uFFFD";
var gbkMap = null;
function getGbkMap() {
  if (gbkMap) return gbkMap;
  const map = /* @__PURE__ */ new Map();
  try {
    const dec = new TextDecoder("gbk", { fatal: false });
    const buf = new Uint8Array(2);
    for (let hi = 129; hi <= 254; hi++) {
      for (let lo = 64; lo <= 254; lo++) {
        if (lo === 127) continue;
        buf[0] = hi;
        buf[1] = lo;
        const ch = dec.decode(buf);
        if (ch.length === 1 && ch !== REPLACEMENT && !map.has(ch)) map.set(ch, [hi, lo]);
      }
    }
  } catch {
  }
  gbkMap = map;
  return map;
}
function encodeGbk(text2) {
  const s = String(text2 ?? "");
  const out = [];
  const needMap = /[^\x00-\x7F]/.test(s);
  const map = needMap ? getGbkMap() : null;
  for (const ch of s) {
    const code = ch.codePointAt(0) ?? 0;
    if (code >= 32 && code <= 126) {
      out.push(code);
      continue;
    }
    if (ch === "\n") {
      out.push(10);
      continue;
    }
    const pair = map?.get(ch);
    if (pair) {
      out.push(pair[0], pair[1]);
      continue;
    }
    out.push(63);
  }
  return out;
}
function gbkMissingChars(text2) {
  const s = String(text2 ?? "");
  if (!/[^\x00-\x7F]/.test(s)) return [];
  const map = getGbkMap();
  const miss = [];
  for (const ch of s) {
    const code = ch.codePointAt(0) ?? 0;
    if (code >= 32 && code <= 126 || ch === "\n") continue;
    if (!map.has(ch)) miss.push(ch);
  }
  return miss;
}

// src/app/editor/business/contour/export/dxfWrite.ts
var num = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return "0";
  return n.toFixed(6).replace(/\.?0+$/, "") || "0";
};
var pushTag = (out, code, value) => {
  for (const b of encodeGbk(String(code))) out.push(b);
  out.push(10);
  for (const b of encodeGbk(String(value))) out.push(b);
  out.push(10);
};
var polylineEntityCount = (pl) => 2 + (pl.points?.length ?? 0);
function buildDxfBytes({ polylines = [], texts = [], acadVer = "AC1009", codepage = "ANSI_936" } = {}) {
  const out = [];
  pushTag(out, 0, "SECTION");
  pushTag(out, 2, "HEADER");
  pushTag(out, 9, "$ACADVER");
  pushTag(out, 1, acadVer);
  pushTag(out, 9, "$DWGCODEPAGE");
  pushTag(out, 3, codepage);
  pushTag(out, 9, "$INSUNITS");
  pushTag(out, 70, 4);
  pushTag(out, 0, "ENDSEC");
  pushTag(out, 0, "SECTION");
  pushTag(out, 2, "ENTITIES");
  for (const poly of polylines) {
    const layer = String(poly.layer || "").trim() || "0";
    const pts = Array.isArray(poly.points) ? poly.points : [];
    if (pts.length < 2) continue;
    pushTag(out, 0, "POLYLINE");
    pushTag(out, 8, layer);
    pushTag(out, 66, 1);
    pushTag(out, 70, 1);
    pushTag(out, 10, "0");
    pushTag(out, 20, "0");
    pushTag(out, 30, "0");
    for (const p of pts) {
      pushTag(out, 0, "VERTEX");
      pushTag(out, 8, layer);
      pushTag(out, 10, num(p.x));
      pushTag(out, 20, num(p.y));
      pushTag(out, 30, "0");
    }
    pushTag(out, 0, "SEQEND");
  }
  for (const t of texts) {
    const layer = String(t.layer || "").trim() || "0";
    const body = String(t.text || "").trim();
    if (!body) continue;
    pushTag(out, 0, "TEXT");
    pushTag(out, 8, layer);
    pushTag(out, 10, num(t.x));
    pushTag(out, 20, num(t.y));
    pushTag(out, 30, "0");
    pushTag(out, 40, num(t.height));
    pushTag(out, 1, body);
    pushTag(out, 72, 1);
    pushTag(out, 11, num(t.x));
    pushTag(out, 21, num(t.y));
    pushTag(out, 31, "0");
  }
  pushTag(out, 0, "ENDSEC");
  pushTag(out, 0, "EOF");
  return Uint8Array.from(out);
}

// ../CostPro-AI/src/contourforge/lib/dxfWrite.ts
var REPLACEMENT2 = "\uFFFD";
var gbkMap2 = null;
function getGbkMap2() {
  if (gbkMap2) return gbkMap2;
  const map = /* @__PURE__ */ new Map();
  try {
    const dec = new TextDecoder("gbk", { fatal: false });
    const buf = new Uint8Array(2);
    for (let hi = 129; hi <= 254; hi++) {
      for (let lo = 64; lo <= 254; lo++) {
        if (lo === 127) continue;
        buf[0] = hi;
        buf[1] = lo;
        const ch = dec.decode(buf);
        if (ch.length === 1 && ch !== REPLACEMENT2 && !map.has(ch)) map.set(ch, [hi, lo]);
      }
    }
  } catch (e) {
  }
  gbkMap2 = map;
  return map;
}
function encodeGbk2(text2) {
  const s = String(text2 ?? "");
  const out = [];
  const needMap = /[^\x00-\x7F]/.test(s);
  const map = needMap ? getGbkMap2() : null;
  for (const ch of s) {
    const code = ch.codePointAt(0) ?? 0;
    if (code >= 32 && code <= 126) {
      out.push(code);
      continue;
    }
    if (ch === "\n") {
      out.push(10);
      continue;
    }
    const pair = map?.get(ch);
    if (pair) {
      out.push(pair[0], pair[1]);
      continue;
    }
    out.push(63);
  }
  return out;
}
var num2 = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return "0";
  return n.toFixed(6).replace(/\.?0+$/, "") || "0";
};
var pushTag2 = (out, code, value) => {
  for (const b of encodeGbk2(String(code))) out.push(b);
  out.push(10);
  for (const b of encodeGbk2(String(value))) out.push(b);
  out.push(10);
};
function buildDxfBytes2({
  polylines = [],
  texts = [],
  acadVer = "AC1009",
  codepage = "ANSI_936"
} = {}) {
  const out = [];
  pushTag2(out, 0, "SECTION");
  pushTag2(out, 2, "HEADER");
  pushTag2(out, 9, "$ACADVER");
  pushTag2(out, 1, acadVer);
  pushTag2(out, 9, "$DWGCODEPAGE");
  pushTag2(out, 3, codepage);
  pushTag2(out, 9, "$INSUNITS");
  pushTag2(out, 70, 4);
  pushTag2(out, 0, "ENDSEC");
  pushTag2(out, 0, "SECTION");
  pushTag2(out, 2, "ENTITIES");
  for (const poly of polylines) {
    const layer = String(poly.layer || "").trim() || "0";
    const pts = Array.isArray(poly.points) ? poly.points : [];
    if (pts.length < 2) continue;
    pushTag2(out, 0, "POLYLINE");
    pushTag2(out, 8, layer);
    pushTag2(out, 66, 1);
    pushTag2(out, 70, 1);
    pushTag2(out, 10, "0");
    pushTag2(out, 20, "0");
    pushTag2(out, 30, "0");
    for (const p of pts) {
      pushTag2(out, 0, "VERTEX");
      pushTag2(out, 8, layer);
      pushTag2(out, 10, num2(p.x));
      pushTag2(out, 20, num2(p.y));
      pushTag2(out, 30, "0");
    }
    pushTag2(out, 0, "SEQEND");
  }
  for (const t of texts) {
    const layer = String(t.layer || "").trim() || "0";
    const body = String(t.text || "").trim();
    if (!body) continue;
    pushTag2(out, 0, "TEXT");
    pushTag2(out, 8, layer);
    pushTag2(out, 10, num2(t.x));
    pushTag2(out, 20, num2(t.y));
    pushTag2(out, 30, "0");
    pushTag2(out, 40, num2(t.height));
    pushTag2(out, 1, body);
    pushTag2(out, 72, 1);
    pushTag2(out, 11, num2(t.x));
    pushTag2(out, 21, num2(t.y));
    pushTag2(out, 31, "0");
  }
  pushTag2(out, 0, "ENDSEC");
  pushTag2(out, 0, "EOF");
  return Uint8Array.from(out);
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
    const h = maxY - minY;
    const area = w * h;
    if (area < bestArea) {
      bestArea = area;
      const cxRot = (minX + maxX) / 2;
      const cyRot = (minY + maxY) / 2;
      best = {
        cx: cxRot * cos + cyRot * sin,
        cy: -cxRot * sin + cyRot * cos,
        width: w,
        height: h,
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

// src/app/editor/business/contour/algo/d3-contour-lite.ts
var e10 = Math.sqrt(50);
var e5 = Math.sqrt(10);
var e2 = Math.sqrt(2);

// src/app/editor/business/contour/writeback.ts
function contourIsClosed(contour) {
  const cmds = contour?._pathContent;
  if (Array.isArray(cmds) && cmds.length > 0) return isCommandsClosed(cmds);
  return true;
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
  return holes.filter((h) => Array.isArray(h) && h.length >= 3).map((h) => bezierContourToPolyline(h, samplesPerCurve));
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
  const rect = minAreaRectRefined(px);
  if (!rect) return null;
  const rad = finite(rect.angle) * Math.PI / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rotate = (p) => {
    const dx = p.x - rect.cx;
    const dy = p.y - rect.cy;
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
  const h = finite(c.physicalHeight);
  return w > 0 && h > 0 ? { wMm: w, hMm: h, from: "card" } : null;
}
function sizeCheckText(chk) {
  const r = (v) => Math.round(v * 10) / 10;
  const head = `\u51E0\u4F55 ${r(chk.geomLong)}\xD7${r(chk.geomShort)} \xB7 ${chk.from === "row" ? "\u884C" : "\u5361\u4E0A"} ${r(chk.refLong)}\xD7${r(chk.refShort)}`;
  if (chk.ok) return `${head} \u2713`;
  const bad = [];
  if (!chk.longOk) bad.push(`\u957F\u8FB9\u5DEE ${r(chk.diffLong)}`);
  if (!chk.shortOk) bad.push(`\u77ED\u8FB9\u5DEE ${r(chk.diffShort)}`);
  return `${head} \u26A0 ${bad.join("\u3001")} mm`;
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
  const holes = holePixelsOf(c, samplesPerCurve).map((h) => {
    const pts = h.map((p) => shift(map(p)));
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
function calibrationOf(c, longMm) {
  if (!(finite(longMm) > 0)) return null;
  const r = rectifyPixels(outlinePixelsOf(c));
  if (!r) return null;
  const pxLong = Math.max(r.box.w, r.box.h);
  return pxLong > 0 ? longMm / pxLong : null;
}

// src/app/editor/business/contour/export/annotate.ts
var TEXT_HEIGHT_RATIO = 0.04;
var TEXT_LINE_GAP = 1.5;
function areaText(areaMm2, unit) {
  const m2 = areaMm2 / 1e6;
  return unit === "ft2" ? `${(m2 * 10.7639104).toFixed(2)} sq ft` : `${m2.toFixed(2)} m2`;
}
function annotationLines(c, layerName, shape, qty, unit) {
  const name = String(c.partName ?? "").trim();
  return [
    ...name ? [name] : [],
    `${layerName}: ${(shape.wMm / 10).toFixed(1)}x${(shape.hMm / 10).toFixed(1)} cm`,
    `Qty: ${Math.max(1, Math.round(qty) || 1)}`,
    `Area: ${areaText(shape.areaMm2, unit)}`
  ];
}
function textHeightOf(wMm, hMm) {
  return Math.min(Number(wMm) || 0, Number(hMm) || 0) * TEXT_HEIGHT_RATIO;
}
function annotationPositions(centroid, height, count) {
  const out = [];
  let y = centroid.y + height * TEXT_LINE_GAP;
  for (let i = 0; i < count; i++) {
    out.push({ x: centroid.x, y });
    y -= height * TEXT_LINE_GAP;
  }
  return out;
}

// src/app/editor/business/contour/export/naming.ts
function safeName(s) {
  return String(s ?? "").replace(/[\\/:*?"<>|\x00-\x1F]/g, "").trim();
}
var WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
function fileBaseOf(name) {
  let out = safeName(name).replace(/^[-_.\s]+/, "").replace(/[-_.\s]+$/, "");
  if (!out) out = "parts";
  if (WINDOWS_RESERVED.test(out)) out = `_${out}`;
  return out;
}
function uniqueFileName(used, base, ext = "dxf") {
  let name = `${base}.${ext}`;
  let n = 2;
  while (used.has(name.toLowerCase())) {
    name = `${base}-${n}.${ext}`;
    n += 1;
  }
  used.add(name.toLowerCase());
  return name;
}
function modelCodeOf(model) {
  const first = String(model ?? "").split("\xB7")[0] ?? "";
  return safeName(first.replace(/\.(xlsx|xls|pdf|zip|csv)$/i, "")).toUpperCase();
}
function zipFileNameOf(model) {
  const code = modelCodeOf(model);
  return `${code ? fileBaseOf(code) : "DXF"}.zip`;
}
function layerNameOf(c, index) {
  const raw = String(c.label ?? "").trim() || String(c.partName ?? "").trim() || `\u8F6E\u5ED3 ${index + 1}`;
  const cleaned = raw.replace(/[<>/\\":;?*|=`\x00-\x1F]/g, "").trim();
  return cleaned || "0";
}
function bucketKeyOf(c) {
  return String(c.partName ?? "").trim();
}

// src/app/editor/business/contour/export/exportContourDxf.ts
var SKIP_LABEL = {
  hidden: "\u5DF2\u9690\u85CF",
  noGeometry: "\u70B9\u6570\u4E0D\u8DB3",
  degenerate: "\u51E0\u4F55\u9000\u5316",
  uncalibrated: "\u6CA1\u6709\u5C3A\u5BF8\uFF08\u672A\u6821\u51C6\u3001\u65E0\u884C\u5C3A\u5BF8\uFF09"
};
var SPARROW_ENTITY_LIMIT = 1e4;
function planContourDxf(contours2, ctx = {}) {
  const unit = ctx.areaUnit === "ft2" ? "ft2" : "m2";
  const buckets = /* @__PURE__ */ new Map();
  const skipped = [];
  const sizeMismatch = [];
  const missing = /* @__PURE__ */ new Set();
  let unbound = 0;
  let rowY = 0;
  let prevContainerH = 0;
  contours2.forEach((raw, index) => {
    const part = ctx.partOf?.(raw) ?? { opts: {}, qty: Math.max(1, Math.round(Number(raw.copyCount) || 1)) };
    const c = {
      ...raw,
      ...part.label !== void 0 ? { label: part.label } : {},
      ...part.partName !== void 0 ? { partName: part.partName } : {}
    };
    const layer = layerNameOf(c, index);
    if (c.visible === false) {
      skipped.push({ id: c.id, name: layer, reason: "hidden" });
      return;
    }
    const res = partShapeOf(c, part.opts);
    if (!res.ok) {
      skipped.push({ id: c.id, name: layer, reason: res.reason });
      return;
    }
    const shape = res.shape;
    if (shape.check && !shape.check.ok) sizeMismatch.push({ id: c.id, name: layer, check: shape.check });
    if (!String(c.partRowId ?? "").trim()) unbound += 1;
    const key = bucketKeyOf(c);
    let b = buckets.get(key);
    if (!b) {
      b = { key, polylines: [], texts: [], contours: 0, pieces: 0 };
      buckets.set(key, b);
    }
    b.contours += 1;
    const containerH = Math.max(shape.hMm, Math.min(shape.wMm, shape.hMm) * 0.2);
    if (prevContainerH > 0) rowY -= Math.max(prevContainerH, containerH) * 1.5;
    prevContainerH = containerH;
    const cnt = Math.max(1, Math.round(part.qty) || 1);
    const lines = annotationLines(c, layer, shape, cnt, unit);
    for (const t of lines) for (const ch of gbkMissingChars(t)) missing.add(ch);
    for (const ch of gbkMissingChars(layer)) missing.add(ch);
    const height = textHeightOf(shape.wMm, shape.hMm);
    const local = annotationPositions(shape.centroid, height, lines.length);
    for (let copy = 0; copy < cnt; copy++) {
      const dx = copy * shape.wMm * 1.3;
      const at = (p) => ({ x: p.x + dx, y: p.y + rowY });
      b.polylines.push({ layer, points: shape.outer.map(at) });
      for (const h of shape.holes) b.polylines.push({ layer, points: h.map(at) });
      lines.forEach((text2, i) => {
        const p = at(local[i]);
        b.texts.push({ layer, x: p.x, y: p.y, height, text: text2 });
      });
      b.pieces += 1;
    }
  });
  const used = /* @__PURE__ */ new Set();
  const files = [...buckets.values()].map((b) => ({
    fileName: uniqueFileName(used, fileBaseOf(b.key), "dxf"),
    bucket: b.key,
    bytes: buildDxfBytes({ polylines: b.polylines, texts: b.texts }),
    contours: b.contours,
    pieces: b.pieces,
    entities: b.polylines.reduce((n, pl) => n + polylineEntityCount(pl), 0) + b.texts.length
  }));
  const downloadName = files.length === 0 ? "" : files.length === 1 ? files[0].fileName : zipFileNameOf(ctx.modelNumber);
  return { files, skipped, unbound, sizeMismatch, gbkMissing: [...missing], downloadName };
}
function planSummary(plan) {
  const pieces = plan.files.reduce((n, f) => n + f.pieces, 0);
  const parts = [];
  if (plan.files.length) parts.push(`\u5DF2\u5BFC\u51FA ${plan.files.length} \u4E2A DXF\uFF08${pieces} \u4EF6\uFF09`);
  else parts.push("\u6CA1\u6709\u53EF\u5BFC\u51FA\u7684\u8F6E\u5ED3");
  if (plan.skipped.length) {
    const by = /* @__PURE__ */ new Map();
    for (const s of plan.skipped) by.set(s.reason, (by.get(s.reason) ?? 0) + 1);
    parts.push(`\u8DF3\u8FC7\uFF1A${[...by].map(([r, n]) => `${SKIP_LABEL[r]} ${n}`).join("\u3001")}`);
  }
  if (plan.unbound) parts.push(`\u672A\u7ED1\u5B9A\u884C ${plan.unbound}`);
  if (plan.sizeMismatch.length) {
    const list = plan.sizeMismatch.slice(0, 2).map((s) => `${s.name}\uFF08${sizeCheckText(s.check)}\uFF09`).join("\u3001");
    parts.push(
      `\u26A0 ${plan.sizeMismatch.length} \u6761\u51E0\u4F55\u5C3A\u5BF8\u4E0E\u884C\u5C3A\u5BF8\u8D85\u51FA\u5BB9\u5DEE\uFF1A${list}${plan.sizeMismatch.length > 2 ? " \u7B49" : ""}\uFF0C\u5DF2\u6309\u51E0\u4F55\u5BFC\u51FA\uFF0C\u8BF7\u6838\u5BF9\u8F6E\u5ED3\u6216\u884C`
    );
  }
  if (plan.gbkMissing.length) parts.push(`${plan.gbkMissing.length} \u4E2A\u5B57\u65E0\u6CD5\u5199\u5165\uFF08\u5DF2\u5199\u6210 ?\uFF09`);
  const big = plan.files.filter((f) => f.entities > SPARROW_ENTITY_LIMIT);
  if (big.length) parts.push(`${big.map((f) => f.fileName).join("\u3001")} \u8D85\u8FC7 1 \u4E07\u5B9E\u4F53\uFF08\u539F\u7248 sparrow \u5BFC\u5165\u4F1A\u62D2\u7EDD\uFF0CCAD \u4E0D\u53D7\u5F71\u54CD\uFF09`);
  return parts.join(" \xB7 ");
}

// scripts/assert-contour-dxf.ts
var pass = 0;
var fails = [];
var groups = /* @__PURE__ */ new Map();
var ok = (name, cond, detail = "") => {
  const g = name.split(".")[0];
  const s = groups.get(g) ?? { pass: 0, fail: 0 };
  groups.set(g, s);
  if (cond) {
    pass += 1;
    s.pass += 1;
  } else {
    s.fail += 1;
    fails.push(`${name}${detail ? `
    ${detail}` : ""}`);
  }
};
var near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
var text = (u8) => new TextDecoder("gbk").decode(u8);
var rot = (pts, deg, c = { x: 0, y: 0 }) => {
  const r = deg * Math.PI / 180;
  return pts.map((p) => ({
    x: c.x + (p.x - c.x) * Math.cos(r) - (p.y - c.y) * Math.sin(r),
    y: c.y + (p.x - c.x) * Math.sin(r) + (p.y - c.y) * Math.cos(r)
  }));
};
var rectPx = (w, h, x0 = 100, y0 = 100) => [
  { x: x0, y: y0 },
  { x: x0 + w, y: y0 },
  { x: x0 + w, y: y0 + h },
  { x: x0, y: y0 + h }
];
var seq = 0;
var mk = (pts, o = {}, holes = []) => ({
  id: `c${++seq}`,
  label: `\u7247${seq}`,
  points: pts.map((p) => ({ x: p.x, y: p.y, type: "corner" })),
  holes: holes.map((h) => h.map((p) => ({ x: p.x, y: p.y, type: "corner" }))),
  pointsHistory: [],
  rect: null,
  selectedAnchorIndices: [],
  primarySelectedIdx: null,
  visible: true,
  locked: false,
  color: "",
  physicalWidth: 600,
  physicalHeight: 400,
  copyCount: 1,
  partName: "9MM\u5939\u677F",
  partRowId: "r1",
  ...o
});
var bboxOf = (pts) => {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), minX: Math.min(...xs), minY: Math.min(...ys) };
};
{
  const s = text(buildDxfBytes({ polylines: [{ layer: "A", points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }] }], texts: [] }));
  ok("1.1 AC1009", s.includes("$ACADVER\n1\nAC1009\n"));
  ok("1.2 ANSI_936", s.includes("$DWGCODEPAGE\n3\nANSI_936\n"));
  ok("1.3 $INSUNITS=4", s.includes("$INSUNITS\n70\n4\n"));
  ok("1.4 \u65E0 TABLES", !s.includes("TABLES"));
  ok("1.5 POLYLINE/SEQEND \u914D\u5BF9", (s.match(/\nPOLYLINE\n/g) || []).length === (s.match(/\nSEQEND\n/g) || []).length);
  ok("1.6 EOF \u7ED3\u5C3E", s.endsWith("0\nEOF\n"));
}
{
  const bytes = Uint8Array.from(encodeGbk("9MM\u5939\u677F \u9760\u80CC"));
  ok("2.1 GBK \u5F80\u8FD4", text(bytes) === "9MM\u5939\u677F \u9760\u80CC", text(bytes));
  ok("2.2 emoji \u2192 ?", String.fromCharCode(...encodeGbk("A\u{1F600}")) === "A?");
  ok("2.3 \u7F3A\u5B57\u7EDF\u8BA1", gbkMissingChars("\u677F\u{1F600}").length === 1);
}
{
  const input = {
    polylines: [
      { layer: "\u9760\u80CC", points: [{ x: 0, y: 0 }, { x: 600.123456789, y: 0 }, { x: 600, y: 400 }, { x: 0, y: 400 }] },
      { layer: "\u9760\u80CC", points: [{ x: 10, y: 10 }, { x: 10, y: 20 }, { x: 20, y: 20 }] },
      { layer: "", points: [{ x: 1, y: 1 }] }
    ],
    texts: [
      { layer: "\u9760\u80CC", x: 300, y: 200, height: 16, text: "9MM\u5939\u677F" },
      { layer: "\u9760\u80CC", x: 300, y: 176, height: 16, text: "\u9760\u80CC: 60.0x40.0 cm" },
      { layer: "\u9760\u80CC", x: 0, y: 0, height: 1, text: "   " }
    ]
  };
  const a = buildDxfBytes(input);
  const b = buildDxfBytes2(input);
  ok("3.1 \u5B57\u8282\u5B8C\u5168\u4E00\u81F4", a.length === b.length && a.every((v, i) => v === b[i]), `len ${a.length} vs ${b.length}`);
}
{
  const r1 = partShapeOf(mk(rectPx(300, 200)));
  ok("4.1 \u8F74\u5BF9\u9F50\u77E9\u5F62\u6210\u529F", r1.ok);
  if (r1.ok) {
    const bb = bboxOf(r1.shape.outer);
    ok("4.2 \u5916\u6846 600\xD7400", near(bb.w, 600) && near(bb.h, 400), `${bb.w}\xD7${bb.h}`);
    ok("4.3 \u5DE6\u4E0B\u89D2\u5F52\u96F6", near(bb.minX, 0) && near(bb.minY, 0));
    ok("4.4 \u5916\u8F6E\u5ED3\u9006\u65F6\u9488", signedArea(r1.shape.outer) > 0);
    ok("4.5 \u6BD4\u4F8B\u6765\u81EA\u5361\u4E0A\u957F\u8FB9\u3001\u6838\u5BF9\u901A\u8FC7", r1.shape.scaleFrom === "card" && !!r1.shape.check?.ok);
  }
  const r2 = partShapeOf(mk(rot(rectPx(300, 200), 30, { x: 250, y: 200 })));
  ok("4.6 \u65CB\u8F6C 30\xB0 \u77E9\u5F62\u6210\u529F", r2.ok);
  if (r2.ok) {
    const bb = bboxOf(r2.shape.outer);
    ok("4.7 \u6446\u6B63\u540E\u5916\u6846 600\xD7400", near(bb.w, 600, 1e-3) && near(bb.h, 400, 1e-3), `${bb.w}\xD7${bb.h}`);
  }
  const r3 = partShapeOf(mk(rectPx(200, 300)));
  if (r3.ok) {
    const bb = bboxOf(r3.shape.outer);
    ok("4.8 \u7AD6\u653E\u4EF6\u6309\u53C2\u8003\u671D\u5411\u51FA\u56FE\uFF08\u5BBD\u9AD8\u4E92\u6362\uFF09", near(bb.w, 600) && near(bb.h, 400) && !!r3.shape.check?.ok, `${bb.w}\xD7${bb.h}`);
  } else ok("4.8 \u7AD6\u653E\u4EF6", false, r3.reason);
  const r3b = partShapeOf(mk(rectPx(300, 200)), { ref: { wMm: 400, hMm: 600, from: "row" } });
  ok("4.8b \u53C2\u8003\u7AD6\u653E \u2192 \u957F\u8FB9\u6CBF y\uFF08\u53EA\u8F6C 90\xB0\u3001\u4E0D\u955C\u50CF\uFF09", r3b.ok && near(r3b.shape.wMm, 400) && near(r3b.shape.hMm, 600) && signedArea(r3b.shape.outer) > 0);
  const curvy = mk(rectPx(300, 200), { physicalWidth: 610, physicalHeight: 400 });
  curvy.points[0].cpOut = { x: 100, y: -60 };
  curvy.points[1].cpIn = { x: -100, y: -60 };
  const r4 = partShapeOf(curvy);
  if (r4.ok) {
    const bb = bboxOf(r4.shape.outer);
    ok("4.9 \u66F2\u7EBF\u4EF6\u957F\u8FB9 = \u53C2\u8003\u957F\u8FB9 610", near(Math.max(bb.w, bb.h), 610, 1e-6), `${bb.w}\xD7${bb.h}`);
    ok("4.10 \u66F2\u7EBF\u88AB\u91C7\u6837\uFF08\u70B9\u6570 > \u951A\u70B9\uFF09", r4.shape.outer.length > 4);
  } else ok("4.9 \u66F2\u7EBF\u4EF6", false, r4.reason);
  const r5 = partShapeOf(mk(rectPx(300, 200), {}, [rectPx(50, 50, 150, 150)]));
  if (r5.ok) {
    ok("4.11 \u5B54\u6570\u91CF", r5.shape.holes.length === 1);
    const h = r5.shape.holes[0];
    ok("4.12 \u5B54\u987A\u65F6\u9488", signedArea(h) < 0);
    const hb = bboxOf(h);
    ok("4.13 \u5B54\u5728\u5916\u6846\u5185", hb.minX > 0 && hb.minY > 0 && hb.minX + hb.w < 600 && hb.minY + hb.h < 400);
    ok("4.14 \u5B54\u6309\u540C\u4E00\u6BD4\u4F8B\u7F29\u653E\uFF0850px\u2192100mm\uFF09", near(hb.w, 100) && near(hb.h, 100), `${hb.w}\xD7${hb.h}`);
  } else ok("4.11 \u5B54", false, r5.reason);
  const r6 = partShapeOf(mk(rectPx(300, 200), { cornerRadius: 20 }));
  ok("4.15 \u5706\u89D2\u88AB\u91C7\u6837", r6.ok && r6.shape.outer.length > 8, r6.ok ? String(r6.shape.outer.length) : r6.reason);
  if (r6.ok) {
    const bb = bboxOf(r6.shape.outer);
    ok("4.16 \u5706\u89D2\u4EF6\u5916\u6846 600\xD7400", near(bb.w, 600) && near(bb.h, 400), `${bb.w}\xD7${bb.h}`);
  }
  const r7 = partShapeOf(mk(rectPx(300, 200), { physicalWidth: 600, physicalHeight: 300 }));
  ok("4.17 \u8D85\u5BB9\u5DEE\uFF1A\u51E0\u4F55 600\xD7400 \u4E0D\u88AB\u62C9\u6210 600\xD7300", r7.ok && near(r7.shape.wMm, 600) && near(r7.shape.hMm, 400), r7.ok ? `${r7.shape.wMm}\xD7${r7.shape.hMm}` : r7.reason);
  ok("4.17b \u6838\u5BF9\uFF1A\u77ED\u8FB9\u5DEE +100\u3001\u6807\u4E0D\u901A\u8FC7", r7.ok && !!r7.shape.check && !r7.shape.check.ok && r7.shape.check.longOk && near(r7.shape.check.diffShort, 100));
  const f1 = partShapeOf(mk(rectPx(300, 200), { physicalWidth: 0 }));
  ok("4.18 \u6CA1\u6821\u51C6 + \u6CA1\u53C2\u8003\u5C3A\u5BF8 \u2192 uncalibrated\uFF08\u7EDD\u4E0D\u628A\u50CF\u7D20\u5F53 mm\uFF09", !f1.ok && f1.reason === "uncalibrated");
  const c1 = partShapeOf(mk(rectPx(300, 200), { physicalWidth: 0 }), { mmPerPx: 2 });
  ok("4.18b \u6709\u672C\u56FE\u6821\u51C6 \u2192 \u6309\u6821\u51C6\u51FA 600\xD7400\uFF0C\u65E0\u53C2\u8003\u4E0D\u6838\u5BF9", c1.ok && c1.shape.scaleFrom === "calibration" && near(c1.shape.wMm, 600) && c1.shape.check === null);
  const c2 = partShapeOf(mk(rectPx(300, 200)), { mmPerPx: 2.1, ref: { wMm: 600, hMm: 400, from: "row" } });
  ok("4.18c \u6821\u51C6\u4F18\u5148\uFF1A\u957F\u77ED\u8FB9\u90FD\u53EA\u6838\u5BF9\uFF08630 vs 600 \u8D85 \xB12%/\xB13mm\uFF09", c2.ok && c2.shape.scaleFrom === "calibration" && near(c2.shape.wMm, 630) && !!c2.shape.check && !c2.shape.check.longOk);
  const f2 = partShapeOf(mk([{ x: 0, y: 0 }, { x: 1, y: 1 }]));
  ok("4.19 \u70B9\u4E0D\u8DB3", !f2.ok && f2.reason === "noGeometry");
  const f3 = partShapeOf(mk(rectPx(300, 200)), { ref: null });
  ok("4.19b ref=null \u660E\u786E\u4E0D\u7528\u5361\u4E0A \u2192 uncalibrated", !f3.ok && f3.reason === "uncalibrated");
  const r8 = partShapeOf(mk(rectPx(300, 200)), { ref: { wMm: 800, hMm: 200, from: "row" } });
  ok("4.19c \u884C\u5C3A\u5BF8\u4F18\u5148\u4E8E\u5361\u4E0A\uFF1A\u957F\u8FB9 800\u3001\u77ED\u8FB9 533.3 \u6807\u4E0D\u901A\u8FC7", r8.ok && r8.shape.scaleFrom === "row" && near(r8.shape.wMm, 800) && near(r8.shape.hMm, 1600 / 3, 1e-6) && !r8.shape.check.ok);
  ok("4.20 \u5BB9\u5DEE\uFF1A100mm \u2192 3mm\uFF1B1000mm \u2192 20mm", near(sizeTolMm(100), 3) && near(sizeTolMm(1e3), 20));
  ok("4.21 \u8FB9\u754C\uFF1A\u77ED\u8FB9 +3 \u901A\u8FC7\u3001+3.1 \u4E0D\u901A\u8FC7", checkSize(1e3, 103, { wMm: 1e3, hMm: 100, from: "row" }).ok && !checkSize(1e3, 103.1, { wMm: 1e3, hMm: 100, from: "row" }).ok);
  ok("4.22 \u957F\u8FB9 +20 \u901A\u8FC7\uFF082%\uFF09", checkSize(1020, 100, { wMm: 1e3, hMm: 100, from: "row" }).ok);
  ok("4.23 \u5BBD\u9AD8\u4E92\u6362\u7B97\u5BF9\u4E0A", checkSize(200, 800, { wMm: 800, hMm: 200, from: "row" }).ok);
  const slim = mk(rot(rectPx(1e3, 100), 0.5, { x: 600, y: 150 }), { physicalWidth: 1e3, physicalHeight: 100 });
  const s5 = partShapeOf(slim);
  if (s5.ok) {
    const bb = bboxOf(s5.shape.outer);
    ok("4.24 \u2605\u7EC6\u957F\u4EF6\u8F6C 0.5\xB0\uFF1A\u5916\u6846 1000\xD7100\u3001\u6838\u5BF9\u901A\u8FC7", near(bb.w, 1e3, 1e-3) && near(bb.h, 100, 0.05) && !!s5.shape.check?.ok, `${bb.w}\xD7${bb.h}`);
  } else ok("4.24 \u7EC6\u957F\u4EF6", false, s5.reason);
  const a7 = partShapeOf(mk(rot(rectPx(300, 200), 37.3, { x: 250, y: 200 })));
  ok("4.25 \u4EFB\u610F\u89D2\u5EA6\uFF0837.3\xB0\uFF09\u2192 600\xD7400", a7.ok && near(a7.shape.wMm, 600, 1e-3) && near(a7.shape.hMm, 400, 1e-3), a7.ok ? `${a7.shape.wMm}\xD7${a7.shape.hMm}` : a7.reason);
  ok("4.26 calibrationOf\uFF1A\u957F\u8FB9 300px = 600mm \u2192 2", near(calibrationOf(mk(rectPx(300, 200)), 600) ?? 0, 2));
  ok("4.27 \u659C\u653E\u540C\u6837\u91CF\u957F\u8FB9", near(calibrationOf(mk(rot(rectPx(300, 200), 30, { x: 250, y: 200 })), 600) ?? 0, 2, 1e-6));
  ok("4.28 \u957F\u8FB9 \u22640 \u2192 null", calibrationOf(mk(rectPx(300, 200)), 0) === null);
}
{
  ok("5.1 \u975E\u6CD5\u5B57\u7B26", fileBaseOf("a/b:c") === "abc");
  ok("5.2 \u7A7A \u2192 parts", fileBaseOf("  ") === "parts" && fileBaseOf("///") === "parts");
  ok("5.3 \u4FDD\u7559\u540D", fileBaseOf("CON") === "_CON" && fileBaseOf("com1") === "_com1");
  const used = /* @__PURE__ */ new Set();
  const n1 = uniqueFileName(used, "9MM");
  const n2 = uniqueFileName(used, "9MM");
  const n3 = uniqueFileName(used, "9mm");
  ok("5.4 \u91CD\u540D -2/-3\uFF08\u4E0D\u533A\u5206\u5927\u5C0F\u5199\uFF09", n1 === "9MM.dxf" && n2 === "9MM-2.dxf" && n3 === "9mm-3.dxf", `${n1},${n2},${n3}`);
  ok("5.5 \u578B\u53F7\u7F16\u7801", modelCodeOf("ks1234 \xB7 \u529F\u80FD\u6C99\u53D1 \xB7 3.2\u7C73") === "KS1234");
  ok("5.6 ZIP \u540D", zipFileNameOf("KS1234-B \xB7 \u9AD8\u7BB1\u5E8A") === "KS1234-B.zip" && zipFileNameOf("") === "DXF.zip");
  ok("5.7 \u56FE\u5C42\u540D\u515C\u5E95", layerNameOf({ label: "", partName: "" }, 2) === "\u8F6E\u5ED3 3" && layerNameOf({ label: "a=b" }, 0) === "ab");
}
{
  const lines = annotationLines({ partName: "9MM\u5939\u677F" }, "\u9760\u80CC", { areaMm2: 24e4, wMm: 600, hMm: 400 }, 2, "m2");
  ok("6.1 \u56DB\u884C\u5185\u5BB9", JSON.stringify(lines) === JSON.stringify(["9MM\u5939\u677F", "\u9760\u80CC: 60.0x40.0 cm", "Qty: 2", "Area: 0.24 m2"]), JSON.stringify(lines));
  ok("6.2 \u65E0\u7269\u6599\u540D \u2192 \u4E09\u884C", annotationLines({}, "x", { areaMm2: 0, wMm: 1, hMm: 1 }, 1, "m2").length === 3);
  ok("6.3 \u5B57\u9AD8 = min\xD70.04", near(textHeightOf(600, 400), 16));
  ok("6.4 ft2", annotationLines({}, "x", { areaMm2: 1e6, wMm: 1, hMm: 1 }, 1, "ft2")[2] === "Area: 10.76 sq ft");
}
{
  const list = [
    mk(rectPx(300, 200), { partName: "9MM", copyCount: 3 }),
    mk(rectPx(300, 200), { partName: "9MM" }),
    mk(rectPx(300, 200), { partName: "SG304\u771F\u76AE", partRowId: "" }),
    mk(rectPx(300, 200), { partName: "", label: "\u65E0\u540D" }),
    mk(rectPx(300, 200), { visible: false }),
    mk(rectPx(300, 200), { physicalHeight: 0 }),
    mk(rectPx(300, 200), { partName: "9MM", physicalWidth: 600, physicalHeight: 300 })
  ];
  const plan = planContourDxf(list, { modelNumber: "KS1234 \xB7 \u529F\u80FD\u6C99\u53D1" });
  const names = plan.files.map((f) => f.fileName).sort();
  ok("7.1 \u6309\u540D\u79F0\u5206 3 \u6876", JSON.stringify(names) === JSON.stringify(["9MM.dxf", "SG304\u771F\u76AE.dxf", "parts.dxf"].sort()), JSON.stringify(names));
  ok("7.2 \u4E0B\u8F7D\u540D = \u578B\u53F7.zip", plan.downloadName === "KS1234.zip");
  const f9 = plan.files.find((f) => f.fileName === "9MM.dxf");
  ok("7.3 9MM \u4EF6\u6570 = 3+1+1", f9.pieces === 5 && f9.contours === 3, `${f9.pieces}/${f9.contours}`);
  const s9 = text(f9.bytes);
  ok("7.4 9MM \u6587\u4EF6\u91CC 5 \u6761 POLYLINE", (s9.match(/\nPOLYLINE\n/g) || []).length === 5);
  ok("7.5 \u8DF3\u8FC7\uFF1A\u9690\u85CF + \u672A\u6807\u5B9A", plan.skipped.length === 2 && plan.skipped.some((s) => s.reason === "hidden") && plan.skipped.some((s) => s.reason === "uncalibrated"));
  ok("7.6 \u672A\u7ED1\u5B9A\u8BA1\u6570", plan.unbound === 1, String(plan.unbound));
  ok("7.7 \u8D85\u5BB9\u5DEE\u70B9\u540D\uFF08\u51E0\u4F55 600\xD7400 vs \u5361\u4E0A 600\xD7300\uFF09", plan.sizeMismatch.length === 1 && near(plan.sizeMismatch[0].check.diffShort, 100));
  const sum = planSummary(plan);
  ok("7.8 \u6C47\u603B\u542B\u5404\u9879", /已导出 3 个 DXF/.test(sum) && /已隐藏 1/.test(sum) && /没有尺寸（未校准、无行尺寸） 1/.test(sum) && /未绑定行 1/.test(sum) && /超出容差/.test(sum), sum);
  const single = planContourDxf([mk(rectPx(300, 200), { partName: "12MM" })], { modelNumber: "KS1" });
  ok("7.9 \u5355\u6876\u76F4\u63A5 .dxf", single.downloadName === "12MM.dxf");
  const none = planContourDxf([mk(rectPx(300, 200), { visible: false })]);
  ok("7.10 \u5168\u90E8\u8DF3\u8FC7 \u2192 \u65E0\u6587\u4EF6", none.files.length === 0 && none.downloadName === "");
  const cp = planContourDxf([mk(rectPx(300, 200), { partName: "A", copyCount: 2 })]);
  const xs = [...text(cp.files[0].bytes).matchAll(/\n10\n([-\d.]+)\n/g)].map((m) => Number(m[1]));
  ok("7.11 \u590D\u5236\u4EF6\u95F4\u8DDD 1.3\xD7\u5BBD", xs.includes(780), JSON.stringify(xs.slice(0, 12)));
  const po = planContourDxf([mk(rectPx(300, 200), { partName: "B", copyCount: 1, physicalWidth: 0 })], {
    partOf: () => ({ opts: { mmPerPx: 2, ref: { wMm: 600, hMm: 400, from: "row" } }, qty: 4 })
  });
  ok("7.12 partOf\uFF1A\u4EF6\u6570\u6309\u884C\u5408\u8BA1 4\u3001\u6309\u6821\u51C6\u51FA\u5F62", po.files.length === 1 && po.files[0].pieces === 4 && po.sizeMismatch.length === 0, JSON.stringify(po.skipped));
  ok("7.13 \u6807\u6CE8\u5199\u51E0\u4F55\u5C3A\u5BF8", /: 60\.0x40\.0 cm/.test(text(po.files[0].bytes)) && /Qty: 4/.test(text(po.files[0].bytes)));
}
var GROUP_LABEL = { "1": "\u5B57\u8282\u683C\u5F0F", "2": "GBK", "3": "\u4E0E\u6E90\u9879\u76EE\u5BF9\u62CD", "4": "\u51E0\u4F55", "5": "\u547D\u540D", "6": "\u6587\u5B57", "7": "\u7F16\u6392" };
for (const [g, s] of [...groups].sort(([a], [b]) => Number(a) - Number(b))) {
  console.log(`  ${s.fail ? "\u2717" : "\u2713"} ${g} ${GROUP_LABEL[g] ?? ""}\uFF1A${s.pass} \u901A\u8FC7${s.fail ? ` / ${s.fail} \u5931\u8D25` : ""}`);
}
console.log(`
\u8F6E\u5ED3\u5BFC\u51FA DXF\uFF1A${pass} \u901A\u8FC7 / ${fails.length} \u5931\u8D25`);
for (const f of fails) console.log(`  \u2717 ${f}`);
if (fails.length) process.exit(1);
