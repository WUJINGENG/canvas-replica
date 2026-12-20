// scripts/assert-pen-delete-ring.ts
import { readFileSync } from "node:fs";

// src/app/editor/business/contour/algo/pathModel.ts
var COINCIDENCE_EPS = 1e-8;
var HANDLE_EPS = 1e-6;
function hasHandle(v) {
  return !!v && Math.hypot(v.x, v.y) > HANDLE_EPS;
}

// src/app/editor/business/pen/geometry.ts
var EPS = COINCIDENCE_EPS;
var SMOOTH_SUM_EPS = 0.5;
function isSmoothAnchor(a) {
  if (!hasHandle(a.cpOut) || !hasHandle(a.cpIn)) return false;
  if (a.smooth !== void 0) return a.smooth;
  return Math.abs(a.cpIn.x + a.cpOut.x) < SMOOTH_SUM_EPS && Math.abs(a.cpIn.y + a.cpOut.y) < SMOOTH_SUM_EPS;
}
function withSmooth(a, smooth) {
  return a.smooth === void 0 ? a : { ...a, smooth };
}
var hasHandle2 = hasHandle;
function cubicAt(p0, c1, c2, p3, t) {
  const m = 1 - t;
  return m * m * m * p0 + 3 * m * m * t * c1 + 3 * m * t * t * c2 + t * t * t * p3;
}
function minAnchors(closed) {
  return closed ? 3 : 2;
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
    c1: hasHandle2(a.cpOut) ? { x: a.x + a.cpOut.x, y: a.y + a.cpOut.y } : { x: a.x, y: a.y },
    c2: hasHandle2(b.cpIn) ? { x: b.x + b.cpIn.x, y: b.y + b.cpIn.y } : { x: b.x, y: b.y },
    p3: { x: b.x, y: b.y }
  };
}
function isLineSegment(points, seg) {
  const n = points.length;
  return !hasHandle2(points[seg].cpOut) && !hasHandle2(points[(seg + 1) % n].cpIn);
}
function pointOnSegment(points, seg, t) {
  const { p0, c1, c2, p3 } = segmentBezier(points, seg);
  if (isLineSegment(points, seg)) return lerp(p0, p3, t);
  return { x: cubicAt(p0.x, c1.x, c2.x, p3.x, t), y: cubicAt(p0.y, c1.y, c2.y, p3.y, t) };
}
function nearestOnSegment(points, seg, at) {
  if (isLineSegment(points, seg)) {
    const { p0, p3 } = segmentBezier(points, seg);
    const dx = p3.x - p0.x;
    const dy = p3.y - p0.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 < EPS ? 0 : Math.max(0, Math.min(1, ((at.x - p0.x) * dx + (at.y - p0.y) * dy) / len2));
    const point = { x: p0.x + dx * t, y: p0.y + dy * t };
    return { t, dist: Math.hypot(point.x - at.x, point.y - at.y), point };
  }
  const COARSE = 32;
  let bestT = 0;
  let bestD = Infinity;
  const probe = (t) => {
    const p = pointOnSegment(points, seg, t);
    const d = Math.hypot(p.x - at.x, p.y - at.y);
    if (d < bestD) {
      bestD = d;
      bestT = t;
    }
  };
  for (let s = 0; s <= COARSE; s += 1) probe(s / COARSE);
  let span = 1 / COARSE;
  for (let round = 0; round < 3; round += 1) {
    const center = bestT;
    for (let s = -8; s <= 8; s += 1) probe(Math.min(1, Math.max(0, center + s / 8 * span)));
    span /= 8;
  }
  return { t: bestT, dist: bestD, point: pointOnSegment(points, seg, bestT) };
}
function lerp(p, q, u) {
  return { x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u };
}
function insertAnchorOnSegment(points, seg, t) {
  const n = points.length;
  if (n < 2 || seg < 0 || seg >= n) return points;
  const tt = Math.max(0, Math.min(1, t));
  const ia = seg;
  const ib = (seg + 1) % n;
  const a = points[ia];
  const b = points[ib];
  const { p0, c1, c2, p3 } = segmentBezier(points, seg);
  if (isLineSegment(points, seg)) {
    const m = lerp(p0, p3, tt);
    const next2 = points.map((p) => ({ ...p }));
    next2.splice(ia + 1, 0, { x: m.x, y: m.y, ...a.smooth !== void 0 ? { smooth: false } : {} });
    return next2;
  }
  const q0 = lerp(p0, c1, tt);
  const q1 = lerp(c1, c2, tt);
  const q2 = lerp(c2, p3, tt);
  const r0 = lerp(q0, q1, tt);
  const r1 = lerp(q1, q2, tt);
  const s = lerp(r0, r1, tt);
  const mid = { x: s.x, y: s.y, cpIn: { x: r0.x - s.x, y: r0.y - s.y }, cpOut: { x: r1.x - s.x, y: r1.y - s.y }, smooth: true };
  const next = points.map((p) => ({ ...p }));
  if (hasHandle2(a.cpOut)) next[ia] = { ...next[ia], cpOut: { x: q0.x - a.x, y: q0.y - a.y } };
  if (hasHandle2(b.cpIn)) next[ib] = { ...next[ib], cpIn: { x: q2.x - b.x, y: q2.y - b.y } };
  next.splice(ia + 1, 0, mid);
  return next;
}
function removeAnchors(points, closed, indices) {
  const drop = new Set(indices);
  const next = points.filter((_, i) => !drop.has(i)).map((p) => ({ ...p }));
  if (next.length === points.length) return points;
  return next.length >= minAnchors(closed) ? next : null;
}
function translateAnchors(points, indices, dx, dy) {
  const move = new Set(indices);
  return points.map((p, i) => move.has(i) ? { ...p, x: p.x + dx, y: p.y + dy } : { ...p });
}
function toggleAnchorSmooth(points, closed, index) {
  const n = points.length;
  const p = points[index];
  if (!p) return points;
  const next = points.map((q) => ({ ...q }));
  if (isSmoothAnchor(p)) {
    next[index] = withSmooth({ x: p.x, y: p.y, ...p.smooth !== void 0 ? { smooth: p.smooth } : {} }, false);
    return next;
  }
  const prev = index > 0 ? points[index - 1] : closed && n > 2 ? points[n - 1] : null;
  const after = index < n - 1 ? points[index + 1] : closed && n > 2 ? points[0] : null;
  const from = prev ?? p;
  const to = after ?? p;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dirLen = Math.hypot(dx, dy);
  const dists = [prev, after].filter((q) => !!q).map((q) => Math.hypot(q.x - p.x, q.y - p.y));
  const len = dists.length ? Math.min(...dists) / 3 : 0;
  if (dirLen < EPS || len < EPS) return points;
  const ux = dx / dirLen;
  const uy = dy / dirLen;
  next[index] = withSmooth(
    { x: p.x, y: p.y, cpIn: { x: -ux * len, y: -uy * len }, cpOut: { x: ux * len, y: uy * len }, ...p.smooth !== void 0 ? { smooth: p.smooth } : {} },
    true
  );
  return next;
}

