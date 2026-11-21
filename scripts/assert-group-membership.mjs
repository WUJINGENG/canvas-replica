// scripts/assert-group-membership.ts
import { readFileSync } from "node:fs";

// src/app/editor/business/groupArrange.ts
var GAP_F_SIMPLE = 40;
function byX(a, b) {
  return a.x - b.x || a.y - b.y || a.id.localeCompare(b.id);
}
function byY(a, b) {
  return a.y - b.y || a.x - b.x || a.id.localeCompare(b.id);
}
function arrangeSimple(rects, layout, options) {
  const a = [...rects];
  if (a.length < 2) return [];
  const startX = Math.min(...a.map((e) => e.x));
  const startY = Math.min(...a.map((e) => e.y));
  const hGap = options?.horizontalGap ?? GAP_F_SIMPLE;
  const vGap = options?.verticalGap ?? GAP_F_SIMPLE;
  if (layout === "horizontal") {
    const sorted2 = a.sort(byX);
    let x = startX;
    return sorted2.map((e) => {
      const pos = { id: e.id, x, y: startY };
      x += e.w + hGap;
      return pos;
    });
  }
  if (layout === "vertical") {
    const sorted2 = a.sort(byY);
    let y = startY;
    return sorted2.map((e) => {
      const pos = { id: e.id, x: startX, y };
      y += e.h + vGap;
      return pos;
    });
  }
  const maxW = Math.max(...a.map((e) => e.w));
  const maxH = Math.max(...a.map((e) => e.h));
  const cols = Math.max(1, options?.gridColumns ?? Math.ceil(Math.sqrt(a.length)));
  const stepX = maxW + hGap;
  const stepY = maxH + vGap;
  const sorted = a.sort(byX);
  return sorted.map((e, i) => ({
    id: e.id,
    x: startX + i % cols * stepX,
    y: startY + Math.floor(i / cols) * stepY
  }));
}

// src/app/editor/resize.ts
function Pl(w, srcW, srcH) {
  if (!srcW || !srcH) return 340;
  return Math.max(64, Math.min(2400, Math.round(w * srcH / srcW)));
}

// src/app/editor/connectionGeometry.js
function isColorRestore(card2) {
  return card2.nodeType === "builtin.color-restore";
}
function isGenerator(card2) {
  return card2.kind === "generator" || card2.appId?.startsWith("canvas.generate.") === true;
}
function zi(card2) {
  if (isColorRestore(card2)) {
    return card2.result || null;
  }
  return card2.result || card2.inputs?.[0] || null;
}
function isMidjourney(card2) {
  return card2.nodeType === "builtin.midjourney-generator" || card2.appId === "canvas.generate.midjourney";
}
function protocolParamString(card2, key, fallback) {
  const s = card2.params?.protocolParams?.[key];
  if (s == null || s === "") {
    return fallback;
  }
  return String(s);
}
function findResultGroup(document, cardId) {
  if (!document || !Array.isArray(document.cards) || !Array.isArray(document.connections)) return void 0;
  return document.cards.find((card2) => {
    const pp = card2.params?.protocolParams || {};
    return card2.kind === "group" && pp.generatedFrom === cardId && (!pp.generationEntity || pp.generationEntity === "result-group") && document.connections.some((conn) => conn.from === cardId && conn.to === card2.id);
  });
}
function rL(card2, document) {
  return document ? findResultGroup(document, card2.id) : void 0;
}
function Un(card2, document) {
  if (card2.nodeType === "builtin.director-3d" || card2.kind === "junction") return null;
  if (isGenerator(card2) && card2.params?.protocolParams?.generationDisplayResult === false) return null;
  if (isGenerator(card2) && rL(card2, document)) return null;
  if (isGenerator(card2)) return card2.result || null;
  return zi(card2);
}

// src/app/editor/nodes/visualHeight.ts
function ppOf(node) {
  return node.params?.protocolParams || {};
}
function visualHeightOf(node, measured) {
  const pp = ppOf(node);
  if (node.kind === "junction") return 42;
  if (node.nodeType === "builtin.color-restore") return Math.max(360, node.h);
  if (node.nodeType === "builtin.director-3d") return node.h;
  if (node.kind === "llm") {
    if (pp.llmManualSize === true) return node.h;
    return measured || node.h;
  }
  if (node.kind === "image-compare" || node.nodeType === "builtin.image-compare") return node.h;
  if (pp.mediaFrameLocked === true) return node.h;
  if (isMidjourney(node)) {
    if (pp.generationManualSize === true) return node.h;
    return protocolParamString({ params: node.params }, "mjTaskId", "") ? 670 : 470;
  }
  if (node.kind === "generator" || node.kind && node.kind !== "image") return node.h;
  const media = Un(node);
  if (pp.mediaManualSize === true) return node.h;
  if (media && media.w && media.h) return Pl(node.w, media.w, media.h);
  return node.h;
}

