// src/app/editor/business/reviewRows.ts
var REVIEW_COLUMNS = [
  // 列顺序 = **老项目（CostPro-AI）的 12 列口径**（`AIAssistant.jsx:224`）：
  // 类别 名称 子部件名称 尺寸 数量 包板 等份 备注 利用率 单价 拆分 **工艺**
  // 工艺必须放最后一列 —— 后面核算函数按这个顺序取值（用户口径 2026-11-02：顺序不能改，老项目就是这个）。
  { key: "category", zh: "\u7C7B\u522B", recognized: true },
  { key: "name", zh: "\u540D\u79F0", recognized: true },
  { key: "subPart", zh: "\u5B50\u90E8\u4EF6\u540D\u79F0", recognized: true },
  { key: "size", zh: "\u5C3A\u5BF8", recognized: true },
  { key: "qty", zh: "\u6570\u91CF", recognized: true },
  { key: "board", zh: "\u5305\u677F", recognized: false },
  { key: "portions", zh: "\u7B49\u4EFD", recognized: false },
  { key: "remark", zh: "\u5907\u6CE8", recognized: false },
  { key: "utilization", zh: "\u5229\u7528\u7387", recognized: false },
  { key: "unitPrice", zh: "\u5355\u4EF7", recognized: false },
  { key: "split", zh: "\u62C6\u5206", recognized: false },
  { key: "process", zh: "\u5DE5\u827A", recognized: true }
];
var REVIEW_COLUMN_COUNT = REVIEW_COLUMNS.length;
var COL = Object.fromEntries(REVIEW_COLUMNS.map((column, index) => [column.key, index]));
var REVIEW_HEADERS = REVIEW_COLUMNS.map((column) => column.zh);
var FIELD_ORDER = REVIEW_COLUMNS.filter((column) => column.recognized).map((column) => column.key);

