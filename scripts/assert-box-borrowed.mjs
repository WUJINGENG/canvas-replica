// src/app/editor/nodes/table/tableModel.ts
function rowKeyParse(key) {
  const s = String(key ?? "");
  const bar = s.indexOf("|");
  if (bar <= 0) return null;
  const nodeId = s.slice(0, bar);
  const rowId = s.slice(bar + 1);
  return nodeId && rowId ? { nodeId, rowId } : null;
}
function rowIdOf(src) {
  if (!src) return null;
  if (src.rowId) return src.rowId;
  return rowKeyParse(src.identity)?.rowId ?? null;
}
var USER_ROW_PREFIX = "r-1-";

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

// src/app/editor/business/contour/algo/aiRead.ts
var NEAR_THRESHOLD_RATIO = 0.03;
var ASPECT_TOLERANCE = 0.15;
var PAIR_DEFAULTS = {
  /** 覆盖率采样网格 K×K（框内格子中心取样）→ 覆盖率最小刻度 = 1/K² */
  covGrid: 5,
  /** 覆盖率 ≥ 该值才算"压上了"（低于它就当没压上、只看距离）—— 防"擦到一角"就被当成归属 */
  minCov: 0.2,
  /** 覆盖率 ≥ 该值 → 认定「框主要落在这个轮廓里」（how='inside'） */
  insideCov: 0.5,
  /** 「不配」的代价：比任何真实候选都差 → 只有真的没有候选时才留空（宁缺毋滥） */
  unpairedCost: 2,
  /** 并列时「面积最小者优先」的权重（同一框中被多个轮廓同时包住 → 取最贴合的那个） */
  areaEps: 1e-3,
  /** 再并列时「置信度高者优先」的权重（沿用旧口径：争抢决胜） */
  confEps: 1e-6,
  /** 最后按行序决胜（权重，保证结果确定、不随遍历顺序变） */
  idxEps: 1e-9
};
function gridPoints(px, k) {
  const pts = [];
  for (let a = 0; a < k; a++) {
    for (let b = 0; b < k; b++) {
      pts.push({
        x: px.x0 + (px.x1 - px.x0) * ((a + 0.5) / k),
        y: px.y0 + (px.y1 - px.y0) * ((b + 0.5) / k)
      });
    }
  }
  return pts;
}
function rectToBBoxDist(px, bb) {
  if (!Number.isFinite(bb.minX)) return Infinity;
  const dx = Math.max(bb.minX - px.x1, px.x0 - bb.maxX, 0);
  const dy = Math.max(bb.minY - px.y1, px.y0 - bb.maxY, 0);
  return Math.hypot(dx, dy);
}
function minCostAssignment(a) {
  const n = a.length;
  if (n === 0) return [];
  const u = new Array(n + 1).fill(0);
  const v = new Array(n + 1).fill(0);
  const p = new Array(n + 1).fill(0);
  const way = new Array(n + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array(n + 1).fill(Infinity);
    const used = new Array(n + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= n; j++) {
        if (used[j]) continue;
        const cur = a[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else if (minv[j] !== Infinity) minv[j] -= delta;
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0);
  }
  const res = new Array(n).fill(-1);
  for (let j = 1; j <= n; j++) if (p[j]) res[p[j] - 1] = j - 1;
  return res;
}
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
function polygonArea(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    a += p1.x * p2.y - p2.x * p1.y;
  }
  return Math.abs(a / 2);
}
function bboxOf(poly) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}
function pointInPolygon(pt, poly) {
  if (!poly || poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = yi > pt.y !== yj > pt.y && pt.x < (xj - xi) * (pt.y - yi) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}
function distToSegment(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
function distToPolygon(pt, poly) {
  if (!poly || poly.length < 2) return Infinity;
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const d = distToSegment(pt, poly[i], poly[(i + 1) % poly.length]);
    if (d < best) best = d;
  }
  return best;
}
function aspectMismatchOf(part, contour, fallback, tol) {
  const nums = parseSizeNums(part.sizeText);
  if (!nums || nums[0] <= 0 || nums[1] <= 0) return false;
  const rect = contour.rect;
  const aw = rect && rect.width ? rect.width : fallback.width;
  const ah = rect && rect.height ? rect.height : fallback.height;
  if (!aw || !ah) return false;
  const got = Math.max(aw, ah) / Math.min(aw, ah);
  const want = Math.max(nums[0], nums[1]) / Math.min(nums[0], nums[1]);
  return Math.abs(want - got) / got > tol;
}
function pairPartsToContours({
  parts,
  contours: contours2,
  imageW,
  imageH,
  nearThresholdRatio = NEAR_THRESHOLD_RATIO,
  aspectTolerance = ASPECT_TOLERANCE,
  covGrid = PAIR_DEFAULTS.covGrid
}) {
  const w = imageW || 1;
  const h = imageH || 1;
  const nearTol = Math.hypot(w, h) * nearThresholdRatio;
  const K = Math.max(2, Math.round(covGrid));
  const geo = contours2.map((c) => {
    const poly = c.points || [];
    return { c, poly, bb: bboxOf(poly), area: polygonArea(poly) };
  });
  const maxArea = geo.reduce((m, g) => Math.max(m, g.area), 0) || 1;
  const cand = [];
  parts.forEach((part, i) => {
    const list = [];
    if (part.bbox && geo.length) {
      const px = {
        x0: part.bbox[0] * w,
        y0: part.bbox[1] * h,
        x1: part.bbox[2] * w,
        y1: part.bbox[3] * h
      };
      const cx = (px.x0 + px.x1) / 2;
      const cy = (px.y0 + px.y1) / 2;
      const center = { x: cx, y: cy };
      const pts = gridPoints(px, K);
      geo.forEach((g, j) => {
        let cov = 0;
        if (g.poly.length >= 3 && rectToBBoxDist(px, g.bb) === 0) {
          let hit = 0;
          for (const p of pts) if (pointInPolygon(p, g.poly)) hit += 1;
          cov = hit / pts.length;
        }
        const pressed = cov >= PAIR_DEFAULTS.minCov;
        let dist;
        if (pressed) {
          dist = pointInPolygon(center, g.poly) ? 0 : distToPolygon(center, g.poly);
        } else {
          if (rectToBBoxDist(px, g.bb) > nearTol) return;
          dist = distToPolygon(center, g.poly);
          if (!(dist <= nearTol)) return;
        }
        const base = pressed ? 1 - cov : 1 + dist / nearTol;
        const cost = base + PAIR_DEFAULTS.areaEps * (g.area / maxArea) - PAIR_DEFAULTS.confEps * (part.confidence ?? 0.5) + PAIR_DEFAULTS.idxEps * i;
        list.push({ j, cov, dist, cost });
      });
    }
    cand.push(list);
  });
  const P = parts.length;
  const C = geo.length;
  const n = P + C;
  const matrix = [];
  for (let i = 0; i < n; i++) {
    const row = new Array(n).fill(0);
    for (let j = 0; j < n; j++) {
      if (i < P && j < C) {
        const hit = cand[i].find((x) => x.j === j);
        row[j] = hit ? hit.cost : PAIR_DEFAULTS.unpairedCost;
      } else if (i < P) {
        row[j] = PAIR_DEFAULTS.unpairedCost;
      }
    }
    matrix.push(row);
  }
  const assign = n > 0 ? minCostAssignment(matrix) : [];
  const rows = parts.map((part, i) => {
    const base = { part, contourId: null, how: "none", dist: Infinity, conflict: false, aspectMismatch: false };
    const j = i < assign.length ? assign[i] : -1;
    if (j < 0 || j >= C) return base;
    const hit = cand[i].find((x) => x.j === j);
    if (!hit) return base;
    const g = geo[j];
    const how = hit.cov >= PAIR_DEFAULTS.insideCov ? "inside" : hit.cov >= PAIR_DEFAULTS.minCov ? "partial" : "nearest";
    return {
      part,
      contourId: g.c.id,
      how,
      dist: hit.dist,
      conflict: false,
      aspectMismatch: aspectMismatchOf(part, g.c, g.bb, aspectTolerance)
    };
  });
  rows.forEach((r, i) => {
    if (!cand[i].length) return;
    let best = cand[i][0];
    for (const x of cand[i]) if (x.cost < best.cost) best = x;
    const bestId = geo[best.j].c.id;
    if (r.contourId !== bestId) rows[i] = { ...r, conflict: true };
  });
  const claimed = new Set(rows.map((r) => r.contourId).filter(Boolean));
  if (parts.length === contours2.length && parts.some((p) => !p.bbox)) {
    const order = geo.map((_, i) => i).sort((a, b) => geo[a].bb.minY - geo[b].bb.minY || geo[a].bb.minX - geo[b].bb.minX);
    let oi = 0;
    rows.forEach((r, i) => {
      if (r.contourId || parts[i].bbox) return;
      while (oi < order.length && claimed.has(geo[order[oi]].c.id)) oi++;
      if (oi >= order.length) return;
      const g = geo[order[oi]];
      rows[i] = {
        part: parts[i],
        contourId: g.c.id,
        how: "order",
        dist: 0,
        conflict: false,
        aspectMismatch: aspectMismatchOf(parts[i], g.c, g.bb, aspectTolerance)
      };
      claimed.add(g.c.id);
      oi++;
    });
  }
  const unpairedContourIds = contours2.filter((c) => !claimed.has(c.id)).map((c) => c.id);
  return { rows, unpairedContourIds };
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

// src/app/editor/business/rowParts.ts
var cell = (row, col) => String(row.c?.[col] ?? "").trim();
var sameIdentityCells = (a, b) => cell(a, COL.name) === cell(b, COL.name) && cell(a, COL.subPart) === cell(b, COL.subPart) && cell(a, COL.size) === cell(b, COL.size);
var boxKeyOf = (row) => {
  const box = normalizeBox2(row.box);
  return box ? box.join(",") : "";
};
var isUserMadeRow = (row) => row.rid.startsWith(USER_ROW_PREFIX) || (rowIdOf(row.src) ?? "").startsWith(USER_ROW_PREFIX);
function rowPartsOf(rows) {
  const byRid = new Map(rows.map((r) => [r.rid, r]));
  const out = /* @__PURE__ */ new Map();
  const earlier = [];
  for (const row of rows) {
    const own = { partKey: row.rid, inferred: false, boxBorrowed: false };
    let info = own;
    const splitOf = String(row.splitOf ?? "").trim();
    if (splitOf && splitOf !== row.rid) {
      const root = byRid.get(splitOf);
      if (root) {
        info = sameIdentityCells(row, root) ? { partKey: out.get(root.rid)?.partKey ?? root.rid, inferred: false, boxBorrowed: false } : own;
      } else {
        const sibling = earlier.find((r) => String(r.splitOf ?? "") === splitOf);
        info = !sibling || sameIdentityCells(row, sibling) ? { partKey: splitOf, inferred: false, boxBorrowed: false } : own;
      }
    } else if (!splitOf && isUserMadeRow(row)) {
      const key = boxKeyOf(row);
      const twin = key ? earlier.find((r) => boxKeyOf(r) === key && sameIdentityCells(r, row)) : void 0;
      if (twin) info = { partKey: out.get(twin.rid)?.partKey ?? twin.rid, inferred: true, boxBorrowed: false };
    }
    out.set(row.rid, info);
    earlier.push(row);
  }
  const byBox = /* @__PURE__ */ new Map();
  for (const row of rows) {
    const key = boxKeyOf(row);
    if (!key) continue;
    const list = byBox.get(key);
    if (list) list.push(row);
    else byBox.set(key, [row]);
  }
  for (const group of byBox.values()) {
    if (group.length < 2) continue;
    const owner = group.find((r) => !isUserMadeRow(r)) ?? group[0];
    for (const row of group) {
      if (row === owner || !isUserMadeRow(row)) continue;
      const info = out.get(row.rid);
      if (!info || info.partKey !== row.rid) continue;
      out.set(row.rid, { ...info, boxBorrowed: true });
    }
  }
  return out;
}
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

// src/app/editor/business/contour/algo/d3-contour-lite.ts
var e10 = Math.sqrt(50);
var e5 = Math.sqrt(10);
var e2 = Math.sqrt(2);

// src/app/editor/business/contour/algo/autoFillRun.ts
function rowToPart(row, bbox, idx, unit = "cm", rowId = "") {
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
    bbox: normalizeBox2(bbox),
    confidence: null
    // 不再调模型，没有置信度这个概念（配对用不上）
  };
}
function rowsToParts({ rows = [], boxes = [], rowIds = [], unit = "cm" } = {}) {
  return (Array.isArray(rows) ? rows : []).map((row, i) => rowToPart(row, boxes?.[i], i, unit, rowIds?.[i] || ""));
}
function buildFillRows({ jobId, parts, contours: contours2, imageW, imageH, lockedIds }) {
  const locked = lockedIds || new Set(contours2.filter((c) => c.locked).map((c) => c.id));
  const { rows: paired, unpairedContourIds } = pairPartsToContours({ parts, contours: contours2, imageW, imageH });
  const rows = paired.map((p, i) => {
    const row = {
      key: `${jobId}-${i}`,
      jobId,
      rowId: String(p.part.rowId || ""),
      // ★ 行身份透传（配对不改变身份）
      checked: !!p.contourId && !locked.has(p.contourId),
      name: p.part.subName,
      partName: p.part.name,
      partCategory: p.part.category,
      subName: p.part.subName,
      sizeText: p.part.sizeText,
      sizeHint: "",
      swapped: false,
      qty: p.part.qty,
      contourId: p.contourId,
      how: p.how,
      conflict: p.conflict,
      aspectMismatch: p.aspectMismatch
    };
    let note = noteOf(row);
    if (p.aspectMismatch && p.contourId && !p.conflict) {
      note = { text: "\u8F6E\u5ED3\u4E0E\u5C3A\u5BF8\u6BD4\u4F8B\u4E0D\u7B26\uFF0C\u8BF7\u6838\u5BF9\u914D\u5BF9", warn: true };
    }
    row.sizeHint = note.text === "\u2713" ? "" : note.text;
    return row;
  });
  return { rows, unpaired: unpairedContourIds };
}
function applyItemsOf(rows, unit = "cm") {
  return (Array.isArray(rows) ? rows : []).filter((r) => r && r.contourId && (r.checked || r.swapped)).map((r) => ({
    jobId: r.jobId,
    contourId: r.contourId,
    sizeFixOnly: !r.checked,
    patch: buildApplyPatch({
      rowId: r.rowId,
      // ★ 行身份 → 写进轮廓 partRowId（导出时按身份绑定用料表行）
      name: r.partName,
      // 物料名称 → 轮廓字段 + DXF TEXT
      category: r.partCategory,
      // 物料类别 → 导出文件名（模板变量）
      subName: r.subName,
      // 子部件名称 → 轮廓 label + DXF 图层名
      sizeText: r.sizeText,
      // 常规尺寸
      hint: r.sizeHint,
      // 轻量提示（正常为空）
      sizeOnly: !r.checked,
      // 未勾中（含锁定轮廓）→ 只修尺寸
      unit,
      qty: r.qty
    })
  }));
}
function noteOf(row) {
  if (!row) return { text: "", warn: false };
  if (row.conflict) return { text: "\u8F6E\u5ED3\u88AB\u62A2\u5360\uFF0C\u8BF7\u6539\u9009", warn: true };
  if (row.how === "none") return { text: "\u672A\u914D\u5BF9", warn: true };
  if (row.aspectMismatch) return { text: "\u8F6E\u5ED3\u4E0E\u5C3A\u5BF8\u6BD4\u4F8B\u4E0D\u7B26\uFF0C\u8BF7\u6838\u5BF9\u914D\u5BF9", warn: true };
  if (row.how === "order") return { text: "\u6309\u987A\u5E8F\u914D\u5BF9", warn: false };
  if (row.how === "partial") return { text: "\u90E8\u5206\u843D\u5728\u8F6E\u5ED3\u5185\uFF0C\u8BF7\u6838\u5BF9\u914D\u5BF9", warn: false };
  return { text: row.how === "nearest" ? "\u5C31\u8FD1\u914D\u5BF9" : "\u2713", warn: false };
}

// src/app/editor/business/contour/algo/contourPipeline.ts
function applyPatchItems(jobs, items) {
  if (!items || items.length === 0) return jobs;
  const byJob = /* @__PURE__ */ new Map();
  for (const it of items) {
    const m = byJob.get(it.jobId) || /* @__PURE__ */ new Map();
    m.set(it.contourId, { patch: it.patch, sizeFixOnly: it.sizeFixOnly });
    byJob.set(it.jobId, m);
  }
  return jobs.map((job) => {
    const m = byJob.get(job.id);
    if (!m) return job;
    return {
      ...job,
      contours: job.contours.map((c) => {
        const hit = m.get(c.id);
        if (!hit || c.locked && !hit.sizeFixOnly) return c;
        return { ...c, ...hit.patch };
      })
    };
  });
}

// src/app/editor/business/contour/row-binding.ts
var ROW_UNIT = "cm";
function hasUsableBox(row) {
  if (row?.boxBorrowed) return false;
  return normalizeBox2(row?.box) !== null;
}
function cellsOf(row) {
  const cells2 = Array.isArray(row.c) ? row.c : [];
  const out = new Array(REVIEW_COLUMN_COUNT);
  for (let i = 0; i < REVIEW_COLUMN_COUNT; i += 1) {
    const v = cells2[i];
    out[i] = v === void 0 || v === null ? "" : String(v);
  }
  return out;
}
function boundRidOf(contour) {
  const rid = String(contour?.partRowId ?? "").trim();
  return rid || null;
}
function bindRowsToContours(input) {
  const allRows = (Array.isArray(input.rows) ? input.rows : []).filter(Boolean);
  const contours2 = Array.isArray(input.contours) ? input.contours : [];
  const preserveBound = input.preserveBound !== false;
  const rowParts = mergePartRows(allRows);
  const keptRows = [];
  const keptBoxes = [];
  const keptRids = [];
  const skippedRids = [];
  for (const part of rowParts) {
    if (!hasUsableBox(part.row)) {
      for (const r of part.rows) if (r.rid) skippedRids.push(String(r.rid));
      continue;
    }
    keptRows.push(cellsOf(part.row));
    keptBoxes.push(part.row.box);
    keptRids.push(String(part.partKey || ""));
  }
  const protectedIds = /* @__PURE__ */ new Set();
  const boundByContour = /* @__PURE__ */ new Map();
  for (const contour of contours2) {
    const raw = boundRidOf(contour);
    const rid = raw && findPart(rowParts, raw) ? raw : null;
    if (rid) boundByContour.set(contour.id, rid);
    if (contour.locked || preserveBound && rid) {
      protectedIds.add(contour.id);
    }
  }
  const emptyResult = {
    contours: contours2,
    pairs: [],
    preserved: [...boundByContour.entries()].map(([contourId, rid]) => ({ contourId, rid, how: "nearest" })),
    lockedSkipped: [],
    unpairedContourIds: contours2.map((c) => c.id),
    skippedRids,
    stats: {
      rows: allRows.length,
      parts: rowParts.length,
      withBox: keptRows.length,
      paired: 0,
      preserved: boundByContour.size,
      locked: 0
    }
  };
  if (!keptRows.length || !contours2.length) return emptyResult;
  const parts = rowsToParts({
    rows: keptRows,
    boxes: keptBoxes,
    rowIds: keptRids,
    unit: ROW_UNIT
  });
  const fill = buildFillRows({
    jobId: "",
    parts,
    contours: contours2,
    imageW: input.imageWidth,
    imageH: input.imageHeight,
    // 被保护的轮廓 → checked=false → applyItemsOf 里被过滤 → 完全不写补丁
    lockedIds: protectedIds
  });
  const items = applyItemsOf(fill.rows, ROW_UNIT);
  const patched = applyPatchItems([{ id: "", contours: contours2 }], items)[0].contours;
  const patchByContour = new Map(items.map((it) => [it.contourId, it.patch]));
  const pairs = [];
  const preserved = [];
  const lockedSkipped = [];
  for (const row of fill.rows) {
    if (!row.contourId) continue;
    const rid = String(row.rowId || "").trim();
    if (!rid) continue;
    const patch = patchByContour.get(row.contourId);
    if (patch && String(patch.partRowId || "") === rid) {
      pairs.push({ contourId: row.contourId, rid, how: row.how });
      continue;
    }
    const existing = boundByContour.get(row.contourId);
    if (existing) {
      preserved.push({ contourId: row.contourId, rid: existing, how: row.how });
    } else {
      lockedSkipped.push({ contourId: row.contourId, rid, how: row.how });
    }
  }
  const touched = new Set([...pairs, ...preserved, ...lockedSkipped].map((x) => x.contourId));
  for (const [contourId, rid] of boundByContour) {
    if (!touched.has(contourId)) preserved.push({ contourId, rid, how: "nearest" });
  }
  return {
    contours: patched,
    pairs,
    preserved,
    lockedSkipped,
    unpairedContourIds: fill.unpaired.filter((id) => !boundByContour.has(id)),
    skippedRids,
    stats: {
      rows: allRows.length,
      parts: rowParts.length,
      withBox: keptRows.length,
      paired: pairs.length,
      preserved: preserved.length,
      locked: lockedSkipped.length
    }
  };
}
function bindingStateOf(contour, rows) {
  const rid = boundRidOf(contour);
  if (!rid) return { state: "unbound", row: null, part: null, borrowed: false, suggestion: null };
  const parts = mergePartRows(Array.isArray(rows) ? rows : []);
  const part = findPart(parts, rid);
  return part ? { state: "ok", row: part.row, part, borrowed: !!part.row.boxBorrowed, suggestion: null } : { state: "stale", row: null, part: null, borrowed: false, suggestion: rebindCandidateOf(parts, contour ?? {}) };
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

// scripts/assert-box-borrowed.ts
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) {
    pass += 1;
    return;
  }
  fail += 1;
  console.log(`  \u2717 ${n}${extra === void 0 ? "" : "  " + JSON.stringify(extra)}`);
};
var cells = (name, sub, size, qty = "1") => ["\u677F\u6750", name, sub, size, qty, "", "", "", "", "", "", ""];
var BOX_A = [0.1, 0.1, 0.2, 0.2];
var BOX_B = [0.6, 0.1, 0.7, 0.2];
var AI = (rid, name, box = BOX_A) => ({ rid, c: cells(name, "\u4FA7\u677F", "60*40"), box });
var COPY = (rid, of, name, size = "60*40", box = BOX_A) => ({ rid, c: cells(name, "\u4FA7\u677F", size), box, splitOf: of });
var withParts = (rows) => {
  const m = rowPartsOf(rows);
  return rows.map((r) => {
    const info = m.get(r.rid);
    return {
      ...r,
      ...info.partKey !== r.rid ? { partKey: info.partKey, ...info.inferred ? { partInferred: true } : {} } : {},
      ...info.boxBorrowed ? { boxBorrowed: true } : {}
    };
  });
};
var square = (id, x0, y0, x1, y1) => ({ id, points: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }] });
var C_A = square("cA", 80, 80, 220, 220);
var C_B = square("cB", 580, 80, 720, 220);
var bind = (rows, contours2 = [C_A, C_B]) => bindRowsToContours({ rows, contours: contours2, imageWidth: 1e3, imageHeight: 1e3 });
var ridOf = (res, cid) => String(res.contours.find((c) => c.id === cid)?.partRowId ?? "");
{
  const m = rowPartsOf([AI("r0", "A"), COPY("r-1-c", "r0", "A", "80*40")]);
  ok("A1 \u6539\u5C3A\u5BF8\u6210\u72EC\u7ACB\u96F6\u4EF6\u7684\u590D\u5236\u884C \u2192 \u501F\u6846", m.get("r-1-c")?.boxBorrowed === true && m.get("r-1-c")?.partKey === "r-1-c");
  ok("A2 \u539F\u884C\u4E0D\u7B97\u501F", m.get("r0")?.boxBorrowed === false);
  const same = rowPartsOf([AI("r0", "A"), COPY("r-1-c", "r0", "A")]);
  ok("A3 \u6CA1\u6539\u5185\u5BB9\uFF08\u5408\u4EF6\uFF09\u2192 \u4E0D\u7B97\u501F", same.get("r-1-c")?.boxBorrowed === false && same.get("r-1-c")?.partKey === "r0");
  const above = rowPartsOf([COPY("r-1-c", "r0", "B"), AI("r0", "A")]);
  ok("A4 \u2605\u590D\u5236\u884C\u6392\u5728\u539F\u884C\u4E0A\u65B9 \u2192 \u4ECD\u662F\u590D\u5236\u884C\u501F\uFF08\u4E0E\u884C\u5E8F\u65E0\u5173\uFF09", above.get("r-1-c")?.boxBorrowed === true && above.get("r0")?.boxBorrowed === false);
  const twoAi = rowPartsOf([AI("r0", "A"), AI("r1", "B")]);
  ok("A5 \u4E24\u6761\u8BC6\u522B\u884C\u540C\u6846 \u2192 \u90FD\u4E0D\u7B97\u501F\uFF08\u4E0D\u731C\uFF0C\u4EA4\u7ED9\u7B97\u6CD5\uFF09", !twoAi.get("r0")?.boxBorrowed && !twoAi.get("r1")?.boxBorrowed);
  const own = rowPartsOf([AI("r0", "A"), COPY("r-1-c", "r0", "B", "60*40", BOX_B)]);
  ok("A6 \u590D\u5236\u884C\u6846\u88AB\u6539\u5230\u522B\u5904\uFF08\u4E0D\u518D\u91CD\u590D\uFF09\u2192 \u4E0D\u7B97\u501F", own.get("r-1-c")?.boxBorrowed === false);
  const onlyUser = rowPartsOf([{ rid: "r-1-a", c: cells("A", "\u4FA7\u677F", "60*40"), box: BOX_A }, { rid: "r-1-b", c: cells("B", "\u4FA7\u677F", "60*40"), box: BOX_A }]);
  ok("A7 \u5168\u662F\u7528\u6237\u884C \u2192 \u7B2C\u4E00\u6761\u662F\u4E3B\u4EBA\uFF0C\u7B2C\u4E8C\u6761\u501F", onlyUser.get("r-1-a")?.boxBorrowed === false && onlyUser.get("r-1-b")?.boxBorrowed === true);
}
{
  const parts = mergePartRows(withParts([AI("r0", "A"), COPY("r-1-c", "r0", "A", "80*40")]));
  const copy = parts.find((p) => p.partKey === "r-1-c");
  ok("B1 \u72EC\u7ACB\u590D\u5236\u884C\u7684\u4EE3\u8868\u884C\u5E26 boxBorrowed", copy?.row.boxBorrowed === true);
  ok("B2 box \u672C\u8EAB\u4FDD\u7559\uFF08\u70B9\u884C\u7167\u6837\u4EAE\u6846\uFF09", Array.isArray(copy?.row.box));
  ok("B3 \u539F\u884C\u4EE3\u8868\u884C\u4E0D\u5E26", !parts.find((p) => p.partKey === "r0")?.row.boxBorrowed);
}
{
  const res = bind(withParts([COPY("r-1-c", "r0", "B"), AI("r0", "A")]));
  ok("C1 \u2605\u539F\u884C\u7ED1\u5728 cA \u4E0A\uFF08\u4E0D\u518D\u88AB\u590D\u5236\u884C\u62A2\uFF09", ridOf(res, "cA") === "r0", ridOf(res, "cA"));
  ok("C2 \u590D\u5236\u884C\u4E0D\u53C2\u4E0E\u914D\u5BF9 \u2192 \u8FDB skippedRids", res.skippedRids.includes("r-1-c"));
  ok("C3 \u590D\u5236\u884C\u6CA1\u6709\u53BB\u62A2\u90BB\u5C45 cB", ridOf(res, "cB") === "", ridOf(res, "cB"));
  const merged = bind(withParts([AI("r0", "A", BOX_A), COPY("r-1-c", "r0", "A")]));
  ok("C4 \u5408\u4EF6\u7684\u590D\u5236\u884C\u4E0D\u53D7\u5F71\u54CD\uFF1A\u7ED1\u96F6\u4EF6 r0\u3001\u4E0D\u8FDB skipped", ridOf(merged, "cA") === "r0" && !merged.skippedRids.includes("r-1-c"));
  const normal = bind(withParts([AI("r0", "A", BOX_A), AI("r1", "B", BOX_B)]));
  ok("C5 \u666E\u901A\u4E24\u884C\u7167\u5E38\u5404\u7ED1\u5404\u7684", ridOf(normal, "cA") === "r0" && ridOf(normal, "cB") === "r1");
}
{
  const rows = withParts([AI("r0", "A"), COPY("r-1-c", "r0", "B")]);
  const wrong = bindingStateOf({ partRowId: "r-1-c" }, rows);
  ok("D1 \u7ED1\u5728\u501F\u6846\u590D\u5236\u884C\u4E0A \u2192 borrowed=true\u3001\u72B6\u6001\u4ECD ok\uFF08\u4E0D\u81EA\u52A8\u89E3\u7ED1\uFF09", wrong.state === "ok" && wrong.borrowed === true);
  ok("D2 \u7ED1\u539F\u884C \u2192 borrowed=false", bindingStateOf({ partRowId: "r0" }, rows).borrowed === false);
  ok("D3 \u672A\u7ED1 / \u5931\u6548 \u2192 borrowed=false", !bindingStateOf({}, rows).borrowed && !bindingStateOf({ partRowId: "x" }, rows).borrowed);
  const pre = [{ ...C_A, partRowId: "r-1-c" }, C_B];
  const rerun = bind(rows, pre);
  ok("D4 \u91CD\u8DD1\u4E0D\u81EA\u52A8\u6539\u7ED1\uFF08\u53EA\u63D0\u793A\uFF09", ridOf(rerun, "cA") === "r-1-c");
}
console.log(`[\u501F\u6765\u7684\u6587\u5B57\u6846] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
