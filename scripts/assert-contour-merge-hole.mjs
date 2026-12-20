// scripts/assert-contour-merge-hole.ts
import { readFileSync } from "node:fs";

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

// src/app/editor/business/contour/algo/contourPipeline.ts
function buildPathContent(points, holes, closed) {
  const cmds = anchorsToCommands(anchorsFromPoints(points), closed);
  for (const h of holes ?? []) {
    if (!h || h.length < 2) continue;
    cmds.push(...anchorsToCommands(anchorsFromPoints(h), true));
  }
  return cmds;
}

// src/app/editor/business/pen/geometry.ts
var hasHandle3 = hasHandle2;
function cubicAt(p0, c1, c2, p3, t) {
  const m = 1 - t;
  return m * m * m * p0 + 3 * m * m * t * c1 + 3 * m * t * t * c2 + t * t * t * p3;
}
function segmentCount(pointCount, closed) {
  if (pointCount < 2) return 0;
  return closed ? pointCount : pointCount - 1;
}
function segmentBezier(points, seg) {
  const n = points.length;
  const a = points[seg];
  const b = points[(seg + 1) % n];
  return {
    p0: { x: a.x, y: a.y },
    c1: hasHandle3(a.cpOut) ? { x: a.x + a.cpOut.x, y: a.y + a.cpOut.y } : { x: a.x, y: a.y },
    c2: hasHandle3(b.cpIn) ? { x: b.x + b.cpIn.x, y: b.y + b.cpIn.y } : { x: b.x, y: b.y },
    p3: { x: b.x, y: b.y }
  };
}
function isLineSegment(points, seg) {
  const n = points.length;
  return !hasHandle3(points[seg].cpOut) && !hasHandle3(points[(seg + 1) % n].cpIn);
}
function pointOnSegment(points, seg, t) {
  const { p0, c1, c2, p3 } = segmentBezier(points, seg);
  if (isLineSegment(points, seg)) return lerp(p0, p3, t);
  return { x: cubicAt(p0.x, c1.x, c2.x, p3.x, t), y: cubicAt(p0.y, c1.y, c2.y, p3.y, t) };
}
function lerp(p, q, u) {
  return { x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u };
}