// src/app/editor/business/pen/hitTest.ts
var HIT_PX = 7;
function screenToUnits(px, zoom) {
  return px / Math.max(zoom, 0.01);
}
function hitRadius(zoom) {
  return screenToUnits(HIT_PX, zoom);
}
function hitTest(points, closed, at, r, opts = {}) {
  const base = opts.baseIndex ?? 0;
  let best = null;
  const consider = (hit) => {
    if (hit.dist > r) return;
    if (!best || hit.dist < best.dist || hit.dist === best.dist && hit.kind === "handle" && best.kind !== "handle") {
      best = hit;
    }
  };
  points.forEach((p, i) => {
    const gi = base + i;
    if (!opts.handleVisible || opts.handleVisible(gi)) {
      for (const side of ["cpOut", "cpIn"]) {
        const v = p[side];
        if (v && hasHandle2(v)) {
          consider({ kind: "handle", index: gi, side, dist: Math.hypot(at.x - (p.x + v.x), at.y - (p.y + v.y)) });
        }
      }
    }
    consider({ kind: "anchor", index: gi, dist: Math.hypot(at.x - p.x, at.y - p.y) });
  });
  if (best || !opts.segments) return best;
  const segs = segmentCount(points.length, closed);
  for (let s = 0; s < segs; s += 1) {
    const { p0, c1, c2, p3 } = segmentBezier(points, s);
    if (at.x < Math.min(p0.x, c1.x, c2.x, p3.x) - r || at.x > Math.max(p0.x, c1.x, c2.x, p3.x) + r || at.y < Math.min(p0.y, c1.y, c2.y, p3.y) - r || at.y > Math.max(p0.y, c1.y, c2.y, p3.y) + r) {
      continue;
    }
    const near = nearestOnSegment(points, s, at);
    consider({ kind: "segment", index: base + s, t: near.t, dist: near.dist });
  }
  return best;
}
function anchorsInRect(points, a, b) {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);
  const out = [];
  points.forEach((p, i) => {
    if (p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY) out.push(i);
  });
  return out;
}

// src/app/editor/business/pen/land.ts
function shouldCloseOnFinish(autoClose, pointCount) {
  return autoClose === true && pointCount >= 2;
}

