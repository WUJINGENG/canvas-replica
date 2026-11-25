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
    const h = maxY - minY;
    const area = w * h;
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
        height: h,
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
var hasHandle3 = hasHandle2;
function toPenAnchors(anchors) {
  return anchors.map((a) => {
    const cpIn = a.cpIn ? { x: a.cpIn.x, y: a.cpIn.y } : { x: 0, y: 0 };
    const cpOut = a.cpOut ? { x: a.cpOut.x, y: a.cpOut.y } : { x: 0, y: 0 };
    const smooth = hasHandle2(cpOut) && hasHandle2(cpIn) && Math.abs(cpIn.x + cpOut.x) < 0.5 && Math.abs(cpIn.y + cpOut.y) < 0.5;
    return { x: a.x, y: a.y, cpIn, cpOut, smooth };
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
  const rect = getMinAreaRect(px);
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
function stretchOf(pxW, pxH, physW, physH) {
  const pxLong = Math.max(pxW, pxH);
  const pxShort = Math.min(pxW, pxH);
  const phLong = Math.max(physW, physH);
  const phShort = Math.min(physW, physH);
  if (!(pxShort > 0) || !(phShort > 0)) return 0;
  return Math.abs(phLong / pxLong / (phShort / pxShort) - 1);
}
function aspectCheckOf(c) {
  const px = outlinePixelsOf(c);
  const r = rectifyPixels(px);
  if (!r) return null;
  const { w, h } = r.box;
  const shapeRatio = Math.max(w, h) / Math.min(w, h);
  const physW = finite(c.physicalWidth);
  const physH = finite(c.physicalHeight);
  const calibrated = physW > 0 && physH > 0;
  return {
    pxW: w,
    pxH: h,
    shapeRatio,
    cardRatio: calibrated ? Math.max(physW, physH) / Math.min(physW, physH) : null,
    stretch: calibrated ? stretchOf(w, h, physW, physH) : null
  };
}
function contourToExportShape(c, samplesPerCurve = EXPORT_SAMPLES_PER_CURVE) {
  const outerPx = outlinePixelsOf(c, samplesPerCurve);
  if (outerPx.length < 3) return { ok: false, reason: "noGeometry" };
  const physW = finite(c.physicalWidth);
  const physH = finite(c.physicalHeight);
  if (!(physW > 0) || !(physH > 0)) return { ok: false, reason: "uncalibrated" };
  const rectified = rectifyPixels(outerPx);
  if (!rectified) return { ok: false, reason: "degenerate" };
  const { rotate, box: rb } = rectified;
  const outerRot = outerPx.map(rotate);
  const isRectWLarger = rb.w >= rb.h;
  const longRect = isRectWLarger ? rb.w : rb.h;
  const shortRect = isRectWLarger ? rb.h : rb.w;
  const isPhysWLarger = physW >= physH;
  const longPhys = isPhysWLarger ? physW : physH;
  const shortPhys = isPhysWLarger ? physH : physW;
  const scaleLong = longPhys / longRect;
  const scaleShort = shortPhys / shortRect;
  const stretch = stretchOf(rb.w, rb.h, physW, physH);
  const ccx = (rb.minX + rb.maxX) / 2;
  const ccy = (rb.minY + rb.maxY) / 2;
  const map = (pRot) => {
    const rx = pRot.x - ccx;
    const ry = pRot.y - ccy;
    let fx;
    let fy;
    if (isRectWLarger) {
      if (isPhysWLarger) {
        fx = rx * scaleLong;
        fy = ry * scaleShort;
      } else {
        fx = -ry * scaleShort;
        fy = rx * scaleLong;
      }
    } else if (isPhysWLarger) {
      fx = ry * scaleLong;
      fy = -rx * scaleShort;
    } else {
      fx = rx * scaleShort;
      fy = ry * scaleLong;
    }
    return { x: fx, y: -fy };
  };
  const outerMm = outerRot.map(map);
  const ob = bbox(outerMm);
  const shift = (p) => ({ x: p.x - ob.minX, y: p.y - ob.minY });
  const outer = outerMm.map(shift);
  if (signedArea(outer) < 0) outer.reverse();
  const holes = holePixelsOf(c, samplesPerCurve).map((h) => {
    const pts = h.map((p) => shift(map(rotate(p))));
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
      stretch
    }
  };
}

// src/app/editor/business/contour/export/annotate.ts
var TEXT_HEIGHT_RATIO = 0.04;
var TEXT_LINE_GAP = 1.5;
function areaText(areaMm2, unit) {
  const m2 = areaMm2 / 1e6;
  return unit === "ft2" ? `${(m2 * 10.7639104).toFixed(2)} sq ft` : `${m2.toFixed(2)} m2`;
}
function annotationLines(c, layerName, shape, unit) {
  const w = Number(c.physicalWidth) || 0;
  const h = Number(c.physicalHeight) || 0;
  const name = String(c.partName ?? "").trim();
  return [
    ...name ? [name] : [],
    `${layerName}: ${(w / 10).toFixed(1)}x${(h / 10).toFixed(1)} cm`,
    `Qty: ${Math.max(1, Math.round(Number(c.copyCount) || 1))}`,
    `Area: ${areaText(shape.areaMm2, unit)}`
  ];
}
function textHeightOf(physW, physH) {
  return Math.min(Number(physW) || 0, Number(physH) || 0) * TEXT_HEIGHT_RATIO;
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
  uncalibrated: "\u672A\u586B\u7269\u7406\u5C3A\u5BF8"
};
var SPARROW_ENTITY_LIMIT = 1e4;
var STRETCH_WARN = 0.02;
function planContourDxf(contours2, ctx = {}) {
  const unit = ctx.areaUnit === "ft2" ? "ft2" : "m2";
  const buckets = /* @__PURE__ */ new Map();
  const skipped = [];
  const stretched = [];
  const missing = /* @__PURE__ */ new Set();
  let unbound = 0;
  let rowY = 0;
  let prevContainerH = 0;
  contours2.forEach((c, index) => {
    const layer = layerNameOf(c, index);
    if (c.visible === false) {
      skipped.push({ id: c.id, name: layer, reason: "hidden" });
      return;
    }
    const res = contourToExportShape(c);
    if (!res.ok) {
      skipped.push({ id: c.id, name: layer, reason: res.reason });
      return;
    }
    const shape = res.shape;
    if (shape.stretch > STRETCH_WARN) stretched.push({ id: c.id, name: layer, stretch: shape.stretch });
    if (!String(c.partRowId ?? "").trim()) unbound += 1;
    const key = bucketKeyOf(c);
    let b = buckets.get(key);
    if (!b) {
      b = { key, polylines: [], texts: [], contours: 0, pieces: 0 };
      buckets.set(key, b);
    }
    b.contours += 1;
    const physW = Number(c.physicalWidth) || 0;
    const physH = Number(c.physicalHeight) || 0;
    const containerH = Math.max(shape.hMm, Math.min(physW, physH) * 0.2);
    if (prevContainerH > 0) rowY -= Math.max(prevContainerH, containerH) * 1.5;
    prevContainerH = containerH;
    const cnt = Math.max(1, Math.round(Number(c.copyCount) || 1));
    const lines = annotationLines(c, layer, shape, unit);
    for (const t of lines) for (const ch of gbkMissingChars(t)) missing.add(ch);
    for (const ch of gbkMissingChars(layer)) missing.add(ch);
    const height = textHeightOf(physW, physH);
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
  return { files, skipped, unbound, stretched, gbkMissing: [...missing], downloadName };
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
  if (plan.stretched.length) {
    const top = [...plan.stretched].sort((a, b) => b.stretch - a.stretch);
    const list = top.slice(0, 3).map((s) => `${s.name} ${(s.stretch * 100).toFixed(1)}%`).join("\u3001");
    parts.push(
      `\u26A0 ${plan.stretched.length} \u6761\u6309\u5361\u4E0A\u5BBD\u9AD8\u88AB\u62C9\u4F38\uFF08${list}${top.length > 3 ? " \u7B49" : ""}\uFF09\uFF1A\u5916\u6846\u5DF2\u4E0E\u5BBD\xD7\u9AD8\u4E00\u81F4\uFF0C\u5F62\u72B6\u6709\u53D8\u5F62\uFF0C\u8BF7\u6838\u5BF9\u5BBD/\u9AD8 mm`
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
  const r1 = contourToExportShape(mk(rectPx(300, 200)));
  ok("4.1 \u8F74\u5BF9\u9F50\u77E9\u5F62\u6210\u529F", r1.ok);
  if (r1.ok) {
    const bb = bboxOf(r1.shape.outer);
    ok("4.2 \u5916\u6846 600\xD7400", near(bb.w, 600) && near(bb.h, 400), `${bb.w}\xD7${bb.h}`);
    ok("4.3 \u5DE6\u4E0B\u89D2\u5F52\u96F6", near(bb.minX, 0) && near(bb.minY, 0));
    ok("4.4 \u5916\u8F6E\u5ED3\u9006\u65F6\u9488", signedArea(r1.shape.outer) > 0);
    ok("4.5 \u7B49\u6BD4\u65F6 stretch\u22480", r1.shape.stretch < 1e-9, String(r1.shape.stretch));
  }
  const r2 = contourToExportShape(mk(rot(rectPx(300, 200), 30, { x: 250, y: 200 })));
  ok("4.6 \u65CB\u8F6C 30\xB0 \u77E9\u5F62\u6210\u529F", r2.ok);
  if (r2.ok) {
    const bb = bboxOf(r2.shape.outer);
    ok("4.7 \u65CB\u6B63\u540E\u5916\u6846 600\xD7400", near(bb.w, 600, 1e-3) && near(bb.h, 400, 1e-3), `${bb.w}\xD7${bb.h}`);
  }
  const r3 = contourToExportShape(mk(rectPx(200, 300)));
  if (r3.ok) {
    const bb = bboxOf(r3.shape.outer);
    ok("4.8 \u7AD6\u653E\u4EF6\u6309\u5361\u4E0A\u5BBD\u9AD8\u51FA\u56FE", near(bb.w, 600) && near(bb.h, 400), `${bb.w}\xD7${bb.h}`);
  } else ok("4.8 \u7AD6\u653E\u4EF6", false, r3.reason);
  const curvy = mk(rectPx(300, 200), { physicalWidth: 610, physicalHeight: 400 });
  curvy.points[0].cpOut = { x: 100, y: -60 };
  curvy.points[1].cpIn = { x: -100, y: -60 };
  const r4 = contourToExportShape(curvy);
  if (r4.ok) {
    const bb = bboxOf(r4.shape.outer);
    ok("4.9 \u66F2\u7EBF\u4EF6\u5916\u6846\u4E25\u683C = \u5BBD\xD7\u9AD8", near(bb.w, 610) && near(bb.h, 400), `${bb.w}\xD7${bb.h}`);
    ok("4.10 \u66F2\u7EBF\u88AB\u91C7\u6837\uFF08\u70B9\u6570 > \u951A\u70B9\uFF09", r4.shape.outer.length > 4);
  } else ok("4.9 \u66F2\u7EBF\u4EF6", false, r4.reason);
  const r5 = contourToExportShape(mk(rectPx(300, 200), {}, [rectPx(50, 50, 150, 150)]));
  if (r5.ok) {
    ok("4.11 \u5B54\u6570\u91CF", r5.shape.holes.length === 1);
    const h = r5.shape.holes[0];
    ok("4.12 \u5B54\u987A\u65F6\u9488", signedArea(h) < 0);
    const hb = bboxOf(h);
    ok("4.13 \u5B54\u5728\u5916\u6846\u5185", hb.minX > 0 && hb.minY > 0 && hb.minX + hb.w < 600 && hb.minY + hb.h < 400);
    ok("4.14 \u5B54\u6309\u6BD4\u4F8B\u7F29\u653E\uFF0850px\u2192100mm\uFF09", near(hb.w, 100) && near(hb.h, 100), `${hb.w}\xD7${hb.h}`);
  } else ok("4.11 \u5B54", false, r5.reason);
  const r6 = contourToExportShape(mk(rectPx(300, 200), { cornerRadius: 20 }));
  ok("4.15 \u5706\u89D2\u88AB\u91C7\u6837", r6.ok && r6.shape.outer.length > 8, r6.ok ? String(r6.shape.outer.length) : r6.reason);
  if (r6.ok) {
    const bb = bboxOf(r6.shape.outer);
    ok("4.16 \u5706\u89D2\u4EF6\u5916\u6846\u4ECD = \u5BBD\xD7\u9AD8", near(bb.w, 600) && near(bb.h, 400), `${bb.w}\xD7${bb.h}`);
  }
  const r7 = contourToExportShape(mk(rectPx(300, 200), { physicalWidth: 600, physicalHeight: 300 }));
  ok("4.17 \u62C9\u4F38\u91CF = |2/1.5 \u2212 1|", r7.ok && near(r7.shape.stretch, 2 / 1.5 - 1, 1e-9), r7.ok ? String(r7.shape.stretch) : r7.reason);
  const f1 = contourToExportShape(mk(rectPx(300, 200), { physicalWidth: 0 }));
  ok("4.18 \u672A\u6807\u5B9A", !f1.ok && f1.reason === "uncalibrated");
  const f2 = contourToExportShape(mk([{ x: 0, y: 0 }, { x: 1, y: 1 }]));
  ok("4.19 \u70B9\u4E0D\u8DB3", !f2.ok && f2.reason === "noGeometry");
}
{
  const c1 = mk(rectPx(300, 200), { physicalWidth: 600, physicalHeight: 300 });
  const a1 = aspectCheckOf(c1);
  const e1 = contourToExportShape(c1);
  ok("4.20 \u6BD4\u4F8B\u5BF9\u6BD4\uFF1A\u56FE\u5F62 1.50 / \u5361\u4E0A 2.00", !!a1 && near(a1.shapeRatio, 1.5) && near(a1.cardRatio ?? 0, 2));
  ok("4.21 \u5361\u7247\u62C9\u4F38 = \u5BFC\u51FA\u62C9\u4F38", !!a1 && e1.ok && near(a1.stretch ?? -1, e1.shape.stretch, 1e-12), `${a1?.stretch} vs ${e1.ok ? e1.shape.stretch : "-"}`);
  const a2 = aspectCheckOf(mk(rectPx(200, 300)));
  ok("4.22 \u7AD6\u653E\u4EF6\u4E0D\u8BEF\u62A5\uFF08\u53EA\u770B\u957F\u77ED\u6BD4\uFF09", !!a2 && (a2.stretch ?? 1) < 1e-9, String(a2?.stretch));
  const a3 = aspectCheckOf(mk(rectPx(300, 200), { physicalWidth: 0 }));
  ok("4.23 \u672A\u586B\u5BBD/\u9AD8 \u2192 cardRatio=null", !!a3 && a3.cardRatio === null && a3.stretch === null);
  ok("4.24 stretchOf \u5BF9\u79F0", near(stretchOf(300, 200, 600, 300), stretchOf(200, 300, 300, 600)));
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
  const lines = annotationLines({ partName: "9MM\u5939\u677F", copyCount: 2, physicalWidth: 600, physicalHeight: 400 }, "\u9760\u80CC", { areaMm2: 24e4 }, "m2");
  ok("6.1 \u56DB\u884C\u5185\u5BB9", JSON.stringify(lines) === JSON.stringify(["9MM\u5939\u677F", "\u9760\u80CC: 60.0x40.0 cm", "Qty: 2", "Area: 0.24 m2"]), JSON.stringify(lines));
  ok("6.2 \u65E0\u7269\u6599\u540D \u2192 \u4E09\u884C", annotationLines({ copyCount: 1, physicalWidth: 1, physicalHeight: 1 }, "x", { areaMm2: 0 }, "m2").length === 3);
  ok("6.3 \u5B57\u9AD8 = min\xD70.04", near(textHeightOf(600, 400), 16));
  ok("6.4 ft2", annotationLines({ physicalWidth: 1, physicalHeight: 1 }, "x", { areaMm2: 1e6 }, "ft2")[2] === "Area: 10.76 sq ft");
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
  ok("7.7 \u62C9\u4F38\u70B9\u540D", plan.stretched.length === 1 && plan.stretched[0].stretch > STRETCH_WARN);
  const sum = planSummary(plan);
  ok("7.8 \u6C47\u603B\u542B\u5404\u9879", /已导出 3 个 DXF/.test(sum) && /已隐藏 1/.test(sum) && /未填物理尺寸 1/.test(sum) && /未绑定行 1/.test(sum) && /拉伸/.test(sum), sum);
  const single = planContourDxf([mk(rectPx(300, 200), { partName: "12MM" })], { modelNumber: "KS1" });
  ok("7.9 \u5355\u6876\u76F4\u63A5 .dxf", single.downloadName === "12MM.dxf");
  const none = planContourDxf([mk(rectPx(300, 200), { visible: false })]);
  ok("7.10 \u5168\u90E8\u8DF3\u8FC7 \u2192 \u65E0\u6587\u4EF6", none.files.length === 0 && none.downloadName === "");
  const cp = planContourDxf([mk(rectPx(300, 200), { partName: "A", copyCount: 2 })]);
  const xs = [...text(cp.files[0].bytes).matchAll(/\n10\n([-\d.]+)\n/g)].map((m) => Number(m[1]));
  ok("7.11 \u590D\u5236\u4EF6\u95F4\u8DDD 1.3\xD7\u5BBD", xs.includes(780), JSON.stringify(xs.slice(0, 12)));
}
var GROUP_LABEL = { "1": "\u5B57\u8282\u683C\u5F0F", "2": "GBK", "3": "\u4E0E\u6E90\u9879\u76EE\u5BF9\u62CD", "4": "\u51E0\u4F55", "5": "\u547D\u540D", "6": "\u6587\u5B57", "7": "\u7F16\u6392" };
for (const [g, s] of [...groups].sort(([a], [b]) => Number(a) - Number(b))) {
  console.log(`  ${s.fail ? "\u2717" : "\u2713"} ${g} ${GROUP_LABEL[g] ?? ""}\uFF1A${s.pass} \u901A\u8FC7${s.fail ? ` / ${s.fail} \u5931\u8D25` : ""}`);
}
console.log(`
\u8F6E\u5ED3\u5BFC\u51FA DXF\uFF1A${pass} \u901A\u8FC7 / ${fails.length} \u5931\u8D25`);
for (const f of fails) console.log(`  \u2717 ${f}`);
if (fails.length) process.exit(1);