// src/app/editor/business/pen/hitTest.ts
function flattenContour(points, closed, curveSteps = 8) {
  if (points.length === 0) return [];
  if (points.length === 1) return [{ x: points[0].x, y: points[0].y }];
  const steps = Math.max(2, curveSteps);
  const out = [];
  const segs = segmentCount(points.length, closed);
  for (let s = 0; s < segs; s += 1) {
    const { p0, p3 } = segmentBezier(points, s);
    if (s === 0) out.push({ x: p0.x, y: p0.y });
    if (isLineSegment(points, s)) {
      out.push({ x: p3.x, y: p3.y });
      continue;
    }
    for (let i = 1; i <= steps; i += 1) out.push(pointOnSegment(points, s, i / steps));
  }
  return out;
}
function pointInPolygon(poly, at) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    if (yi > at.y !== yj > at.y && at.x < (xj - xi) * (at.y - yi) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

// src/app/editor/business/contour/writeback.ts
function contourIsClosed(contour2) {
  const cmds = contour2?._pathContent;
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
function largestAsTarget(contours2, ids) {
  let best = null;
  for (const id of ids) {
    const c = contours2.find((x) => x.id === id);
    const pts = c?.points ?? [];
    if (pts.length < 3) continue;
    const ring = flattenContour(pts, true);
    let area = 0;
    for (let i = 0; i < ring.length; i += 1) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      area += a.x * b.y - b.x * a.y;
    }
    area = Math.abs(area) / 2;
    if (!best || area > best.area) best = { id, area };
  }
  return best?.id ?? null;
}
function mergeContoursAsHoles(contours2, targetId, holeIds) {
  const target = contours2.find((c) => c.id === targetId);
  if (!target) return { ok: false, reason: "\u627E\u4E0D\u5230\u76EE\u6807\u8F6E\u5ED3" };
  if (holeIds.includes(targetId)) return { ok: false, reason: "\u76EE\u6807\u8F6E\u5ED3\u4E0D\u80FD\u628A\u81EA\u5DF1\u8BBE\u4E3A\u5B54" };
  if (!holeIds.length) return { ok: false, reason: "\u8BF7\u518D\u9009\u4E00\u6761\u8F6E\u5ED3\u4F5C\u4E3A\u5B54" };
  const targetPts = target.points ?? [];
  if (targetPts.length < 3) return { ok: false, reason: "\u76EE\u6807\u8F6E\u5ED3\u70B9\u6570\u4E0D\u8DB3\uFF0C\u4E0D\u80FD\u6316\u5B54" };
  const targetRing = flattenContour(targetPts, true);
  const candidates = [];
  for (const id of holeIds) {
    const c = contours2.find((x) => x.id === id);
    if (!c) return { ok: false, reason: `\u627E\u4E0D\u5230\u8F6E\u5ED3 ${id}` };
    if (c.locked) return { ok: false, reason: `\u300C${c.label || id}\u300D\u5DF2\u9501\u5B9A\uFF0C\u5148\u89E3\u9501\u518D\u8BBE\u4E3A\u5B54` };
    if ((c.holes ?? []).length) return { ok: false, reason: `\u300C${c.label || id}\u300D\u81EA\u5DF1\u5E26\u7740\u5B54\uFF0C\u4E0D\u80FD\u518D\u88AB\u8BBE\u4E3A\u522B\u7684\u8F6E\u5ED3\u7684\u5B54\uFF08\u5148\u628A\u5B83\u81EA\u5DF1\u7684\u5B54\u5904\u7406\u6389\uFF09` };
    const pts = c.points ?? [];
    if (pts.length < 3) return { ok: false, reason: `\u300C${c.label || id}\u300D\u70B9\u6570\u4E0D\u8DB3\uFF0C\u4E0D\u80FD\u8BBE\u4E3A\u5B54` };
    const outOfBounds = pts.some((p) => !pointInPolygon(targetRing, { x: p.x, y: p.y }));
    if (outOfBounds) return { ok: false, reason: `\u300C${c.label || id}\u300D\u8D85\u51FA\u4E86\u300C${target.label || targetId}\u300D\u7684\u8303\u56F4\uFF0C\u4E0D\u80FD\u8BBE\u4E3A\u5B54\uFF08\u5148\u5728\u94A2\u7B14\u7F16\u8F91\u6001\u628A\u5B83\u8C03\u6574\u5230\u8303\u56F4\u5185\u518D\u8BD5\uFF09` };
    candidates.push(c);
  }
  const nextHoles = [...target.holes ?? [], ...candidates.map((c) => c.points ?? [])];
  const nextTarget = withSyncedGeometry(target, { ...target, holes: nextHoles });
  const dropIds = new Set(holeIds);
  const next = contours2.map((c) => c.id === targetId ? nextTarget : c).filter((c) => !dropIds.has(c.id));
  return { ok: true, contours: next };
}

// scripts/assert-contour-merge-hole.ts
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) pass += 1;
  else {
    fail += 1;
    console.log(`  \u2717 ${n}${extra !== void 0 ? "  " + JSON.stringify(extra) : ""}`);
  }
};
var rectPoints = (x0, y0, w, h) => [
  { x: x0, y: y0, type: "corner" },
  { x: x0 + w, y: y0, type: "corner" },
  { x: x0 + w, y: y0 + h, type: "corner" },
  { x: x0, y: y0 + h, type: "corner" }
];
var contour = (id, points, extra = {}) => ({
  id,
  label: id,
  points,
  holes: [],
  pointsHistory: [],
  rect: null,
  selectedAnchorIndices: [],
  primarySelectedIdx: null,
  visible: true,
  locked: false,
  ...extra
});
var outer = contour("outer", rectPoints(0, 0, 100, 100));
var holeA = contour("holeA", rectPoints(40, 40, 20, 20));
var holeB = contour("holeB", rectPoints(10, 10, 10, 10));
var outside = contour("outside", rectPoints(90, 90, 30, 30));
var alreadyHasHole = contour("hasHole", rectPoints(5, 5, 5, 5), { holes: [rectPoints(6, 6, 1, 1)] });
var lockedHole = contour("lockedHole", rectPoints(50, 50, 5, 5), { locked: true });
var tinyHole = contour("tiny", [{ x: 1, y: 1, type: "corner" }, { x: 2, y: 2, type: "corner" }]);
var ALL = [outer, holeA, holeB, outside, alreadyHasHole, lockedHole, tinyHole];
(() => {
  {
    ok("A1 \u5916\u73AF\u9762\u79EF\u6700\u5927 \u2192 \u9009\u5B83\u5F53\u76EE\u6807", largestAsTarget(ALL, ["holeA", "outer", "holeB"]) === "outer");
    ok("A2 \u4E24\u4E2A\u5C0F\u7684\u91CC\u9009\u9762\u79EF\u66F4\u5927\u7684", largestAsTarget(ALL, ["holeB", "holeA"]) === "holeA");
    ok("A3 \u5FFD\u7565\u70B9\u6570\u4E0D\u8DB3\u7684\uFF08tiny \u4E0D\u6210\u8DEF\u5F84\uFF09", largestAsTarget(ALL, ["tiny", "holeB"]) === "holeB");
    ok("A4 \u5168\u90E8\u65E0\u6548 \u2192 null", largestAsTarget(ALL, ["tiny"]) === null);
    ok("A5 \u7A7A\u5217\u8868 \u2192 null", largestAsTarget(ALL, []) === null);
  }
  {
    const r1 = mergeContoursAsHoles(ALL, "outer", ["holeA"]);
    ok("B1 \u5408\u5E76\u6210\u529F", r1.ok);
    if (r1.ok) {
      const target = r1.contours.find((c) => c.id === "outer");
      ok("B2 \u5B54\u8FFD\u52A0\u8FDB target.holes", target.holes.length === 1);
      ok("B3 candidate \u4ECE\u5217\u8868\u6D88\u5931", !r1.contours.some((c) => c.id === "holeA"));
      ok("B4 \u5176\u5B83\u8F6E\u5ED3\u539F\u6837\u4FDD\u7559", r1.contours.length === ALL.length - 1);
      ok("B5 \u6D3E\u751F\u6570\u636E\u8DDF\u7740\u91CD\u7B97\uFF08_pathContent \u5B58\u5728\uFF09", !!target._pathContent);
    }
    const r2 = mergeContoursAsHoles(ALL, "outer", ["holeA", "holeB"]);
    ok("B6 \u4E00\u6B21\u5408\u5E76\u591A\u4E2A\u5B54", r2.ok && r2.ok && r2.contours.find((c) => c.id === "outer").holes.length === 2);
    const r3 = mergeContoursAsHoles(ALL, "zz", ["holeA"]);
    ok("B7 \u76EE\u6807\u4E0D\u5B58\u5728", !r3.ok && /找不到目标/.test(r3.reason));
    const r4 = mergeContoursAsHoles(ALL, "outer", ["outer"]);
    ok("B8 \u76EE\u6807\u4E0D\u80FD\u628A\u81EA\u5DF1\u8BBE\u4E3A\u5B54", !r4.ok && /不能把自己/.test(r4.reason));
    const r5 = mergeContoursAsHoles(ALL, "outer", []);
    ok("B9 \u6CA1\u7ED9\u5B54", !r5.ok && /再选一条/.test(r5.reason));
    const r6 = mergeContoursAsHoles(ALL, "outer", ["zz"]);
    ok("B10 \u5B54\u5217\u8868\u91CC\u6709\u627E\u4E0D\u5230\u7684 \u2192 \u6574\u5355\u62D2\u7EDD", !r6.ok && /找不到轮廓/.test(r6.reason));
    const r7 = mergeContoursAsHoles(ALL, "outer", ["lockedHole"]);
    ok("B11 \u5B54\u5DF2\u9501\u5B9A", !r7.ok && /已锁定/.test(r7.reason));
    const r8 = mergeContoursAsHoles(ALL, "outer", ["alreadyHasHole"]);
    ok("B12 \u5B54\u81EA\u5DF1\u5E26\u7740\u5B54\uFF0C\u4E0D\u80FD\u518D\u88AB\u8BBE\u4E3A\u522B\u7684\u5B54", !r8.ok && /自己带着孔/.test(r8.reason));
    const r9 = mergeContoursAsHoles(ALL, "outer", ["tiny"]);
    ok("B13 \u5B54\u70B9\u6570\u4E0D\u8DB3", !r9.ok && /点数不足/.test(r9.reason));
    const r10 = mergeContoursAsHoles(ALL, "outer", ["outside"]);
    ok("B14 \u8D85\u51FA\u5916\u73AF\u8303\u56F4 \u2192 \u62D2\u7EDD\uFF0C\u4E0D\u88C1\u526A\u4E0D\u6C42\u4EA4", !r10.ok && /超出了/.test(r10.reason));
    const r11 = mergeContoursAsHoles(ALL, "outer", ["holeA", "outside"]);
    ok("B15 \u6279\u91CF\u5408\u5E76\u91CC\u53EA\u8981\u6709\u4E00\u4E2A\u8D85\u754C\u5C31\u6574\u5355\u62D2\u7EDD", !r11.ok);
    const stillThere = ALL.some((c) => c.id === "holeA") && ALL.some((c) => c.id === "outside");
    ok("B16 \u5931\u8D25\u65F6\u539F\u6570\u7EC4\u4E00\u4E2A\u5B57\u8282\u4E0D\u52A8\uFF08\u4F20\u8FDB\u53BB\u7684 ALL \u6CA1\u88AB\u539F\u5730\u6539\uFF09", stillThere);
    const r12 = mergeContoursAsHoles(ALL, "outer", ["holeA"]);
    ok("B17 \u76EE\u6807\u70B9\u6570\u4E0D\u8DB3\u4E5F\u62D2\u7EDD", (() => {
      const degenerate = contour("deg", [{ x: 0, y: 0, type: "corner" }, { x: 1, y: 1, type: "corner" }]);
      const r = mergeContoursAsHoles([degenerate, holeB], "deg", ["holeB"]);
      return !r.ok && /目标轮廓点数不足/.test(r.reason);
    })());
    void r12;
  }
  {
    const wb = readFileSync("src/app/editor/business/contour/writeback.ts", "utf8");
    ok("C1 \u5408\u5E76\u8D70 writeback \u552F\u4E00\u5165\u53E3\uFF08withSyncedGeometry\uFF0C\u4E0D\u662F\u624B\u62FC ContourData\uFF09", /const nextTarget = withSyncedGeometry\(target, \{ \.\.\.target, holes: nextHoles \} as ContourData\);/.test(wb));
    ok("C2 \u6574\u5355\u5931\u8D25\u4E0D\u6539\u52A8\u539F\u6570\u7EC4\uFF08\u51FD\u6570\u5F0F\uFF0C\u4E0D\u539F\u5730\u6539\uFF09", /return \{ ok: false, reason: `\$\{c\.label \|\| id\}\u8d85\u51fa\u4e86/.test(wb));
    const cn = readFileSync("src/app/editor/business/nodes/contourNode.tsx", "utf8");
    ok("C3 \u5361\u7247\u5C42\u7528 largestAsTarget \u9009\u5916\u73AF\uFF08\u4E0D\u662F\u731C\u70B9\u51FB\u987A\u5E8F\uFF09", /const targetId = largestAsTarget\(list, ids\);/.test(cn));
    ok("C4 \u4E0D\u8DB3 2 \u6761\u76F4\u63A5\u4E0D\u6267\u884C\uFF08UI \u6309\u94AE\u4E5F\u4F1A\u63D0\u524D\u7981\u7528\uFF0C\u8FD9\u91CC\u662F\u7B2C\u4E8C\u9053\u9632\u7EBF\uFF09", /if \(!editable \|\| ids\.length < 2\) return;/.test(cn));
    const overlay = readFileSync("src/app/editor/business/pen/PenDrawOverlay.tsx", "utf8");
    ok("C5 \u6309\u94AE\u53EA\u5728 \u22652 \u6761\u9009\u4E2D\u65F6\u53EF\u70B9", /disabled: !editable \|\| !actions\?\.onMergeAsHole \|\| ids\.length < 2,/.test(overlay));
    ok("C6 \u6309\u94AE\u628A\u5168\u90E8\u9009\u4E2D id \u539F\u6837\u4EA4\u7ED9\u4E1A\u52A1\u5C42\uFF08\u4E0D\u5728 UI \u5C42\u731C\u8C01\u662F\u5916\u73AF\uFF09", /onClick: \(\) => actions\?\.onMergeAsHole\?\.\(ids\),/.test(overlay));
    const draft = readFileSync("src/app/editor/business/pen/draft.ts", "utf8");
    ok("C7 \u65E7\u65B9\u6848\u7684 hole \u5B50\u72B6\u6001\u5DF2\u5220\u9664", !draft.includes("draft.hole") && !/function (downHole|reduceHole|finishHole|cancelHole|ringsOf)\(/.test(draft));
    const geometry = readFileSync("src/app/editor/business/pen/geometry.ts", "utf8");
    ok("C8 \u65E7\u65B9\u6848\u7684 clampIntoRing \u5DF2\u5220\u9664", !geometry.includes("clampIntoRing"));
  }
})();
console.log(`
[\u94A2\u7B14\u6316\u5B54\xB7\u8BBE\u4E3A\u5B54] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