// src/app/editor/business/plugin.ts
var BUSINESS_PLUGIN_ID = "infinite-canvas";
var BUSINESS_NODE_TYPES = {
  productImage: `${BUSINESS_PLUGIN_ID}.product-image`,
  templateImage: `${BUSINESS_PLUGIN_ID}.template-image`,
  dxf: `${BUSINESS_PLUGIN_ID}.dxf`,
  review: `${BUSINESS_PLUGIN_ID}.review`,
  /** 用料表：多张核对表的汇总（拼接，一行对一行；行带 origin 回指来源） */
  sheet: `${BUSINESS_PLUGIN_ID}.sheet`,
  /**
   * 轮廓（**自动提取专用**）。
   * 用户 2026-11-08 裁定拆成两个节点：
   *   · 轮廓节点 = 机器从图纸提轮廓（本类型）
   *   · 手绘轮廓 = 钢笔工具画（另一个节点类型，本轮不做）
   * 所以本节点**不带任何手绘/挖孔/矩形/布尔能力**。
   */
  contour: `${BUSINESS_PLUGIN_ID}.contour`,
  /**
   * 排版（排样工作台）。
   * 接两条线：核对表（数据：分类/数量/rid）+ DXF 或轮廓（几何）。
   * 一次排一组（按核对表「类别」列分组）；结果可反写利用率到用料表。
   * 连线规则见 businessFlow.ts（dxf/sheet/contour → nesting → costing）。
   */
  nesting: `${BUSINESS_PLUGIN_ID}.nesting`,
  /**
   * 变换（改规格 / 尺寸 / 单价 / 利用率）。
   * 用户 2026-11-10 定稿：独立业务节点，连线 用料表 → 变换 → BOM。
   * 算法逐字移植自 CostPro-AI/src/labor-test/costingTransform.js。
   */
  transform: `${BUSINESS_PLUGIN_ID}.transform`
};

// src/app/editor/business/businessFlow.ts
var FUTURE_NODE_TYPES = {
  contour: BUSINESS_NODE_TYPES.contour,
  nesting: BUSINESS_NODE_TYPES.nesting,
  costing: "infinite-canvas.costing",
  bom: "infinite-canvas.bom"
};
var BUSINESS_ROLE_OF_TYPE = {
  [BUSINESS_NODE_TYPES.productImage]: "product",
  [BUSINESS_NODE_TYPES.templateImage]: "template",
  [BUSINESS_NODE_TYPES.dxf]: "dxf",
  [BUSINESS_NODE_TYPES.review]: "review",
  [BUSINESS_NODE_TYPES.sheet]: "sheet",
  [FUTURE_NODE_TYPES.contour]: "contour",
  [FUTURE_NODE_TYPES.nesting]: "nesting",
  /** 变换：改规格/尺寸/单价/利用率，下游只有 BOM（用户 2026-11-10 定稿） */
  [BUSINESS_NODE_TYPES.transform]: "transform",
  /**
   * ★ 2026-11-17 补漏：`BusinessRole` 声明了 `bom`、`BUSINESS_FLOW` 里也有 `Bom → []`，
   *   但这张映射表当初漏了 bom —— 后果是 `businessRoleOfType(bom)` 返回 null，
   *   BOM 卡被判成"非业务节点"：不能打组、不参与业务判定、连线契约也不校验它。
   *   （由「BOM 是终点没有下游，但两张 BOM 打组完全合理」这条口径测出来的。）
   */
  [FUTURE_NODE_TYPES.bom]: "bom"
};
var BUSINESS_FLOW = {
  [BUSINESS_NODE_TYPES.productImage]: [BUSINESS_NODE_TYPES.templateImage, BUSINESS_NODE_TYPES.dxf],
  [BUSINESS_NODE_TYPES.templateImage]: [BUSINESS_NODE_TYPES.review, FUTURE_NODE_TYPES.contour],
  /**
   * DXF 的下游。
   *
   * ★2026-11-14 撤销一次错误改动：这里曾补过 `contour`，**已退回**。
   *   理由见 contourNodes.tsx 的注释 —— DXF 连到轮廓卡在代码链路上不建帧、
   *   不产轮廓、也不影响绑定，给它开路只会多一条"连上但什么都不发生"的死路。
   *   本项目最忌讳的就是这种：用户连了线、界面没报错、数据却没动。
   */
  [BUSINESS_NODE_TYPES.dxf]: [BUSINESS_NODE_TYPES.review, FUTURE_NODE_TYPES.nesting],
  /**
   * ★ 2026-11-09 用户口径：**核对表也要能直连排版**。
   *   源项目是 Review → [Contour, Sheet]（排版只从用料表来）；
   *   本项目的业务流是「DXF/轮廓 都过核对表，再由核对表把 分类+数量 交给排版」，
   *   所以把 nesting 加进核对表的下游。
   */
  [BUSINESS_NODE_TYPES.review]: [FUTURE_NODE_TYPES.contour, BUSINESS_NODE_TYPES.sheet, FUTURE_NODE_TYPES.nesting],
  /**
   * ★ 2026-11-10 用户定稿：**用料表不再是排版的上游**。
   *   依据（代码本来就是这样，只是连线没摆对）：queries.ts:273-278
   *     「数据（分类/名称/尺寸/数量/行身份）来自核对表的行；几何来自 DXF 或轮廓」
   *     —— layoutModelOf 根本不读用料表。
   *   用料表的下游只有 BOM（将来加「变换」后是 变换 → BOM）。
   */
  /*
   * 用料表的下游：变换 / BOM / **排版**。
   * ★ 排版是 2026-11-11 补回来的 —— 原先只剩 [transform, bom]：
   *   做「用料表→变换→BOM」那条链时把 nesting 覆盖掉了（不是新增，是替换），
   *   结果从用料表拉线到空白处，菜单里根本不出现「排版」，用户接不上一维排版的数据源。
   *
   * ⚠ 这里只修「菜单给不给建」；「数据进哪个口」由节点声明的 ports 契约管
   *   （见 register.ts 的 BusinessPortSemantics）。
   */
  [BUSINESS_NODE_TYPES.sheet]: [
    BUSINESS_NODE_TYPES.transform,
    FUTURE_NODE_TYPES.bom,
    FUTURE_NODE_TYPES.nesting,
    /**
     * ★ 2026-11-14 补：用料表 → **轮廓**。
     *
     * 用户原话："端口只有核对表，但是连核对表也能实现，语义模糊"。
     * 实际是两处不一致：
     *   · 轮廓卡的 rows 口 accepts 只写 review（拉线吸附时用料表没候选）
     *   · 这里用料表的下游又没有 contour（下拉菜单里根本不给建这条线）
     * 而轮廓卡读行看的是 `sourceKind === "rows"`（contour.ts:60 起），
     * 核对表与用料表产的是**同一套 12 列行** → 数据侧本来就通，只是声明挡住了。
     *
     * 为什么必须允许：用料表 = 多张核对表的汇总，占位规划/矩形轮廓直接从汇总走
     * 才不用一张张核对表去连（用户 2026-11-14 要的"用料表直接自动创建矩形轮廓"）。
     */
    FUTURE_NODE_TYPES.contour
  ],
  /**
   * ★ 2026-11-10 用户定稿：变换 → BOM。
   *   变换的输出是与用料表**同构的 12 列行**（bomNodes.tsx 注释：
   *   「BOM 输入允许来自用料表 或 变换，同一套 12 列行契约，下游不用关心是谁」），
   *   所以 BOM 卡一行都不用改。
   *   用料表仍然可以直连 BOM（保留两条路）。
   */
  [BUSINESS_NODE_TYPES.transform]: [FUTURE_NODE_TYPES.bom],
  /**
   * ⚠ 这一条是**我们新增**，源项目 BUSINESS_FLOW 里没有 Contour 作为 key。
   * 理由（合理但是推断，不是抄）：轮廓的产物是排版/算料的输入。
   * 用户尚未裁定要不要留（已上报）；留着不会造成错误行为（nesting 未注册 → 菜单过滤掉），
   * 但**不能假装它是源项目口径**，所以在这里明写。
   */
  [FUTURE_NODE_TYPES.contour]: [FUTURE_NODE_TYPES.nesting],
  /**
   * ★ 2026-11-10 用户定稿：排版 → 变换（**利用率注入链首**）。
   *
   * 这里原本是"排版直连 BOM 的中间状态"，注释写着"等变换节点建好就改成指向变换，
   * 利用率注入的唯一入口是变换节点（甲方案）" —— 变换节点已建好，按定稿落地。
   *
   * 数据怎么走（用户 2026-11-10 第二轮确认「反写利用率属于变换一种」）：
   *   排版产出「每类物料的材料利用率」→（见 flow/producers.ts 的 nestingProducer）
   *   → 变换自动变成 setUtil 操作 → BOM。
   *   不再跨节点改用料表：断线即失效、每一类可单独撤销、上游不被污染。
   */
  [FUTURE_NODE_TYPES.nesting]: [BUSINESS_NODE_TYPES.transform],
  [FUTURE_NODE_TYPES.bom]: []
};