// src/app/editor/business/pen/draft.ts
var DOUBLE_CLICK_MS = 400;
var DOUBLE_CLICK_PX = 6;
var DRAG_THRESHOLD_PX = 3;
var SNAP_STEP = Math.PI / 4;
var UNDO_LIMIT = 100;
function subpathsOf(counts, closed) {
  const out = [];
  let at = 0;
  for (let i = 0; i < counts.length; i++) {
    const n = counts[i] ?? 0;
    if (n <= 0) continue;
    out.push({ start: at, end: at + n, closed: !!closed[i] });
    at += n;
  }
  return out;
}
var NO_SUBPATHS = [];
function subpathIndexOf(subpaths, index) {
  for (let i = 0; i < subpaths.length; i++) {
    const s = subpaths[i];
    if (index >= s.start && index < s.end) return i;
  }
  return -1;
}
function remapSubpaths(subpaths, removed) {
  if (!subpaths.length) return [];
  const out = [];
  let at = 0;
  for (const s of subpaths) {
    let kept = 0;
    for (let i = s.start; i < s.end; i++) if (!removed.has(i)) kept++;
    if (kept > 0) {
      out.push({ start: at, end: at + kept, closed: s.closed });
      at += kept;
    }
  }
  return out;
}
function emptyDraft() {
  return {
    mode: "draw",
    points: [],
    subpaths: NO_SUBPATHS.slice(),
    closed: false,
    targetId: null,
    selected: [],
    hover: null,
    hoverHit: null,
    drag: null,
    dragBefore: null,
    lastClickTime: 0,
    lastClickPos: null,
    undo: [],
    redo: [],
    notice: null
  };
}
function editDraft(targetId, points, closed, holes = []) {
  const groups = [points, ...holes];
  const flat = [];
  for (const g of groups) for (const p of g) flat.push(p);
  return {
    ...emptyDraft(),
    mode: "edit",
    targetId,
    points: clone(flat),
    subpaths: subpathsOf(groups.map((g) => g.length), groups.map(() => true)),
    closed
  };
}
var clone = (pts) => pts.map((p) => {
  const q = { x: p.x, y: p.y };
  if (p.cpIn) q.cpIn = { x: p.cpIn.x, y: p.cpIn.y };
  if (p.cpOut) q.cpOut = { x: p.cpOut.x, y: p.cpOut.y };
  if (p.smooth !== void 0) q.smooth = p.smooth;
  return q;
});
var dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
var record = (draft, snap) => ({
  undo: [...draft.undo, clone(snap)].slice(-UNDO_LIMIT),
  redo: []
});
var samePoints = (a, b) => JSON.stringify(a) === JSON.stringify(b);
var noHandles = (p) => withSmooth({ x: p.x, y: p.y, ...p.smooth !== void 0 ? { smooth: p.smooth } : {} }, false);
function snap45(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const ang = Math.atan2(dy, dx);
  const snapped = Math.round(ang / SNAP_STEP) * SNAP_STEP;
  const len = Math.hypot(dx, dy);
  return { x: from.x + Math.cos(snapped) * len, y: from.y + Math.sin(snapped) * len };
}
function moveHandle(origin, side, cursor, mods) {
  const target = mods.shift ? snap45(origin, cursor) : cursor;
  const v = { x: target.x - origin.x, y: target.y - origin.y };
  const smooth = isSmoothAnchor(origin);
  const next = mods.alt && smooth ? withSmooth({ ...origin, [side]: v }, false) : { ...origin, [side]: v };
  const other = side === "cpOut" ? "cpIn" : "cpOut";
  const otherV = origin[other];
  if (!mods.alt && smooth && otherV) {
    const len = Math.hypot(v.x, v.y);
    const keep = Math.hypot(otherV.x, otherV.y);
    if (len > 1e-9) next[other] = { x: -v.x / len * keep, y: -v.y / len * keep };
  }
  return next;
}
function handleVisible(index, ctx2) {
  const selected = ctx2.selectedIndices ?? /* @__PURE__ */ new Set();
  const hover = ctx2.hoverIndex ?? null;
  if (ctx2.editMode === "draw" || ctx2.draggingIndex != null && ctx2.draggingIndex === index || selected.has(index) || hover === index) {
    return true;
  }
  const n = ctx2.pointsLength;
  const sp = ctx2.subpaths;
  const adjacent = (s) => {
    if (sp && sp.length > 1) {
      const a = subpathIndexOf(sp, index);
      const b = subpathIndexOf(sp, s);
      if (a !== b || a < 0) return false;
      const range = sp[a];
      const len = range.end - range.start;
      const li = index - range.start;
      const ls = s - range.start;
      return li === ls - 1 || li === ls + 1 || range.closed && len > 2 && (ls === 0 && li === len - 1 || ls === len - 1 && li === 0);
    }
    return index === s - 1 || index === s + 1 || ctx2.isClosed && n > 2 && (s === 0 && index === n - 1 || s === n - 1 && index === 0);
  };
  for (const s of selected) if (adjacent(s)) return true;
  return hover != null && adjacent(hover);
}
function handleVisibilityOf(draft) {
  const hoverIndex = draft.hoverHit && draft.hoverHit.kind !== "segment" ? draft.hoverHit.index : null;
  const d = draft.drag;
  const draggingIndex = d && (d.kind === "handle" || d.kind === "convert") ? d.index : null;
  const selectedIndices = new Set(draft.selected);
  return (i) => handleVisible(i, {
    editMode: draft.mode === "draw" ? "draw" : "move",
    selectedIndices,
    hoverIndex,
    draggingIndex,
    pointsLength: draft.points.length,
    isClosed: draft.closed,
    /* 多子路径：相邻必须按环内判（否则外环末点会被当成孔首点的邻居）*/
    ...draft.subpaths.length > 1 ? { subpaths: draft.subpaths } : null
  });
}
function hitOf(draft, at, zoom) {
  const r = hitRadius(zoom);
  const segments = draft.mode === "edit";
  const handleVisible2 = handleVisibilityOf(draft);
  if (draft.subpaths.length <= 1) {
    return hitTest(draft.points, draft.closed, at, r, { handleVisible: handleVisible2, segments });
  }
  let best = null;
  for (const s of draft.subpaths) {
    const ring = draft.points.slice(s.start, s.end);
    const hit = hitTest(ring, s.closed, at, r, { handleVisible: handleVisible2, segments, baseIndex: s.start });
    if (hit && (!best || hit.dist < best.dist)) best = hit;
  }
  return best;
}
function nearFirstPoint(draft, at, zoom) {
  if (draft.mode !== "draw" || !at || draft.points.length < 2) return false;
  return dist(at, draft.points[0]) <= hitRadius(zoom);
}
function reducePen(draft, event, ctx2) {
  const zoom = ctx2.zoom;
  switch (event.type) {
    case "beginEdit": {
      const finished = draft.mode === "draw" ? finishDraw(draft, ctx2) : { draft };
      return { ...finished, draft: editDraft(event.targetId, event.points, event.closed, event.holes ?? []) };
    }
    case "exitEdit":
      return { draft: emptyDraft() };
    case "enter":
      return draft.mode === "draw" ? finishDraw(draft, ctx2) : { draft: emptyDraft() };
    case "esc":
      if (draft.mode === "draw") {
        if (draft.points.length === 0) return { draft, idleEsc: true };
        return finishDraw(draft, ctx2);
      }
      if (draft.drag) {
        const points = draft.dragBefore ? clone(draft.dragBefore) : draft.points;
        const selected = draft.selected.filter((i) => i < points.length);
        return { draft: { ...draft, points, selected, drag: null, dragBefore: null, hoverHit: null } };
      }
      if (draft.selected.length) return { draft: { ...draft, selected: [], notice: null } };
      return { draft: emptyDraft() };
    case "undo":
    case "delete":
      if (draft.mode === "draw" || event.type === "undo") return undoStep(draft);
      return deleteSelected(draft);
    case "deleteRing":
      return deleteSelectedRing(draft);
    case "redo":
      return redoStep(draft);
    case "notice":
      return { draft: { ...draft, notice: event.text } };
    case "nudge":
      return nudge(draft, event.dx, event.dy);
    case "dblclick":
      if (draft.mode === "draw") return draft.points.length >= 2 ? finishDraw(draft, ctx2) : { draft };
      return dblclickEdit(draft, event.at, zoom);
    case "down":
      return draft.mode === "draw" ? downDraw(draft, event, ctx2) : downEdit(draft, event, zoom);
    case "move": {
      const next = { ...draft, hover: event.at };
      if (!next.drag) return { draft: { ...next, hoverHit: hitOf(next, event.at, zoom) } };
      return { draft: dragTo(next, event.at, event.mods, zoom) };
    }
    case "mods":
      if (!draft.drag || !draft.hover) return { draft };
      return { draft: dragTo(draft, draft.hover, event.mods, zoom) };
    case "up":
      return release(draft);
    default:
      return { draft };
  }
}
function finishDraw(draft, ctx2) {
  const pts = draft.points;
  if (pts.length >= 2) {
    return { draft: emptyDraft(), commit: { points: clone(pts), closed: shouldCloseOnFinish(ctx2.autoClose, pts.length) } };
  }
  return { draft: emptyDraft() };
}
function undoStep(draft) {
  if (draft.drag) return { draft };
  if (draft.undo.length === 0) {
    if (draft.mode === "draw" && draft.points.length) return { draft: { ...emptyDraft(), hover: draft.hover } };
    return { draft };
  }
  const prev = draft.undo[draft.undo.length - 1];
  const next = {
    ...draft,
    points: clone(prev),
    undo: draft.undo.slice(0, -1),
    redo: [...draft.redo, clone(draft.points)].slice(-UNDO_LIMIT),
    selected: draft.selected.filter((i) => i < prev.length),
    hoverHit: null,
    notice: null
  };
  if (draft.mode === "draw") return { draft: next };
  return { draft: next, persist: persistOf(next) };
}
function redoStep(draft) {
  if (draft.drag || draft.redo.length === 0) return { draft };
  const again = draft.redo[draft.redo.length - 1];
  const next = {
    ...draft,
    points: clone(again),
    undo: [...draft.undo, clone(draft.points)].slice(-UNDO_LIMIT),
    redo: draft.redo.slice(0, -1),
    selected: draft.selected.filter((i) => i < again.length),
    hoverHit: null,
    notice: null
  };
  if (draft.mode === "draw") return { draft: next };
  return { draft: next, persist: persistOf(next) };
}
function persistOf(d) {
  if (!d.targetId) return void 0;
  if (d.subpaths.length > 1) {
    const groups = d.subpaths.map((s) => clone(d.points.slice(s.start, s.end)));
    return { targetId: d.targetId, points: groups[0] ?? [], closed: d.closed, holes: groups.slice(1) };
  }
  return { targetId: d.targetId, points: clone(d.points), closed: d.closed };
}
function commitEdit(draft, before, points, selected, subpaths) {
  if (samePoints(before, points)) return { draft: { ...draft, points, selected } };
  const next = {
    ...draft,
    points,
    selected,
    ...subpaths ? { subpaths } : null,
    ...record(draft, before),
    notice: null
  };
  return { draft: next, persist: persistOf(next) };
}
function deleteSelected(draft) {
  if (draft.drag || draft.selected.length === 0) return { draft };
  const drop = new Set(draft.selected);
  if (draft.subpaths.length > 1) {
    const need = minAnchors(true);
    for (const s of draft.subpaths) {
      let kept = 0;
      for (let i = s.start; i < s.end; i++) if (!drop.has(i)) kept++;
      if (kept < need) {
        return { draft: { ...draft, notice: `\u6BCF\u4E2A\u73AF\u81F3\u5C11\u8981\u4FDD\u7559 ${need} \u4E2A\u70B9` } };
      }
    }
    const points = draft.points.filter((_, i) => !drop.has(i)).map((p) => ({ ...p }));
    const subpaths = remapSubpaths(draft.subpaths, drop);
    return commitEdit(draft, draft.points, points, [], subpaths);
  }
  const next = removeAnchors(draft.points, draft.closed, draft.selected);
  if (!next) {
    return { draft: { ...draft, notice: `${draft.closed ? "\u95ED\u5408" : "\u5F00\u653E"}\u8DEF\u5F84\u81F3\u5C11\u8981\u4FDD\u7559 ${minAnchors(draft.closed)} \u4E2A\u70B9` } };
  }
  return commitEdit(draft, draft.points, next, []);
}
function deleteSelectedRing(draft) {
  if (draft.drag) return { draft };
  if (draft.subpaths.length <= 1) return { draft: { ...draft, notice: "\u8FD9\u6761\u8F6E\u5ED3\u6CA1\u6709\u5B54\uFF0C\u6CA1\u6709\u73AF\u53EF\u4EE5\u6574\u6761\u5220" } };
  let ringIndex;
  if (draft.selected.length) {
    const rings = new Set(draft.selected.map((i) => subpathIndexOf(draft.subpaths, i)));
    if (rings.size > 1) return { draft: { ...draft, notice: "\u9009\u4E2D\u7684\u70B9\u8DE8\u4E86\u591A\u4E2A\u73AF\uFF0C\u8BF7\u53EA\u9009\u54EA\u4E00\u4E2A\u5B54\u7684\u70B9\u518D\u5220" } };
    ringIndex = [...rings][0];
  } else if (draft.hoverHit) {
    ringIndex = subpathIndexOf(draft.subpaths, draft.hoverHit.index);
  } else {
    return { draft: { ...draft, notice: "\u5148\u9009\u4E2D\u6216\u6307\u5230\u8981\u5220\u7684\u90A3\u4E2A\u5B54\u7684\u4EFB\u4E00\u70B9" } };
  }
  if (ringIndex < 0) return { draft };
  if (ringIndex === 0) return { draft: { ...draft, notice: "\u5916\u73AF\u4E0D\u80FD\u8FD9\u6837\u5220\uFF0C\u8981\u5220\u6574\u6761\u8F6E\u5ED3\u8BF7\u7528\u5220\u9664\u8F6E\u5ED3" } };
  const s = draft.subpaths[ringIndex];
  const drop = /* @__PURE__ */ new Set();
  for (let i = s.start; i < s.end; i++) drop.add(i);
  const points = draft.points.filter((_, i) => !drop.has(i)).map((p) => ({ ...p }));
  const subpaths = remapSubpaths(draft.subpaths, drop);
  const selected = draft.selected.filter((i) => !drop.has(i)).map((i) => i > s.end ? i - (s.end - s.start) : i);
  return commitEdit(draft, draft.points, points, selected, subpaths);
}
function nudge(draft, dx, dy) {
  if (draft.mode !== "edit" || draft.drag || draft.selected.length === 0) return { draft };
  return commitEdit(draft, draft.points, translateAnchors(draft.points, draft.selected, dx, dy), draft.selected);
}
function dblclickEdit(draft, at, zoom) {
  const hit = hitOf(draft, at, zoom);
  if (!hit || hit.kind !== "anchor") return { draft };
  return commitEdit(draft, draft.points, toggleAnchorSmooth(draft.points, draft.closed, hit.index), [hit.index]);
}
function downDraw(draft, event, ctx2) {
  const { at, mods, now } = event;
  const zoom = ctx2.zoom;
  const pts = draft.points;
  const base = { ...draft, hover: at, lastClickTime: now, lastClickPos: at, notice: null };
  if ((mods.mod || mods.alt) && pts.length) {
    const hit = hitTest(pts, false, at, hitRadius(zoom));
    if (hit && hit.kind === "handle") {
      return { draft: { ...base, dragBefore: clone(pts), drag: { kind: "handle", index: hit.index, side: hit.side, start: at, active: false, origin: { ...pts[hit.index] } } } };
    }
    if (hit && hit.kind === "anchor") {
      if (mods.mod) {
        return { draft: { ...base, dragBefore: clone(pts), drag: { kind: "anchors", indices: [hit.index], start: at, active: false, origin: clone(pts) } } };
      }
      const next = pts.map((p2, i) => i === hit.index ? noHandles(p2) : { ...p2 });
      if (samePoints(next, pts)) return { draft: base };
      return { draft: { ...base, points: next, ...record(draft, pts) } };
    }
    if (mods.mod) return { draft: base };
  }
  const isDouble = now - draft.lastClickTime < DOUBLE_CLICK_MS && !!draft.lastClickPos && dist(at, draft.lastClickPos) < screenToUnits(DOUBLE_CLICK_PX, zoom);
  if (isDouble && pts.length > 0) return finishDraw(draft, ctx2);
  if (nearFirstPoint(draft, at, zoom)) {
    return { draft: { ...base, dragBefore: clone(pts), drag: { kind: "close", start: at, active: false } } };
  }
  if (pts.length >= 1 && dist(at, pts[pts.length - 1]) <= hitRadius(zoom)) {
    return { draft: { ...base, dragBefore: clone(pts), drag: { kind: "lastOut", index: pts.length - 1, start: at, active: false } } };
  }
  const p = mods.shift && pts.length > 0 ? snap45(pts[pts.length - 1], at) : at;
  const nextPoints = [...clone(pts), { x: p.x, y: p.y }];
  return {
    draft: {
      ...base,
      points: nextPoints,
      ...record(draft, pts),
      dragBefore: null,
      drag: { kind: "newHandle", index: nextPoints.length - 1, start: p, active: false, spaceFrom: null }
    }
  };
}
function downEdit(draft, event, zoom) {
  const { at, mods, now } = event;
  const pts = draft.points;
  const base = { ...draft, hover: at, lastClickTime: now, lastClickPos: at, notice: null, dragBefore: clone(pts) };
  const hit = hitOf(draft, at, zoom);
  if (!hit) {
    return { draft: { ...base, drag: { kind: "marquee", start: at, current: at, active: false, additive: mods.shift, base: mods.shift ? draft.selected : [] } } };
  }
  if (hit.kind === "handle") {
    return { draft: { ...base, drag: { kind: "handle", index: hit.index, side: hit.side, start: at, active: false, origin: { ...pts[hit.index] } } } };
  }
  if (hit.kind === "segment") {
    const next = insertAnchorOnSegment(pts, hit.index, hit.t);
    const idx = hit.index + 1;
    const selected2 = [idx];
    return {
      draft: {
        ...base,
        points: next,
        selected: selected2,
        hoverHit: { kind: "anchor", index: idx, dist: 0 },
        drag: { kind: "anchors", indices: selected2, start: at, active: false, origin: clone(next) }
      }
    };
  }
  if (mods.alt) {
    return { draft: { ...base, selected: [hit.index], drag: { kind: "convert", index: hit.index, start: at, active: false } } };
  }
  let selected;
  if (mods.shift) {
    selected = draft.selected.includes(hit.index) ? draft.selected.filter((i) => i !== hit.index) : [...draft.selected, hit.index].sort((a, b) => a - b);
  } else {
    selected = draft.selected.includes(hit.index) ? draft.selected : [hit.index];
  }
  const indices = selected.includes(hit.index) ? selected : [];
  if (!indices.length) return { draft: { ...base, selected, dragBefore: null } };
  return {
    draft: {
      ...base,
      selected,
      drag: { kind: "anchors", indices, start: at, active: false, origin: clone(pts), clicked: mods.shift ? void 0 : hit.index }
    }
  };
}
function dragTo(draft, at, mods, zoom) {
  const d = draft.drag;
  const moved = dist(at, d.start);
  const active = d.active || moved >= screenToUnits(DRAG_THRESHOLD_PX, zoom);
  if (!active) return draft;
  const pts = draft.points;
  switch (d.kind) {
    case "newHandle": {
      const anchor = pts[d.index];
      if (mods.space) {
        const from = d.spaceFrom ?? { at, x: anchor.x, y: anchor.y };
        const moved2 = { ...anchor, x: from.x + (at.x - from.at.x), y: from.y + (at.y - from.at.y) };
        const points2 = pts.map((p, i) => i === d.index ? moved2 : p);
        return { ...draft, points: points2, drag: { ...d, active: true, spaceFrom: from } };
      }
      const target = mods.shift ? snap45(anchor, at) : at;
      const v = { x: target.x - anchor.x, y: target.y - anchor.y };
      const next = { ...anchor, cpOut: v };
      if (!mods.alt) next.cpIn = { x: -v.x, y: -v.y };
      const points = pts.map((p, i) => i === d.index ? next : p);
      return { ...draft, points, drag: { ...d, active: true, spaceFrom: null } };
    }
    case "lastOut": {
      const anchor = pts[d.index];
      const target = mods.shift ? snap45(anchor, at) : at;
      const points = pts.map((p, i) => i === d.index ? { ...p, cpOut: { x: target.x - anchor.x, y: target.y - anchor.y } } : p);
      return { ...draft, points, drag: { ...d, active: true } };
    }
    case "close": {
      const first = pts[0];
      const target = mods.shift ? snap45(first, at) : at;
      const v = { x: target.x - first.x, y: target.y - first.y };
      const next = { ...first, cpIn: { x: -v.x, y: -v.y } };
      if (!mods.alt) next.cpOut = { x: v.x, y: v.y };
      const points = pts.map((p, i) => i === 0 ? next : p);
      return { ...draft, points, drag: { ...d, active: true } };
    }
    case "handle": {
      const points = pts.map((p, i) => i === d.index ? moveHandle(d.origin, d.side, at, mods) : p);
      return { ...draft, points, drag: { ...d, active: true } };
    }
    case "anchors": {
      let delta = { x: at.x - d.start.x, y: at.y - d.start.y };
      if (mods.shift) {
        const s = snap45({ x: 0, y: 0 }, delta);
        delta = { x: s.x, y: s.y };
      }
      return { ...draft, points: translateAnchors(d.origin, d.indices, delta.x, delta.y), drag: { ...d, active: true } };
    }
    case "convert": {
      const anchor = pts[d.index];
      const target = mods.shift ? snap45(anchor, at) : at;
      const v = { x: target.x - anchor.x, y: target.y - anchor.y };
      const points = pts.map(
        (p, i) => i === d.index ? withSmooth({ x: p.x, y: p.y, cpIn: { x: -v.x, y: -v.y }, cpOut: v, ...p.smooth !== void 0 ? { smooth: p.smooth } : {} }, true) : p
      );
      return { ...draft, points, drag: { ...d, active: true } };
    }
    case "marquee": {
      const inside = anchorsInRect(pts, d.start, at);
      const selected = d.additive ? [.../* @__PURE__ */ new Set([...d.base, ...inside])].sort((a, b) => a - b) : inside;
      return { ...draft, selected, drag: { ...d, current: at, active: true } };
    }
  }
}
function release(draft) {
  const d = draft.drag;
  if (!d) return { draft };
  const before = draft.dragBefore;
  const cleared = { ...draft, drag: null, dragBefore: null };
  if (draft.mode === "draw") {
    if (d.kind === "close") {
      return { draft: emptyDraft(), commit: { points: clone(draft.points), closed: true } };
    }
    if (d.kind !== "newHandle" && before && !samePoints(before, draft.points)) {
      return { draft: { ...cleared, ...record(draft, before) } };
    }
    return { draft: cleared };
  }
  if (d.kind === "marquee") {
    const selected = d.active ? draft.selected : d.additive ? draft.selected : [];
    return { draft: { ...cleared, selected } };
  }
  if (d.kind === "anchors" && !d.active && d.clicked != null) {
    return commitEdit(cleared, before ?? draft.points, draft.points, [d.clicked]);
  }
  if (d.kind === "convert" && !d.active) {
    const points = draft.points.map((p, i) => i === d.index ? noHandles(p) : p);
    return commitEdit(cleared, before ?? draft.points, points, draft.selected);
  }
  return commitEdit(cleared, before ?? draft.points, draft.points, draft.selected);
}