// src/app/editor/business/contour/algo/d3-contour-lite.ts
var e10 = Math.sqrt(50);
var e5 = Math.sqrt(10);
var e2 = Math.sqrt(2);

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
function bezierContourToPolyline(contour2, segmentsPerCurve = 20) {
  if (contour2.length < 2) {
    return contour2.map((p) => ({ x: p.x, y: p.y }));
  }
  const result = [];
  for (let i = 0; i < contour2.length; i++) {
    const curr = contour2[i];
    const next = contour2[(i + 1) % contour2.length];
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

// src/app/editor/business/contour/algo/aiRead.ts
var C_CAT = 0;
var C_NAME = 1;
var C_SUB = 2;
var C_SIZE = 3;
var C_QTY = 4;
function parseSizeNums(text) {
  const main = String(text || "").split("\u7A7A")[0].replace(/[（(][^)）]*[)）]/g, " ").replace(/(厘米|毫米|cm|mm)/gi, " ").replace(/[×✕✖╳＊Xx]/g, "*").replace(/[、，,／/]/g, "*");
  const m = main.match(/(\d+(?:\.\d+)?)\s*(?:\*|\s)\s*(\d+(?:\.\d+)?)/);
  return m ? [parseFloat(m[1]), parseFloat(m[2])] : null;
}
function parseQty(v) {
  const n = parseInt(String(v ?? "").replace(/[^\d]/g, ""), 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}
function regularSizeText(text) {
  return String(text || "").split("\u7A7A")[0].replace(/[\s、，,]+$/g, "").replace(/[*×✕✖╳＊／/]+$/g, "").trim();
}
function toMm(value, unit) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round((unit === "mm" ? n : n * 10) * 100) / 100;
}
function buildApplyPatch(input) {
  const patch = {};
  const name = String(input?.name || "").trim();
  const sub = String(input?.subName || "").trim();
  const label = sub || name;
  if (label) patch.label = label;
  if (name) patch.partName = name;
  const category = String(input?.category || "").trim();
  if (category) patch.partCategory = category;
  const rowId = String(input?.rowId || "").trim();
  if (rowId) patch.partRowId = rowId;
  const size = regularSizeText(input?.sizeText || "");
  if (size) patch.sizeText = size;
  const hint = String(input?.hint || "").trim();
  if (hint) patch.sizeHint = hint;
  const sizeOnly = input?.sizeOnly === true;
  if (sizeOnly) {
    const numsOnly = parseSizeNums(input?.sizeText || "");
    if (numsOnly && numsOnly[0] > 0 && numsOnly[1] > 0) {
      const u = input?.unit === "mm" ? "mm" : "cm";
      patch.physicalWidth = toMm(numsOnly[0], u);
      patch.physicalHeight = toMm(numsOnly[1], u);
    }
    return patch;
  }
  const unit = input?.unit === "mm" ? "mm" : "cm";
  const nums = parseSizeNums(input?.sizeText || "");
  if (nums && nums[0] > 0 && nums[1] > 0) {
    patch.physicalWidth = toMm(nums[0], unit);
    patch.physicalHeight = toMm(nums[1], unit);
  }
  patch.copyCount = parseQty(input?.qty);
  return patch;
}

// src/app/editor/business/contour/algo/box.ts
var clamp01 = (value) => Math.min(1, Math.max(0, value));
function normalizeBox2(raw) {
  if (!Array.isArray(raw) || raw.length < 4) return null;
  const nums = raw.slice(0, 4).map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return null;
  let [x0, y0, x1, y1] = nums;
  if (x1 < x0 || y1 < y0) {
    x1 = x0 + Math.abs(x1);
    y1 = y0 + Math.abs(y1);
  }
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  const box = [r4(clamp01(x0)), r4(clamp01(y0)), r4(clamp01(x1)), r4(clamp01(y1))];
  if (box[2] - box[0] <= 0 || box[3] - box[1] <= 0) return null;
  return box;
}

// src/app/editor/business/contour/algo/autoFillRun.ts
function rowToPart(row, bbox2, idx, unit = "cm", rowId = "") {
  const r = Array.isArray(row) ? row : [];
  const name = String(r[C_NAME] || "").trim();
  return {
    idx,
    row: r,
    // ★ 用料表**行身份**（rid）：从交接一路带到这里 —— 导出时用它把「轮廓 ↔ 用料表行」绑死。
    //   为什么不能用名称：用料表里的名称会被用户改（实测：9MM夹板 → 8MM），一改就断。
    rowId: String(rowId || ""),
    name,
    // 物料名称
    category: String(r[C_CAT] || "").trim(),
    // 物料类别（导出文件名模板变量用）
    subName: String(r[C_SUB] || "").trim() || name,
    // 子部件名称（空则退回物料名称）
    sizeText: regularSizeText(String(r[C_SIZE] || "").trim()),
    // 常规尺寸（去掉"空…"挖空段）
    unit,
    qty: parseQty(r[C_QTY]),
    bbox: normalizeBox2(bbox2),
    confidence: null
    // 不再调模型，没有置信度这个概念（配对用不上）
  };
}
function rowsToParts({ rows = [], boxes = [], rowIds = [], unit = "cm" } = {}) {
  return (Array.isArray(rows) ? rows : []).map((row, i) => rowToPart(row, boxes?.[i], i, unit, rowIds?.[i] || ""));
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

// src/app/editor/business/contour/writeback.ts
function contourIsClosed(contour2) {
  const cmds = contour2?._pathContent;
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

// src/app/editor/business/rowParts.ts
function mergePartRows(rows) {
  const order = [];
  const groups = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const key = String(r.partKey || r.rid);
    const list = groups.get(key);
    if (list) list.push(r);
    else {
      groups.set(key, [r]);
      order.push(key);
    }
  }
  return order.map((partKey) => {
    const members = groups.get(partKey);
    const rep = members.find((r) => r.rid === partKey) ?? members[0];
    const qtys = members.map((r) => parseQty(r.c?.[COL.qty]));
    const total = qtys.reduce((a, b) => a + b, 0);
    const box = (normalizeBox2(rep.box) ? rep : members.find((r) => normalizeBox2(r.box)))?.box;
    const c = (rep.c ?? []).slice();
    if (members.length > 1) c[COL.qty] = String(total);
    return {
      partKey,
      /* 代表行的 boxBorrowed 随行带出：合件组的代表行是原行（不借），独立的复制行自己就是代表行 */
      row: { rid: partKey, c, ...box ? { box } : {}, partKey, ...rep.boxBorrowed ? { boxBorrowed: true } : {} },
      rows: members,
      qtys,
      total,
      inferred: members.some((r) => r.partInferred)
    };
  });
}
function findPart(parts, rid) {
  const id = String(rid ?? "").trim();
  if (!id) return null;
  return parts.find((p) => p.partKey === id) ?? parts.find((p) => p.rows.some((r) => r.rid === id)) ?? null;
}

// src/app/editor/business/contour/row-binding.ts
var ROW_UNIT = "cm";
function boundRidOf(contour2) {
  const rid = String(contour2?.partRowId ?? "").trim();
  return rid || null;
}
function bindingStateOf(contour2, rows) {
  const rid = boundRidOf(contour2);
  if (!rid) return { state: "unbound", row: null, part: null, borrowed: false, suggestion: null };
  const parts = mergePartRows(Array.isArray(rows) ? rows : []);
  const part = findPart(parts, rid);
  return part ? { state: "ok", row: part.row, part, borrowed: !!part.row.boxBorrowed, suggestion: null } : { state: "stale", row: null, part: null, borrowed: false, suggestion: rebindCandidateOf(parts, contour2 ?? {}) };
}
function rebindCandidateOf(parts, snap) {
  const name = String(snap.partName ?? "").trim();
  const label = String(snap.label ?? "").trim();
  const w = Number(snap.physicalWidth) || 0;
  const h = Number(snap.physicalHeight) || 0;
  if (!name || !(w > 0 && h > 0)) return null;
  const near = (a, b) => Math.abs(a - b) <= 0.5;
  const hits = parts.filter((p) => {
    const c = p.row.c;
    if (String(c[COL.name] ?? "").trim() !== name) return false;
    if (label && label !== name && String(c[COL.subPart] ?? "").trim() !== label) return false;
    const ref = rowSizeRefOf(c);
    return !!ref && (near(ref.wMm, w) && near(ref.hMm, h) || near(ref.wMm, h) && near(ref.hMm, w));
  });
  return hits.length === 1 ? hits[0] : null;
}
function rowSizeRefOf(cells2) {
  const part = rowsToParts({ rows: [Array.isArray(cells2) ? [...cells2] : []] })[0];
  const p = buildApplyPatch({ sizeText: part?.sizeText ?? "", unit: ROW_UNIT, sizeOnly: true });
  const w = Number(p.physicalWidth) || 0;
  const h = Number(p.physicalHeight) || 0;
  return w > 0 && h > 0 ? { wMm: w, hMm: h, from: "row" } : null;
}
function contourPartInputOf(contour2, rows, mmPerPx) {
  const st = bindingStateOf(contour2, rows);
  const stored = Math.max(1, Math.round(Number(contour2.copyCount) || 1));
  if (st.state === "ok" && st.part) {
    return {
      opts: { mmPerPx, ref: rowSizeRefOf(st.part.row.c) },
      qty: st.part.total || stored,
      bound: true,
      ...rowNamesOf(st.part.row.c)
    };
  }
  return { opts: { mmPerPx, ref: cardSizeRefOf(contour2) }, qty: stored, bound: false, ...storedNamesOf(contour2) };
}
function rowNamesOf(cells2) {
  const part = rowsToParts({ rows: [Array.isArray(cells2) ? [...cells2] : []] })[0];
  const p = buildApplyPatch({ name: part?.name, subName: part?.subName, sizeOnly: true });
  return { label: String(p.label ?? ""), partName: String(p.partName ?? "") };
}
function storedNamesOf(contour2) {
  return { label: String(contour2.label ?? "").trim(), partName: String(contour2.partName ?? "").trim() };
}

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
function encodeGbk(text) {
  const s = String(text ?? "");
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
function gbkMissingChars(text) {
  const s = String(text ?? "");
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
      lines.forEach((text, i) => {
        const p = at(local[i]);
        b.texts.push({ layer, x: p.x, y: p.y, height, text });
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

// scripts/assert-contour-name.ts
var pass = 0;
var fails = [];
var ok = (name, cond, detail = "") => {
  if (cond) pass += 1;
  else fails.push(`${name}  ${JSON.stringify(detail)}`);
};
var cells = (sub, name = "9MM\u5939\u677F", size = "30*20", qty = "4") => ["\u677F\u6750", name, sub, size, qty, "", "", "", "", "", "", ""];
var sq = (x, y, s) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s]].map(([px, py]) => ({ x: px, y: py, type: "corner" }));
var contour = (over) => ({ id: "c1", label: "\u5C4F\u67B6\u4E2D\u52A0\u56FA\u4E09\u89D2\u677F", partName: "9MM\u5939\u677F", points: sq(0, 0, 100), holes: [], visible: true, locked: false, copyCount: 4, physicalWidth: 300, physicalHeight: 200, ...over });
{
  ok("1.1 label = \u5B50\u90E8\u4EF6\u540D\u79F0", rowNamesOf(cells("\u5EA7\u67B6\u4E2D\u52A0\u56FA\u4E09\u89D2\u677F")).label === "\u5EA7\u67B6\u4E2D\u52A0\u56FA\u4E09\u89D2\u677F", rowNamesOf(cells("\u5EA7\u67B6\u4E2D\u52A0\u56FA\u4E09\u89D2\u677F")));
  ok("1.2 partName = \u7269\u6599\u540D\u79F0", rowNamesOf(cells("\u5EA7\u67B6\u4E2D\u52A0\u56FA\u4E09\u89D2\u677F")).partName === "9MM\u5939\u677F");
  ok("1.3 \u5B50\u90E8\u4EF6\u7A7A \u2192 \u9000\u56DE\u7269\u6599\u540D\u79F0", rowNamesOf(cells("")).label === "9MM\u5939\u677F", rowNamesOf(cells("")));
  ok("1.4 \u7A7A\u884C\u4E0D\u70B8", rowNamesOf(void 0).label === "");
}
{
  const rows = [{ rid: "r1", c: cells("\u5EA7\u67B6\u4E2D\u52A0\u56FA\u4E09\u89D2\u677F") }];
  const got = contourPartInputOf(contour({ partRowId: "r1" }), rows, null);
  ok("2.1 bound", got.bound === true);
  ok("2.2 \u884C\u6539\u540D\u540E label \u662F\u65B0\u540D", got.label === "\u5EA7\u67B6\u4E2D\u52A0\u56FA\u4E09\u89D2\u677F", got.label);
  ok("2.3 \u7269\u6599\u8DDF\u884C", got.partName === "9MM\u5939\u677F", got.partName);
  const renamed = contourPartInputOf(contour({ partRowId: "r1" }), [{ rid: "r1", c: cells("\u5EA7\u67B6\u4E2D\u52A0\u56FA\u4E09\u89D2\u677F", "12MM\u5939\u677F") }], null);
  ok("2.4 \u884C\u6539\u7269\u6599 \u2192 \u8DDF\u7740\u53D8", renamed.partName === "12MM\u5939\u677F", renamed.partName);
}
{
  const unbound = contourPartInputOf(contour({}), [{ rid: "r1", c: cells("\u5EA7\u67B6\u4E2D\u52A0\u56FA\u4E09\u89D2\u677F") }], null);
  ok("3.1 \u672A\u7ED1\u5B9A\u7528\u5361\u4E0A label", unbound.bound === false && unbound.label === "\u5C4F\u67B6\u4E2D\u52A0\u56FA\u4E09\u89D2\u677F", unbound);
  const stale = contourPartInputOf(contour({ partRowId: "gone" }), [{ rid: "r1", c: cells("\u5EA7\u67B6\u4E2D\u52A0\u56FA\u4E09\u89D2\u677F") }], null);
  ok("3.2 \u884C\u5931\u6548\u7528\u5361\u4E0A label", stale.bound === false && stale.label === "\u5C4F\u67B6\u4E2D\u52A0\u56FA\u4E09\u89D2\u677F", stale);
}
{
  const rows = [{ rid: "r1", c: cells("\u5EA7\u67B6\u4E2D\u52A0\u56FA\u4E09\u89D2\u677F", "12MM\u5939\u677F") }];
  const c = contour({ partRowId: "r1" });
  const plan = planContourDxf([c], { partOf: (x) => contourPartInputOf(x, rows, null) });
  const file = plan.files[0];
  const text = file ? new TextDecoder("latin1").decode(file.bytes) : "";
  ok("4.1 \u5BFC\u51FA\u51FA\u4E86\u6587\u4EF6", plan.files.length === 1, plan.skipped);
  ok("4.2 \u5206\u6876 = \u884C\u7684\u7269\u6599", file?.bucket === "12MM\u5939\u677F", file?.bucket);
  ok("4.3 \u4E0D\u518D\u51FA\u73B0\u65E7\u540D\u7684\u56FE\u5C42\uFF08GBK \u5B57\u8282\u4E0D\u542B\u65E7\u540D\uFF09", !!file && !containsGbk(file.bytes, "\u5C4F\u67B6"), text.length);
  const noNames = planContourDxf([c], { partOf: () => ({ opts: { ref: { wMm: 300, hMm: 200, from: "card" } }, qty: 1 }) });
  ok("4.4 partOf \u4E0D\u7ED9\u540D\u79F0 \u2192 \u7528\u8F6E\u5ED3\u81EA\u5DF1\u7684", noNames.files[0]?.bucket === "9MM\u5939\u677F", { files: noNames.files.map((f) => f.bucket), skipped: noNames.skipped });
}
function containsGbk(bytes, s) {
  void s;
  for (let i = 0; i + 1 < bytes.length; i++) if (bytes[i] === 198 && bytes[i + 1] === 193) return true;
  return false;
}
console.log(`
\u8F6E\u5ED3\u540D\u79F0\u8DDF\u968F\u7ED1\u5B9A\u884C\uFF1A${pass} \u901A\u8FC7 / ${fails.length} \u5931\u8D25`);
for (const f of fails) console.log(`  \u2717 ${f}`);
if (fails.length) process.exit(1);