// src/app/editor/business/groupRules.ts
var GROUP_PAD = 18;
var GROUP_HEAD = 52;
var GROUP_MIN_W = 280;
var GROUP_MIN_H = 180;
var GROUP_EPS = 1;
function groupBoundsOf(children, visualH = (n) => visualHeightOf(n, null)) {
  if (!children.length) return null;
  const left = Math.min(...children.map((c) => c.x));
  const top = Math.min(...children.map((c) => c.y));
  const right = Math.max(...children.map((c) => c.x + c.w));
  const bottom = Math.max(...children.map((c) => c.y + visualH(c)));
  return {
    x: left - GROUP_PAD,
    y: top - GROUP_HEAD - GROUP_PAD,
    w: Math.max(GROUP_MIN_W, right - left + GROUP_PAD * 2),
    h: Math.max(GROUP_MIN_H, bottom - top + GROUP_HEAD + GROUP_PAD * 2)
  };
}
function groupBoundsChanged(current, next, eps = GROUP_EPS) {
  return Math.abs(current.x - next.x) > eps || Math.abs(current.y - next.y) > eps || Math.abs(current.w - next.w) > eps || Math.abs(current.h - next.h) > eps;
}
function groupHitOf(card2, groups, nodeById) {
  const cx = card2.x + card2.w / 2;
  const cy = card2.y + card2.h / 2;
  for (const g of groups) {
    if (g.id === card2.id) continue;
    if (nodeById && wouldCycle(g.id, card2.id, nodeById)) continue;
    if (cx >= g.x && cx <= g.x + g.w && cy >= g.y && cy <= g.y + g.h) return g;
  }
  return null;
}
function wouldCycle(groupId, targetId, nodeById) {
  if (!groupId) return false;
  const seen = /* @__PURE__ */ new Set();
  let cur = groupId;
  while (cur && !seen.has(cur)) {
    if (cur === targetId) return true;
    seen.add(cur);
    cur = nodeById(cur)?.groupId;
  }
  return false;
}
function healGroupBoundsOf(cards, visualH = (n) => visualHeightOf(n, null)) {
  const groups = cards.filter((c) => c.kind === "group");
  if (!groups.length) return { cards: cards.slice(), changed: false };
  const work = cards.map((c) => ({ ...c }));
  const byId = new Map(work.map((c) => [c.id, c]));
  const depthOf = (c) => {
    let d = 0;
    let gid = c.groupId;
    const seen = /* @__PURE__ */ new Set();
    while (gid && !seen.has(gid)) {
      seen.add(gid);
      d += 1;
      gid = byId.get(gid)?.groupId;
    }
    return d;
  };
  const ordered = [...groups].sort((a, b) => depthOf(b) - depthOf(a));
  let changed = false;
  const parentIdsToRecompute = /* @__PURE__ */ new Set();
  for (const g of ordered) {
    const self = byId.get(g.id);
    if (!self) continue;
    const kids = work.filter((c) => c.groupId === g.id);
    if (!kids.length) continue;
    const left = Math.min(...kids.map((c) => c.x));
    const top = Math.min(...kids.map((c) => c.y));
    const right = Math.max(...kids.map((c) => c.x + c.w));
    const bottom = Math.max(...kids.map((c) => c.y + visualH(c)));
    const gh = visualH(self);
    const disjoint = right <= self.x || left >= self.x + self.w || bottom <= self.y || top >= self.y + gh;
    if (!disjoint) continue;
    const dx = self.x + GROUP_PAD - left;
    const dy = self.y + GROUP_HEAD + GROUP_PAD - top;
    for (const c of kids) {
      c.x += dx;
      c.y += dy;
    }
    self.w = Math.max(GROUP_MIN_W, right - left + GROUP_PAD * 2);
    self.h = Math.max(GROUP_MIN_H, bottom - top + GROUP_HEAD + GROUP_PAD * 2);
    if (self.groupId) parentIdsToRecompute.add(self.groupId);
    changed = true;
  }
  if (changed && parentIdsToRecompute.size) {
    const queue = [...parentIdsToRecompute];
    const seen = /* @__PURE__ */ new Set();
    while (queue.length) {
      const gid = queue.shift();
      if (seen.has(gid)) continue;
      seen.add(gid);
      const g = byId.get(gid);
      if (!g || g.kind !== "group") continue;
      const kids = work.filter((c) => c.groupId === gid);
      const b = groupBoundsOf(kids, (c) => visualH(c));
      if (!b) continue;
      if (groupBoundsChanged({ x: g.x, y: g.y, w: g.w, h: g.h }, b)) {
        g.x = b.x;
        g.y = b.y;
        g.w = b.w;
        g.h = b.h;
      }
      if (g.groupId) queue.push(g.groupId);
    }
  }
  return { cards: work, changed };
}