// scripts/assert-pen-delete-ring.ts
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) pass += 1;
  else {
    fail += 1;
    console.log(`  \u2717 ${n}${extra !== void 0 ? "  " + JSON.stringify(extra) : ""}`);
  }
};
var ctx = { zoom: 1, autoClose: true };
var outer = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
var holeA = [{ x: 10, y: 10 }, { x: 20, y: 10 }, { x: 20, y: 20 }, { x: 10, y: 20 }];
var holeB = [{ x: 60, y: 60 }, { x: 70, y: 60 }, { x: 70, y: 70 }, { x: 60, y: 70 }];
(() => {
  {
    const base = editDraft("c1", outer, true, [holeA, holeB]);
    ok("A0 \u521D\u59CB 3 \u6BB5\u5B50\u8DEF\u5F84\uFF08\u5916\u73AF + 2 \u5B54\uFF09", base.subpaths.length === 3 && base.points.length === 12);
    const withSel = { ...base, selected: [4] };
    const r1 = reducePen(withSel, { type: "deleteRing" }, ctx);
    ok("A1 \u6574\u6761\u5B54 A \u6D88\u5931", r1.draft.subpaths.length === 2 && r1.draft.points.length === 8, r1.draft.subpaths);
    ok("A2 \u5916\u73AF\u4E00\u4E2A\u5B57\u8282\u4E0D\u52A8", JSON.stringify(r1.draft.points.slice(0, 4)) === JSON.stringify(outer));
    ok("A3 \u5B54 B \u4E00\u4E2A\u5B57\u8282\u4E0D\u52A8", JSON.stringify(r1.draft.points.slice(4, 8)) === JSON.stringify(holeB));
    ok("A4 \u6709 persist\uFF08\u56DE\u5199\u753B\u5E03\uFF09", !!r1.persist && r1.persist.holes?.length === 1);
    ok("A5 \u9009\u4E2D\u96C6\u6E05\u7A7A\uFF08\u88AB\u5220\u7684\u70B9\u4E0D\u8BE5\u8FD8\u7559\u5728 selected \u91CC\uFF09", r1.draft.selected.length === 0);
    const onOuter = { ...base, selected: [0] };
    const r2 = reducePen(onOuter, { type: "deleteRing" }, ctx);
    ok("A6 \u5916\u73AF\u4E0D\u80FD\u8FD9\u6837\u5220\uFF0C\u62A5\u539F\u56E0", !r2.persist && /外环不能这样删/.test(r2.draft.notice ?? ""), r2.draft.notice);
    ok("A7 \u5916\u73AF\u672A\u5220\u65F6\u6570\u636E\u539F\u6837", JSON.stringify(r2.draft.points) === JSON.stringify(base.points));
    const crossRing = { ...base, selected: [4, 8] };
    const r3 = reducePen(crossRing, { type: "deleteRing" }, ctx);
    ok("A8 \u8DE8\u73AF\u9009\u4E2D\u62D2\u7EDD\u5E76\u63D0\u793A", !r3.persist && /跨了多个环/.test(r3.draft.notice ?? ""), r3.draft.notice);
    const hovering = { ...base, selected: [], hoverHit: { kind: "anchor", index: 8, dist: 0 } };
    const r4 = reducePen(hovering, { type: "deleteRing" }, ctx);
    ok("A9 \u65E0\u9009\u4E2D\u65F6\u6309 hoverHit \u843D\u56DE\u5BF9\u5E94\u7684\u73AF", r4.draft.subpaths.length === 2 && r4.persist?.holes?.length === 1 && JSON.stringify(r4.persist.holes[0]) === JSON.stringify(holeA), r4.persist);
    const nothing = { ...base, selected: [], hoverHit: null };
    const r5 = reducePen(nothing, { type: "deleteRing" }, ctx);
    ok("A10 \u65E0\u9009\u4E2D\u65E0\u60AC\u505C \u2192 \u63D0\u793A\u800C\u4E0D\u662F\u5D29\u6E83", !r5.persist && /先选中或指到/.test(r5.draft.notice ?? ""), r5.draft.notice);
    const dragging = { ...base, selected: [4], drag: { kind: "anchors", indices: [4], start: { x: 0, y: 0 }, active: true, origin: [] } };
    const r6 = reducePen(dragging, { type: "deleteRing" }, ctx);
    ok("A11 \u62D6\u52A8\u4E2D\u4E0D\u54CD\u5E94", !r6.persist && JSON.stringify(r6.draft) === JSON.stringify(dragging));
    const single = editDraft("c2", outer, true, []);
    const r7 = reducePen({ ...single, selected: [0] }, { type: "deleteRing" }, ctx);
    ok("A12 \u6CA1\u6709\u5B54\u7684\u8F6E\u5ED3 \u2192 \u62D2\u7EDD\u5E76\u8BF4\u660E", !r7.persist && /没有孔/.test(r7.draft.notice ?? ""), r7.draft.notice);
    ok("A13 subpaths \u533A\u95F4\u91CD\u65B0\u8FDE\u7EED\u7F16\u53F7", JSON.stringify(r1.draft.subpaths) === JSON.stringify([{ start: 0, end: 4, closed: true }, { start: 4, end: 8, closed: true }]), r1.draft.subpaths);
  }
  {
    const base = editDraft("c1", outer, true, [holeA]);
    const allOfHoleA = { ...base, selected: [4, 5, 6, 7] };
    const viaDelete = reducePen(allOfHoleA, { type: "delete" }, ctx);
    ok("B1 \u666E\u901A\u5220\u70B9\u4ECD\u7136\u4FDD\u62A4\u6BCF\u73AF\u81F3\u5C11 3 \u70B9\uFF08\u5220\u4E0D\u5149\uFF09", !viaDelete.persist && /每个环至少要保留/.test(viaDelete.draft.notice ?? ""), viaDelete.draft.notice);
    const viaRing = reducePen(allOfHoleA, { type: "deleteRing" }, ctx);
    ok("B2 \u6574\u6761\u5220\u4E0D\u53D7\u300C\u81F3\u5C11 3 \u70B9\u300D\u7EA6\u675F", viaRing.draft.subpaths.length === 1 && viaRing.persist?.holes?.length === 0, viaRing.persist);
  }
  {
    const draft = readFileSync("src/app/editor/business/pen/draft.ts", "utf8");
    ok("C1 Ctrl+Delete/Backspace \u6620\u5C04\u5230 deleteRing\uFF08\u666E\u901A Delete \u884C\u4E3A\u4E0D\u53D8\uFF09", /if \(key\.mod && \(k === "Backspace" \|\| k === "Delete"\)\) return \{ type: "deleteRing" \};/.test(draft));
    const usePenTool = readFileSync("src/app/editor/business/pen/usePenTool.ts", "utf8");
    ok("C2 usePenTool \u66B4\u9732 onDeleteRing", /onDeleteRing: \(\) => \{\s*\n\s*step\(\{ type: "deleteRing" \}\);/.test(usePenTool));
  }
  {
    const overlay = readFileSync("src/app/editor/business/pen/PenDrawOverlay.tsx", "utf8");
    ok("D1 \u6309\u94AE\u7528\u540C\u4E00\u5957 subpathIndexOf \u5224\u636E\uFF08\u4E0D\u662F UI \u53E6\u731C\u4E00\u5957\uFF09", /const ringToDelete = \(\(\) => \{/.test(overlay) && (overlay.match(/subpathIndexOf\(/g) || []).length >= 2);
    ok("D2 \u6309\u94AE\u5BF9\u5916\u73AF\u5224 null\uFF08UI \u5C42\u4E5F\u6321\u4E00\u6B21\uFF0C\u72B6\u6001\u673A\u662F\u6700\u7EC8\u9632\u7EBF\uFF09", /return only > 0 \? only : null;/.test(overlay) && /return ri > 0 \? ri : null;/.test(overlay));
    ok("D3 \u6309\u94AE\u8C03\u7528 pen.onDeleteRing\uFF08\u4E0D\u662F\u81EA\u5DF1\u62FC\u4E8B\u4EF6\uFF09", /onClick={\(\) => pen\.onDeleteRing\(\)}/.test(overlay));
    ok("D4 \u63D0\u793A\u6587\u6848\u91CC\u6709\u8FD9\u4E2A\u5FEB\u6377\u952E", /Ctrl\+Delete = 整条孔一起删/.test(overlay));
    ok("D5 subpathIndexOf \u4ECE draft.ts \u539F\u6837 import\uFF08\u6CA1\u6709\u53E6\u5199\u4E00\u4EFD\uFF09", /import \{ subpathIndexOf \} from "\.\/draft";/.test(overlay));
    const sp = [{ start: 0, end: 4, closed: true }, { start: 4, end: 8, closed: true }, { start: 8, end: 12, closed: true }];
    ok("D6 subpathIndexOf \u8FB9\u754C\u6B63\u786E\uFF08\u542B\u6BB5\u9996/\u6BB5\u5C3E\uFF09", subpathIndexOf(sp, 4) === 1 && subpathIndexOf(sp, 7) === 1 && subpathIndexOf(sp, 8) === 2 && subpathIndexOf(sp, 0) === 0);
  }
})();
console.log(`
[\u94A2\u7B14\xB7\u6574\u6761\u5220\u9664\u5B54] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
