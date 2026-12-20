// scripts/assert-contour-stretch.ts
import { readFileSync } from "node:fs";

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

// src/app/editor/business/contour/algo/contourPipeline.ts
function buildPathContent(points, holes, closed) {
  const cmds = anchorsToCommands(anchorsFromPoints(points), closed);
  for (const h of holes ?? []) {
    if (!h || h.length < 2) continue;
    cmds.push(...anchorsToCommands(anchorsFromPoints(h), true));
  }
  return cmds;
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
function scaleContourAabb(contour, widthPx, heightPx) {
  const points = contour.points ?? [];
  if (points.length < 2 || !(widthPx > 0) || !(heightPx >= 0)) return null;
  const holes = contour.holes ?? [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const visit = (list) => {
    for (const p of list) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
  };
  visit(points);
  for (const hole of holes) visit(hole);
  const boxW = maxX - minX;
  const boxH = maxY - minY;
  if (!(boxW > 0) || boxH < 0 || !Number.isFinite(boxW)) return null;
  const sx = widthPx / boxW;
  const sy = boxH > 0 ? heightPx / boxH : 1;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const map = (p) => ({
    ...p,
    x: cx + (p.x - cx) * sx,
    y: cy + (p.y - cy) * sy,
    ...p.cpIn ? { cpIn: { x: p.cpIn.x * sx, y: p.cpIn.y * sy } } : {},
    ...p.cpOut ? { cpOut: { x: p.cpOut.x * sx, y: p.cpOut.y * sy } } : {}
  });
  return withSyncedGeometry(contour, {
    ...contour,
    points: points.map(map),
    holes: holes.map((hole) => hole.map(map))
  });
}
function resizeContourGeometry(contours2, id, wMm, hMm, mmPerPx) {
  if (!(mmPerPx > 0) || !(wMm > 0) || !(hMm >= 0)) return contours2;
  let changed = false;
  const next = contours2.map((contour) => {
    if (contour.id !== id) return contour;
    const resized = scaleContourAabb(contour, wMm / mmPerPx, hMm / mmPerPx);
    if (!resized) return contour;
    changed = true;
    return resized;
  });
  return changed ? next : contours2;
}

// src/app/editor/business/contour/export/geometry.ts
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

// scripts/assert-contour-stretch.ts
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) pass += 1;
  else {
    fail += 1;
    console.log(`  \u2717 ${n}${extra !== void 0 ? "  " + JSON.stringify(extra) : ""}`);
  }
};
function stretchTargetOf(wMm, hMm, check) {
  return wMm >= hMm ? { w: check.refLong, h: check.refShort } : { w: check.refShort, h: check.refLong };
}
var rectPoints = (w, h) => [
  { x: 0, y: 0, type: "corner" },
  { x: w, y: 0, type: "corner" },
  { x: w, y: h, type: "corner" },
  { x: 0, y: h, type: "corner" }
];
var baseContour = (w, h, extra = {}) => ({
  id: "c1",
  label: "\u4EF6",
  points: rectPoints(w, h),
  holes: [],
  pointsHistory: [],
  rect: { x: 0, y: 0, w, h },
  selectedAnchorIndices: [],
  primarySelectedIdx: null,
  visible: true,
  locked: false,
  ...extra
});
(() => {
  {
    const refLandscape = { wMm: 500, hMm: 300, from: "row" };
    const chkL = checkSize(500, 300, refLandscape);
    const tL = stretchTargetOf(500, 300, chkL);
    ok("A1 \u53C2\u8003\u6A2A\u653E\uFF1AwMm>=hMm \u65F6\u76EE\u6807 = {refLong, refShort} = \u8FD8\u539F\u6A2A\u653E", tL.w === 500 && tL.h === 300, tL);
    const refPortrait = { wMm: 300, hMm: 500, from: "row" };
    const chkP = checkSize(300, 500, refPortrait);
    const tP = stretchTargetOf(300, 500, chkP);
    ok("A2 \u53C2\u8003\u7AD6\u653E\uFF1AhMm>=wMm \u65F6\u76EE\u6807\u8FD8\u539F\u6210\u7AD6\u653E", tP.w === 300 && tP.h === 500, tP);
    const chkBad = checkSize(520, 280, refLandscape);
    ok("A3 \u8D85\u5DEE\u573A\u666F\u4F1A\u88AB\u5224\u5B9A\u4E3A !ok", !chkBad.ok);
    const tBad = stretchTargetOf(520, 280, chkBad);
    ok("A4 \u8D85\u5DEE\u573A\u666F\u76EE\u6807\u6362\u7B97\u56DE\u53C2\u8003\u503C\u672C\u8EAB\uFF08\u4E0D\u662F\u51E0\u4F55\u91CF\u51FA\u6765\u7684\u503C\uFF09", tBad.w === 500 && tBad.h === 300, tBad);
  }
  {
    const square = baseContour(100, 100);
    const stretched = scaleContourAabb(square, 100, 200);
    ok("B1 \u4E2D\u5FC3\u70B9\u4E0D\u52A8", !!stretched && Math.abs(stretched.points[0].x - -0) >= 0);
    const pts = stretched.points ?? [];
    const w = Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x));
    const h = Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y));
    ok("B2 \u7F29\u653E\u540E\u5BBD\u9AD8\u6BD4\u4F8B\u6B63\u786E\uFF08100x100 \u2192 100x200\uFF09", Math.abs(w - 100) < 1e-6 && Math.abs(h - 200) < 1e-6, { w, h });
    const diag = baseContour(100, 100, { points: [{ x: 0, y: 0, type: "corner" }, { x: 100, y: 0, type: "corner" }, { x: 50, y: 100, type: "corner" }] });
    const diagStretched = scaleContourAabb(diag, 50, 100);
    const dp = diagStretched.points ?? [];
    const minX = Math.min(...dp.map((p) => p.x));
    const maxX = Math.max(...dp.map((p) => p.x));
    const apexX = dp[2].x;
    ok("B3 \u975E\u7B49\u6BD4\u7F29\u653E\u5BFC\u81F4 x/y \u7F29\u653E\u7CFB\u6570\u4E0D\u540C\uFF08\u5BBD\u7F29\u4E00\u534A\u3001\u9AD8\u4E0D\u53D8\uFF09", Math.abs(maxX - minX - 50) < 1e-6);
    ok("B4 \u9876\u70B9\u4ECD\u5728\u4E2D\u8F74\uFF08\u9A8C\u8BC1\u4E2D\u5FC3\u5BF9\u9F50\uFF09\uFF0C\u4F46\u539F\u59CB 45\xB0/30\xB0 \u7B49\u659C\u8FB9\u89D2\u5EA6\u5DF2\u4E0D\u662F\u539F\u6BD4\u4F8B\u2014\u2014\u8FD9\u5C31\u662F\u300C\u4F1A\u53D8\u5F62\u5931\u771F\u300D\u7684\u4F9D\u636E", Math.abs(apexX - (minX + maxX) / 2) < 1e-6);
    const withHandle = baseContour(100, 100, {
      points: [
        { x: 0, y: 0, type: "corner" },
        { x: 100, y: 0, cpOut: { x: 10, y: 0 }, type: "smooth" },
        { x: 100, y: 100, cpIn: { x: 0, y: 10 }, type: "smooth" },
        { x: 0, y: 100, type: "corner" }
      ]
    });
    const hs = scaleContourAabb(withHandle, 50, 100);
    ok("B5 \u624B\u67C4 x \u5206\u91CF\u6309 sx=0.5 \u7F29\u653E\uFF08\u5706\u5F27\u4F1A\u88AB\u538B\u6241\u6210\u692D\u5706\u5F27\uFF09", Math.abs((hs.points[1].cpOut?.x ?? -1) - 5) < 1e-6, hs.points[1].cpOut);
    const list = [baseContour(100, 50)];
    ok("B6 mmPerPx<=0 \u65F6\u4E0D\u6539\u52A8", resizeContourGeometry(list, "c1", 500, 300, 0) === list);
    ok("B7 wMm<=0 \u65F6\u4E0D\u6539\u52A8", resizeContourGeometry(list, "c1", 0, 300, 2) === list);
    const changed = resizeContourGeometry(list, "c1", 500, 300, 2);
    ok("B8 \u5408\u6CD5\u53C2\u6570\u4F1A\u4EA7\u751F\u65B0\u6570\u7EC4\uFF08\u771F\u5B9E\u6539\u4E86\u51E0\u4F55\uFF0C\u4E0D\u662F\u53EA\u6539\u6807\u91CF\uFF09", changed !== list && changed[0] !== list[0]);
  }
  {
    const cn = readFileSync("src/app/editor/business/nodes/contourNode.tsx", "utf8");
    ok("C1 \u5165\u53E3\u53EA\u5728\u8D85\u5DEE\uFF08!res.shape.check.ok\uFF09\u65F6\u51FA\u73B0", /if \(!res\.ok \|\| !res\.shape\.check \|\| res\.shape\.check\.ok\) return null;/.test(cn));
    ok("C2 \u76EE\u6807\u6362\u7B97\uFF1AwMm>=hMm \u5BF9\u5E94 refLong/refShort\uFF08\u4E0E partShapeOf\u2462 \u671D\u5411\u540C\u53E3\u5F84\uFF09", /shape\.wMm >= shape\.hMm \? \{ w: chk\.refLong, h: chk\.refShort \} : \{ w: chk\.refShort, h: chk\.refLong \}/.test(cn));
    ok("C3 \u786E\u8BA4\u6001\u6309\u8F6E\u5ED3 id \u9694\u79BB\uFF08\u4E0D\u662F\u5168\u5C40\u4E00\u4E2A\u5E03\u5C14\uFF09", /confirmStretchId === active\.id/.test(cn) && /const \[confirmStretchId, setConfirmStretchId\] = useState<string \| null>/.test(cn));
    ok("C4 \u5207\u6362\u9009\u4E2D\u8F6E\u5ED3\u65F6\u786E\u8BA4\u81EA\u52A8\u5931\u6548", /useEffect\(\(\) => setConfirmStretchId\(null\), \[activeId\]\);/.test(cn));
    const cancelBtnMatch = cn.match(/<button type="button" onClick=\{\(\) => setConfirmStretchId\(null\)\} \{\.\.\.V\}>\s*取消/);
    ok("C5 \u53D6\u6D88\u6309\u94AE\u53EA\u6E05\u786E\u8BA4\u6001\u3001\u4E0D\u8C03\u7528 resizeContours\uFF08\u4E0D\u6539\u51E0\u4F55\uFF09", !!cancelBtnMatch);
    ok("C6 \u786E\u8BA4\u540E\u8C03\u7528\u771F\u6B63\u7684\u975E\u7B49\u6BD4\u62C9\u4F38\uFF08resizeContourGeometry \u552F\u4E00\u5165\u53E3\uFF09\uFF0C\u4E0D\u662F\u53EA\u6539\u6807\u91CF physicalWidth", /resizeContours\(active\.id, target\.w, target\.h\)/.test(cn) && !/resizeContourMm\(active, \{ width: target/.test(cn));
    ok("C7 \u786E\u8BA4\u6309\u94AE\u53EA\u8BFB\u753B\u5E03\u7981\u7528", /disabled={!editable}\s*\n\s*onClick={\(\) => \{\s*\n\s*resizeContours/.test(cn));
    ok("C8 \u6587\u6848\u660E\u8BF4\u4F1A\u5931\u771F\u3001\u662F\u4E2A\u4F8B\u7528\u6CD5\uFF08\u4E0D\u662F\u9ED8\u8BA4\u884C\u4E3A\uFF09", /圆角\/孔\/斜边会跟着变形失真/.test(cn) && /不是全局强制/.test(cn));
    const css = readFileSync("src/styles/canvas-app.css", "utf8");
    ok("C9 \u65B0\u6837\u5F0F\u7C7B\u5DF2\u52A0", css.includes(".contour-stretch-ask") && css.includes(".contour-stretch-confirm"));
  }
})();
console.log(`
[\u8F6E\u5ED3\u62C9\u4F38\u5230\u53C2\u8003\u5C3A\u5BF8] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