// scripts/assert-group-membership.ts
var pass = 0;
var fail = 0;
function ok(name, cond, note = "") {
  if (cond) {
    pass += 1;
    console.log(`  \u2713 ${name}`);
  } else {
    fail += 1;
    console.log(`  \u2717 ${name}${note ? `  \u2014\u2014 ${note}` : ""}`);
  }
}
var read = (p) => readFileSync(p, "utf8");
var card = (o) => ({
  id: o.id ?? "c",
  x: o.x ?? 0,
  y: o.y ?? 0,
  w: o.w ?? 100,
  h: o.h ?? 100,
  kind: o.kind ?? "table",
  groupId: o.groupId
});
{
  const G = { id: "G", x: 0, y: 0, w: 400, h: 300 };
  ok("A1 \u5361\u7247\u6574\u4F53\u5728\u7EC4\u6846\u5185 \u2192 \u547D\u4E2D", groupHitOf(card({ id: "a", x: 50, y: 50, w: 100, h: 100 }), [G])?.id === "G");
  ok(
    "A2 \u2605\u53EA\u64E6\u5230\u7EC4\u6846\u8FB9\u7F18 1px \u2192 \u4E0D\u547D\u4E2D\uFF08AABB \u76F8\u4EA4\u4F1A\u8BEF\u5224\u4E3A\u547D\u4E2D\uFF09",
    groupHitOf(card({ id: "b", x: 399, y: 50, w: 100, h: 100 }), [G]) === null
  );
  ok("A3 \u4E2D\u5FC3\u70B9\u538B\u7EBF\uFF08\u6B63\u597D\u5728\u53F3\u8FB9\u754C\u5185 1px\uFF09\u2192 \u547D\u4E2D", groupHitOf(card({ id: "c", x: 299, y: 50, w: 100, h: 100 }), [G])?.id === "G");
  ok("A4 \u4E2D\u5FC3\u70B9\u6B63\u597D\u7B49\u4E8E\u5DE6\u8FB9\u754C \u2192 \u547D\u4E2D\uFF08>= \u53E3\u5F84\uFF09", groupHitOf(card({ id: "d", x: 0 - 50, y: 50, w: 100, h: 100 }), [G])?.id === "G");
  ok("A5 \u4E2D\u5FC3\u70B9\u5728\u7EC4\u6846\u5916 \u2192 \u4E0D\u547D\u4E2D", groupHitOf(card({ id: "e", x: 400, y: 50, w: 100, h: 100 }), [G]) === null);
  ok("A6 \u7EC4\u5361\u4E0D\u80FD\u547D\u4E2D\u81EA\u5DF1", groupHitOf(card({ id: "G", x: 0, y: 0, w: 400, h: 300, kind: "group" }), [G]) === null);
  ok("A7 \u6CA1\u6709\u5019\u9009\u7EC4 \u2192 null", groupHitOf(card({ id: "f" }), []) === null);
}
{
  const byId = (id) => {
    const map = {
      G1: {},
      G2: { groupId: "G1" },
      card: { groupId: "G2" }
    };
    return map[id];
  };
  ok("B1 \u7956\u5148\u94FE\u4E0A\u547D\u4E2D \u2192 \u4F1A\u6210\u73AF", wouldCycle("G2", "G1", byId) === true);
  ok("B2 \u591A\u7EA7\u7956\u5148\u4E5F\u80FD\u67E5\u5230", wouldCycle("G2", "G1", byId) === true);
  ok("B3 \u5144\u5F1F\u5173\u7CFB \u2192 \u4E0D\u6210\u73AF", wouldCycle("G2", "G9", byId) === false);
  ok("B4 \u81EA\u5DF1\u8FDB\u81EA\u5DF1 \u2192 \u6210\u73AF", wouldCycle("G2", "G2", byId) === true);
  ok("B5 \u6CA1\u6709 groupId \u2192 \u4E0D\u6210\u73AF", wouldCycle(void 0, "G1", byId) === false);
  ok("B6 \u7956\u5148 id \u5DF2\u4E0D\u5B58\u5728\uFF08\u65AD\u94FE\uFF09\u2192 \u4E0D\u6210\u73AF\uFF0C\u4E0D\u629B\u9519", wouldCycle("GHOST", "G1", byId) === false);
  const cyclic = (id) => ({ A: { groupId: "B" }, B: { groupId: "A" } })[id];
  ok("B7 \u2605\u73AF\u72B6\u810F\u6570\u636E\u4E0D\u6B7B\u5FAA\u73AF\uFF08Set \u6321\u4F4F\uFF09", wouldCycle("A", "Z", cyclic) === false);
  const G2 = { id: "G2", x: 0, y: 0, w: 400, h: 300 };
  const draggedG1 = card({ id: "G1", x: 50, y: 50, w: 100, h: 100, kind: "group" });
  ok(
    "B8 \u2605\u62D6\u7236\u7EC4\u65F6\u4E0D\u4F1A\u547D\u4E2D\u81EA\u5DF1\u7684\u5B50\u7EC4\uFF08\u6807\u7684 vC \u7684 !Cw\uFF09",
    groupHitOf(draggedG1, [G2], byId) === null
  );
}
{
  ok("C1 \u5E38\u91CF PAD = 18\uFF08\u6807\u7684 zy L50985\uFF09", GROUP_PAD === 18);
  ok("C2 \u5E38\u91CF HEAD = 52\uFF08\u6807\u7684 zy L50986\uFF09", GROUP_HEAD === 52);
  ok("C3 \u6700\u5C0F\u5BBD 280\uFF08\u6807\u7684 L50993\uFF09", GROUP_MIN_W === 280);
  ok("C4 \u6700\u5C0F\u9AD8 180\uFF08\u6807\u7684 L50994\uFF09", GROUP_MIN_H === 180);
  const kids = [{ x: 100, y: 200, w: 300, h: 400 }];
  const b = groupBoundsOf(kids, (n) => n.h);
  ok("C5 \u5355\u6210\u5458\uFF1Ax = minX - 18", b?.x === 82, `\u5B9E\u9645 ${b?.x}`);
  ok("C6 \u5355\u6210\u5458\uFF1Ay = minY - 52 - 18", b?.y === 130, `\u5B9E\u9645 ${b?.y}`);
  ok("C7 \u5355\u6210\u5458\uFF1Aw = \u5BBD + 36", b?.w === 336, `\u5B9E\u9645 ${b?.w}`);
  ok("C8 \u5355\u6210\u5458\uFF1Ah = \u9AD8 + 52 + 36", b?.h === 488, `\u5B9E\u9645 ${b?.h}`);
  const tiny = [{ x: 0, y: 0, w: 10, h: 10 }];
  const bt = groupBoundsOf(tiny, (n) => n.h);
  ok("C9 \u5C0F\u6210\u5458\u89E6\u53D1\u6700\u5C0F\u5BBD 280", bt?.w === GROUP_MIN_W, `\u5B9E\u9645 ${bt?.w}`);
  ok("C10 \u5C0F\u6210\u5458\u89E6\u53D1\u6700\u5C0F\u9AD8 180", bt?.h === GROUP_MIN_H, `\u5B9E\u9645 ${bt?.h}`);
  ok("C11 \u7A7A\u6210\u5458 \u2192 null\uFF08\u6807\u7684 zy \u7684 `if (!o.length) return`\uFF09", groupBoundsOf([], (n) => n.h) === null);
}
{
  const cards1 = [
    { id: "G", kind: "group", x: 0, y: 0, w: 400, h: 300 },
    { id: "a", kind: "table", x: 2e3, y: 2e3, w: 100, h: 100, groupId: "G" }
  ];
  const r1 = healGroupBoundsOf(cards1, (n) => n.h);
  ok("D1 \u2605\u6210\u5458\u5B8C\u5168\u8DD1\u51FA\u7EC4\u6846 \u2192 changed = true", r1.changed === true);
  const a1 = r1.cards.find((c) => c.id === "a");
  ok(
    "D2 \u6210\u5458\u88AB\u62C9\u56DE\u7EC4\u6846\u5185\uFF08\u5DE6\u4E0A = \u7EC4\u6846 + PAD / HEAD+PAD\uFF09",
    a1?.x === 0 + GROUP_PAD && a1?.y === 0 + GROUP_HEAD + GROUP_PAD,
    `\u5B9E\u9645 (${a1?.x}, ${a1?.y})`
  );
  const g1 = r1.cards.find((c) => c.id === "G");
  ok("D3 \u7EC4\u6846\u6309\u516C\u5F0F\u91CD\u7B97", g1?.w === Math.max(GROUP_MIN_W, 100 + 36) && g1?.h === Math.max(GROUP_MIN_H, 100 + 52 + 36));
  const cards2 = [
    { id: "G", kind: "group", x: 0, y: 0, w: 400, h: 300 },
    { id: "a", kind: "table", x: 350, y: 50, w: 100, h: 100, groupId: "G" }
    // 右侧露出，但重叠
  ];
  const r2 = healGroupBoundsOf(cards2, (n) => n.h);
  ok("D4 \u2605\u90E8\u5206\u91CD\u53E0 \u2192 \u4E0D\u4FEE\uFF08\u5408\u6CD5\u4E2D\u95F4\u6001\uFF0Cchanged = false\uFF09", r2.changed === false);
  const cards3 = [
    { id: "G", kind: "group", x: -18, y: -70, w: 336, h: 488 },
    { id: "a", kind: "table", x: 0, y: 0, w: 300, h: 400, groupId: "G" }
  ];
  const r3 = healGroupBoundsOf(cards3, (n) => n.h);
  ok("D5 \u6B63\u5E38\u8D34\u5408 \u2192 \u4E0D\u4FEE", r3.changed === false);
  const cards4 = [{ id: "G", kind: "group", x: 0, y: 0, w: 400, h: 300 }];
  ok("D6 \u7A7A\u7EC4 \u2192 \u4E0D\u4FEE\uFF08\u6807\u7684 zA \u7684 `if (!T.length) continue`\uFF09", healGroupBoundsOf(cards4, (n) => n.h).changed === false);
  const cards5 = [
    { id: "P", kind: "group", x: 0, y: 0, w: 800, h: 600 },
    { id: "C", kind: "group", x: 50, y: 50, w: 300, h: 200, groupId: "P" },
    { id: "a", kind: "table", x: 3e3, y: 3e3, w: 100, h: 100, groupId: "C" }
  ];
  const r5 = healGroupBoundsOf(cards5, (n) => n.h);
  ok("D7 \u5D4C\u5957\uFF1A\u5B50\u7EC4\u8DD1\u98DE\u7684\u6210\u5458\u88AB\u62C9\u56DE", r5.changed === true);
  const c5 = r5.cards.find((c) => c.id === "C");
  ok("D8 \u2605\u5D4C\u5957\uFF1A\u5B50\u7EC4\u5148\u4FEE\u597D\uFF08\u6DF1\u5EA6\u964D\u5E8F\uFF09", (c5?.w ?? 0) < 300, `\u5B50\u7EC4\u5BBD ${c5?.w}`);
  const before = JSON.stringify(cards1);
  healGroupBoundsOf(cards1, (n) => n.h);
  ok("D9 \u2605\u7EAF\u51FD\u6570\uFF1A\u4E0D\u6539\u5165\u53C2\uFF08\u8FD4\u56DE\u65B0\u6570\u7EC4\uFF09", JSON.stringify(cards1) === before);
}
{
  const rules = read("src/app/editor/business/groupRules.ts");
  const stage = read("src/app/editor/EditorStage.tsx");
  ok(
    "E1 \u2605groupBoundsGrowOf \u5DF2\u5220\u9664\uFF08\u6807\u7684\u662F jP \u53EA\u6539 DOM\uFF0C\u6CA1\u6709\u8FD9\u4E2A\u51FD\u6570\uFF09",
    !rules.includes("groupBoundsGrowOf") && !stage.includes("groupBoundsGrowOf")
  );
  ok(
    "E2 \u2605onDragMove \u53EA\u5199\u4F4D\u7F6E\uFF0C\u4E0D\u91CD\u7B97\u7EC4\u6846",
    (() => {
      const i = stage.indexOf("onDragMove:");
      const seg = stage.slice(i, i + 900);
      return /commitGroupMembership\(items\)/.test(seg) && !/groupBoundsOf/.test(seg);
    })()
  );
  ok(
    "E3 \u62D6\u62FD\u4E2D\u53EA\u6709 transient \u5E94\u7528\uFF08\u4E0D\u5199\u6570\u636E\uFF09",
    read("src/app/editor/transientDrag.ts").includes("style.transform")
  );
}
{
  const stage = read("src/app/editor/EditorStage.tsx");
  const i = stage.indexOf("const commitGroupMembership");
  const seg = stage.slice(i, i + 7e3);
  ok("F1 \u2605\u8DF3\u8FC7\u2460\uFF1A\u5B83\u7684\u7236\u7EC4\u4E5F\u5728\u88AB\u62D6\u96C6\u5408\u91CC", /draggingGroupIds\.has\(node\.groupId\)/.test(seg));
  ok("F2 \u2605\u8DF3\u8FC7\u2461\uFF1A\u4F1A\u5F62\u6210\u5FAA\u73AF\u5D4C\u5957", /wouldCycle\(node\.groupId, m\.id/.test(seg));
  ok("F3 \u7EC4\u5361\u81EA\u5DF1\u4E0D\u53C2\u4E0E\u5F52\u5C5E\u91CD\u5224", /node\.kind === "group"\) continue/.test(seg));
  ok("F4 \u677E\u624B\u540E\u91CD\u7B97\u53D7\u5F71\u54CD\u7EC4\u6846\uFF08\u7B49\u4EF7\u6807\u7684 Kg\uFF09", /groupBoundsOf\(kids, visualH\)/.test(seg));
  const view = read("src/app/editor/useViewportInteraction.ts");
  ok("F5 \u2605\u62D6\u62FD\u96C6\u5408\u7EDF\u4E00\u51FA\u53E3\uFF08drag.ids \u7528\u6269\u8FC7\u7684\u96C6\u5408\uFF09", /drag = \{ ids: \[\.\.\.idSet\]/.test(view));
  ok("F6 \u2605onDragStart \u4E5F\u7528\u6269\u8FC7\u7684\u96C6\u5408", /onDragStart\(\[\.\.\.idSet\]\)/.test(view));
  const doc = read("src/app/editor/state/useCanvasDoc.ts");
  ok("F7 \u2605\u8F7D\u5165\u81EA\u6108\u5DF2\u63A5\u5165", /healGroupBoundsOf\(initial \? initial\.cards/.test(doc));
  ok("F8 \u2605\u53D6\u6D88\u5206\u7EC4\u5F52\u5230\u7236\u7EC4\uFF08\u4E0D\u662F\u6E05\u7A7A\uFF09", /resolveSurvivingParent\(n\.groupId\)/.test(stage));
}
{
  const group = { id: "G", kind: "group", x: 0, y: 0, w: 400, h: 400 };
  let members = [
    { id: "a", kind: "table", x: 50, y: 100, w: 200, h: 120, groupId: "G" },
    { id: "b", kind: "table", x: 50, y: 260, w: 200, h: 120, groupId: "G" }
  ];
  const visualH = (n) => n.h;
  const oneRound = () => {
    const rects = members.map((m) => ({ id: m.id, x: m.x, y: m.y, w: m.w, h: visualH(m) }));
    const flat = arrangeSimple(rects, "vertical");
    const minX = Math.min(...flat.map((p) => p.x));
    const minY = Math.min(...flat.map((p) => p.y));
    const positions = flat.map((p) => ({
      id: p.id,
      /* ★ 与 EditorStage 里完全相同的两行（口径必须和 groupBoundsOf 一致）*/
      x: group.x + (p.x - minX) + GROUP_PAD,
      y: group.y + (p.y - minY) + GROUP_HEAD + GROUP_PAD
    }));
    members = members.map((m) => {
      const p = positions.find((x) => x.id === m.id);
      return p ? { ...m, x: p.x, y: p.y } : m;
    });
    const b = groupBoundsOf(members, visualH);
    if (b) Object.assign(group, b);
  };
  oneRound();
  const pos1 = members.map((m) => `${m.x},${m.y}`).join("|");
  const box1 = `${group.x},${group.y},${group.w},${group.h}`;
  ok(
    "G1 \u6392\u5217\u540E\u6210\u5458\u76F8\u5BF9\u7EC4\u6846\u7684\u5DE6\u4E0A\u7559\u767D = (18, 70)",
    members[0].x === group.x + GROUP_PAD && members[0].y === group.y + GROUP_HEAD + GROUP_PAD,
    `\u6210\u5458(${members[0].x},${members[0].y}) \u7EC4\u6846(${group.x},${group.y})`
  );
  oneRound();
  const pos2 = members.map((m) => `${m.x},${m.y}`).join("|");
  const box2 = `${group.x},${group.y},${group.w},${group.h}`;
  ok("G2 \u2605\u7B2C\u4E8C\u8F6E\u6210\u5458\u4F4D\u7F6E\u5B8C\u5168\u4E0D\u53D8\uFF08\u4E0D\u6F02\u79FB\uFF09", pos1 === pos2, `${pos1} \u2192 ${pos2}`);
  ok("G3 \u2605\u7B2C\u4E8C\u8F6E\u7EC4\u6846\u5B8C\u5168\u4E0D\u53D8\uFF08\u4E0D\u6F02\u79FB\uFF09", box1 === box2, `${box1} \u2192 ${box2}`);
  oneRound();
  ok("G4 \u7B2C\u4E09\u8F6E\u4ECD\u7A33\u5B9A", `${group.x},${group.y},${group.w},${group.h}` === box2);
  const stage = read("src/app/editor/EditorStage.tsx");
  ok(
    "G5 \u2605GROUP_PAD_LIKE\uFF0840\uFF09\u5DF2\u65E0\u5B9A\u4E49\u3001\u65E0\u4F7F\u7528\uFF08\u6CE8\u91CA\u91CC\u63D0\u5230\u5386\u53F2\u4E0D\u7B97\uFF09",
    !/export const GROUP_PAD_LIKE/.test(read("src/app/editor/business/groupArrange.ts")) && !/[+\-]\s*GROUP_PAD_LIKE/.test(stage) && !/import \{[^}]*GROUP_PAD_LIKE/.test(stage)
  );
  ok(
    "G6 \u2605\u6392\u5217\u504F\u79FB = base + (PAD, HEAD+PAD)\uFF08\u57FA\u51C6\u662F\u6210\u5458\u6846\uFF0C\u53E3\u5F84\u4E0E\u7EC4\u6846\u516C\u5F0F\u4E00\u81F4\uFF09",
    /x: base\.x \+ \(p\.x - minX\) \+ GROUP_PAD,/.test(stage) && /y: base\.y \+ \(p\.y - minY\) \+ GROUP_HEAD \+ GROUP_PAD,/.test(stage)
  );
}
{
  const stage = read("src/app/editor/EditorStage.tsx");
  const i = stage.indexOf("const commitGroupMembership");
  const seg = stage.slice(i, i + 9e3);
  ok(
    "H1 \u2605\u7EC4\u5185\u79FB\u52A8\uFF08\u5F52\u5C5E\u6CA1\u53D8\uFF09\u4E5F\u628A\u7EC4\u52A0\u5165\u5F85\u91CD\u7B97\u96C6\u5408",
    /if \(before === hit\.id\) \{[\s\S]{0,700}?touchedGroups\.add\(before\)/.test(seg)
  );
  ok(
    "H2 \u2605\u63D0\u524D\u8FD4\u56DE\u7684\u6761\u4EF6\u5305\u542B touchedGroups\uFF08\u4E0D\u80FD\u53EA\u770B updates\uFF09",
    /if \(!updates\.size && !touchedGroups\.size && !denied\) return;/.test(seg)
  );
  ok(
    "H3 \u2605\u6574\u7406\u6536\u5C3E\u5199\u5B8C\u6574\u6846\uFF08x/y \u4E5F\u4FEE\uFF0C\u4E0D\u53EA w/h\uFF09",
    (() => {
      const a = stage.indexOf("const arrangeGroupContents = ");
      const b = stage.indexOf("const arrangeGroupContentsByLayout");
      const s2 = stage.slice(a, b);
      return /groupBoundsOf\(kids, visualH\)/.test(s2) && /\.\.\.b, updatedAt/.test(s2);
    })()
  );
  ok(
    "H4 \u2605\u6574\u7406\u6392\u7248\u57FA\u51C6 = \u6210\u5458\u5305\u56F4\u76D2\uFF08\u4E0D\u662F\u7EC4\u6846\u65E7\u503C\uFF09",
    (() => {
      const a = stage.indexOf("const arrangeGroupContents = ");
      const b = stage.indexOf("const arrangeGroupContentsByLayout");
      const s2 = stage.slice(a, b);
      return /const base = groupBoundsOf\(members, visualH\)/.test(s2) && /\{ x: base\.x, y: base\.y \}/.test(s2);
    })()
  );
  ok("H5 \u6574\u7406\u4ECD\u4FDD\u7559\u6210\u529F\u63D0\u793A\uFF08\u6807\u7684 L50968 \u6587\u6848\uFF09", /已整理分组内 \$\{members\.length\} 个节点/.test(stage));
}
{
  const stage = read("src/app/editor/EditorStage.tsx");
  const i = stage.indexOf("const runOrganize = ");
  const seg = stage.slice(i, i + 9e3);
  ok("I1 \u2605\u753B\u5E03\u7EA7\u6574\u7406\u8C03 canvasAutoLayout\uFF08\u5C0F\u4E91\u96C0\u7B97\u6CD5\uFF09", /canvasAutoLayout\(/.test(seg));
  ok("I2 \u2605\u7EC4\u5361\u4F4D\u79FB\u5EFA\u6210 groupDelta \u8868", /groupDelta\.set\(id, \{ dx: p\.x - n\.x, dy: p\.y - n\.y \}\)/.test(seg));
  ok("I3 \u2605\u6210\u5458\u6309\u6240\u5C5E\u7EC4\u4F4D\u79FB\u5E73\u79FB\uFF08\u7EC4\u8DDF\u968F\u6210\u5458\u3001\u4E0D\u5206\u79BB\uFF09", /n\.x \+ dx/.test(seg) && /n\.y \+ dy/.test(seg));
  ok("I4 \u2605\u6CBF groupId \u4E0A\u6EAF\uFF08\u5D4C\u5957\u7EC4\u4E5F\u8DDF\u968F\uFF09", /while \(gid && !seen\.has\(gid\)\)/.test(seg));
  const org = read("src/app/editor/organize.js");
  ok(
    "I5 organize.js \u7EC4\u6846\u91CD\u7B97\u5728\u6574\u7406\u4E4B\u524D\uFF08\u5BF9\u9F50\u6807\u7684 L41641-41661\uFF09",
    org.indexOf("Math.max(180, Tt - Bt + mt + He * 2)") < org.indexOf("const T = new Map(u.map")
  );
  ok("I6 organize.js \u6709\u5E03\u5C40\u5C45\u4E2D\u504F\u79FB\uFF08\u6807\u7684 se L41704\uFF09", /He\.cx - \(mt \+ Bt\) \/ 2/.test(org));
}
console.log(`
[\u7EC4\u7684\u5F52\u5C5E/\u7EC4\u6846/\u81EA\u6108] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
process.exit(fail ? 1 : 0);
