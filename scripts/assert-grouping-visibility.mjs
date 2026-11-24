// scripts/assert-grouping-visibility.ts
import { readFileSync } from "node:fs";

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
function groupDisplayOf(node) {
  const biz = node.params?.business;
  if (!biz || typeof biz !== "object") return {};
  const g = biz.group;
  if (!g || typeof g !== "object") return {};
  const raw = g;
  const out = {};
  if (raw.collapsed === true) out.collapsed = true;
  const es = raw.expandedSize;
  if (es && typeof es === "object") {
    const e = es;
    const nums = [e.x, e.y, e.w, e.h].map((v) => Number(v));
    if (nums.every((v) => Number.isFinite(v))) {
      out.expandedSize = { x: nums[0], y: nums[1], w: nums[2], h: nums[3] };
    }
  }
  if (typeof raw.background === "string" && raw.background) out.background = raw.background;
  return out;
}
function isGroupCollapsed(node) {
  return groupDisplayOf(node).collapsed === true;
}
function collapsedAncestorOf(node, byId) {
  let gid = node.groupId;
  const seen = /* @__PURE__ */ new Set();
  while (gid && !seen.has(gid)) {
    seen.add(gid);
    const owner = byId.get(gid);
    if (!owner || owner.kind !== "group") return null;
    if (isGroupCollapsed(owner)) return owner.id;
    gid = owner.groupId;
  }
  return null;
}
function isHiddenByCollapse(node, byId) {
  return node.kind !== "group" && collapsedAncestorOf(node, byId) !== null;
}
function visibleSelectionOf(ids, nodes) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const kept = ids.filter((id) => {
    const n = byId.get(id);
    return !!n && !isHiddenByCollapse(n, byId);
  });
  return kept.length === ids.length ? ids : kept;
}

// src/app/editor/marquee.ts
function intersectCards(cards, rect) {
  const left = rect.x;
  const top = rect.y;
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;
  return cards.filter((c) => {
    const cardLeft = Math.min(c.x, c.x + c.w);
    const cardTop = Math.min(c.y, c.y + c.h);
    const cardRight = Math.max(c.x, c.x + c.w);
    const cardBottom = Math.max(c.y, c.y + c.h);
    return right > cardLeft && left < cardRight && bottom > cardTop && top < cardBottom;
  });
}
function mergeSelection(existing, incoming, additive) {
  if (!additive) return incoming;
  return [.../* @__PURE__ */ new Set([...existing, ...incoming])];
}

// scripts/assert-grouping-visibility.ts
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) pass += 1;
  else {
    fail += 1;
    console.log(`  \u2717 ${n}${extra !== void 0 ? "  " + JSON.stringify(extra) : ""}`);
  }
};
var read = (p) => readFileSync(p, "utf8");
var strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
var card = (id, x, y, groupId) => ({ id, kind: "card", groupId, x, y, w: 200, h: 120 });
var group = (id, x, y, w, h, collapsed, groupId) => ({ id, kind: "group", groupId, x, y, w, h, params: { business: { group: { collapsed } } } });
var mapOf = (ns) => new Map(ns.map((n) => [n.id, n]));
var box = (n) => ({ id: n.id, x: n.x, y: n.y, w: n.w, h: n.h, kind: n.kind, groupId: n.groupId });
var visibleOf = (ns) => {
  const m = mapOf(ns);
  return ns.filter((n) => !isHiddenByCollapse(n, m));
};
var levelsAfterNormalize = (ns, sel) => {
  const m = mapOf(ns);
  const s = new Set(sel);
  const top = ns.filter((n) => s.has(n.id)).filter((n) => {
    let cur = n.groupId;
    const seen = /* @__PURE__ */ new Set();
    while (cur && !seen.has(cur)) {
      if (s.has(cur)) return false;
      seen.add(cur);
      cur = m.get(cur)?.groupId;
    }
    return true;
  });
  return new Set(top.map((n) => n.groupId || "")).size;
};
var dragSetOf = (all, sel) => {
  const ids = new Set(sel);
  const stack = sel.filter((id) => all.find((c) => c.id === id)?.kind === "group");
  const seen = /* @__PURE__ */ new Set();
  while (stack.length) {
    const gid = stack.pop();
    if (seen.has(gid)) continue;
    seen.add(gid);
    for (const c of all) if (c.groupId === gid) {
      ids.add(c.id);
      if (c.kind === "group") stack.push(c.id);
    }
  }
  return ids;
};
{
  const g = group("g", 0, 0, 480, 52, true);
  const m1 = card("m1", 18, 200, "g");
  const top = card("t", 600, 200);
  const ns = [g, m1, top];
  const m = mapOf(ns);
  ok("A1 \u6298\u53E0\u7EC4\u6210\u5458 \u2192 \u6700\u8FD1\u6298\u53E0\u7956\u5148 = \u7EC4", collapsedAncestorOf(m1, m) === "g");
  ok("A2 \u9876\u5C42\u5361 \u2192 null", collapsedAncestorOf(top, m) === null);
  ok("A3 \u6298\u53E0\u7EC4\u6210\u5458\u88AB\u85CF", isHiddenByCollapse(m1, m));
  ok("A4 \u2605\u7EC4\u5361\u672C\u8EAB\u6C38\u4E0D\u85CF", !isHiddenByCollapse(g, m));
  ok("A5 \u5C55\u5F00\u7EC4\u6210\u5458\u4E0D\u85CF", !isHiddenByCollapse(m1, mapOf([group("g", 0, 0, 480, 400, false), m1])));
  const orphan = card("o", 0, 0, "deleted-group");
  ok("A6 \u5B64\u513F\uFF08groupId \u6307\u5411\u4E0D\u5B58\u5728\u7684\u7EC4\uFF09\u2192 \u4E0D\u85CF\u3001\u6309\u9876\u5C42", !isHiddenByCollapse(orphan, mapOf([orphan])));
  const notGroup = card("o2", 0, 0, "t");
  ok("A7 groupId \u6307\u5411\u975E\u7EC4\u5361 \u2192 \u4E0D\u85CF", !isHiddenByCollapse(notGroup, mapOf([notGroup, top])));
  const c1 = group("c1", 0, 0, 10, 10, false, "c2");
  const c2 = group("c2", 0, 0, 10, 10, false, "c1");
  const inCycle = card("ic", 0, 0, "c1");
  const t0 = Date.now();
  ok("A8 \u6210\u73AF\u810F\u6570\u636E\u4E0D\u6B7B\u5FAA\u73AF\u3001\u4E0D\u85CF", !isHiddenByCollapse(inCycle, mapOf([c1, c2, inCycle])) && Date.now() - t0 < 50);
  const sel = ["t", "g"];
  ok("A9 visibleSelectionOf \u6CA1\u8981\u526A\u7684 \u2192 \u540C\u4E00\u4E2A\u6570\u7EC4\uFF08\u5F15\u7528\u4E0D\u53D8\uFF09", visibleSelectionOf(sel, ns) === sel);
  ok("A10 visibleSelectionOf \u526A\u6389\u9690\u85CF\u6210\u5458", JSON.stringify(visibleSelectionOf(["t", "m1", "g"], ns)) === '["t","g"]');
  ok("A11 visibleSelectionOf \u526A\u6389\u4E0D\u5B58\u5728\u7684 id", JSON.stringify(visibleSelectionOf(["t", "gone"], ns)) === '["t"]');
}
{
  const g = group("g", 0, 0, 480, 52, true);
  const m1 = card("m1", 18, 200, "g");
  const m2 = card("m2", 240, 200, "g");
  const t = card("t", 600, 200);
  const ns = [g, m1, m2, t];
  const rect = { x: 300, y: 150, width: 600, height: 250 };
  const oldIds = intersectCards(ns.map(box), rect).map((c) => c.id);
  ok(
    "B0 \uFF08\u590D\u73B0\uFF09\u65E7\u505A\u6CD5\u62FF\u5168\u91CF\u6C42\u4EA4 \u2192 \u628A\u770B\u4E0D\u89C1\u7684 m2 \u4E5F\u6846\u8FDB\u6765\u3001\u8DE8\u5C42",
    oldIds.includes("m2") && levelsAfterNormalize(ns, oldIds) > 1,
    oldIds
  );
  const ids = intersectCards(visibleOf(ns).map(box), rect).map((c) => c.id);
  ok("B1 \u2605\u53EA\u6846\u770B\u5F97\u89C1\u7684\u5361 \u2192 \u53EA\u9009\u4E2D t", JSON.stringify(ids) === '["t"]', ids);
  ok("B2 \u2605\u6253\u7EC4\u4E0D\u518D\u8DE8\u5C42", levelsAfterNormalize(ns, ids) === 1);
  ok("B3 \u2605Delete \u7684\u5BF9\u8C61\uFF08= \u9009\u4E2D\u96C6\uFF09\u4E0D\u542B\u9690\u85CF\u6210\u5458", !ids.includes("m1") && !ids.includes("m2"));
  ok("B4 \u2605\u62D6\u52A8\u96C6\u5408\u4E0D\u542B\u9690\u85CF\u6210\u5458", (() => {
    const d = dragSetOf(ns, ids);
    return !d.has("m1") && !d.has("m2");
  })());
  const ids2 = intersectCards(visibleOf(ns).map(box), { x: 0, y: 0, width: 900, height: 400 }).map((c) => c.id);
  ok("B5 \u6846\u4F4F\u6298\u53E0\u7EC4 + t \u2192 \u9009\u4E2D {g, t}\uFF0C\u540C\u5C42", JSON.stringify([...ids2].sort()) === '["g","t"]' && levelsAfterNormalize(ns, ids2) === 1, ids2);
  ok(
    "B6 \u2605\u62D6\u6298\u53E0\u7EC4\u4ECD\u5E26\u8D70\u5168\u90E8\u6210\u5458\uFF08expandGroups \u7528\u5168\u91CF cards\uFF09",
    (() => {
      const d = dragSetOf(ns, ["g"]);
      return d.has("m1") && d.has("m2");
    })()
  );
  const before = ["m1", "t"];
  const pruned = visibleSelectionOf(before, ns);
  ok("B7 \u2605\u6298\u53E0\u540E\u9009\u4E2D\u96C6\u526A\u6389\u9690\u85CF\u6210\u5458", JSON.stringify(pruned) === '["t"]', pruned);
  const additive = mergeSelection(pruned, intersectCards(visibleOf(ns).map(box), rect).map((c) => c.id), true);
  ok("B8 \u2605Shift \u8FFD\u52A0\u6846\u9009\u540E\u4ECD\u4E0D\u542B\u9690\u85CF\u6210\u5458", !additive.includes("m1") && !additive.includes("m2") && levelsAfterNormalize(ns, additive) === 1, additive);
}
{
  const O = group("O", 0, 0, 600, 52, true);
  const I = group("I", 18, 70, 400, 300, false, "O");
  const k = card("k", 36, 140, "I");
  const t = card("t", 700, 140);
  const ns = [O, I, k, t];
  const m = mapOf(ns);
  ok("C1 \u5916\u5C42\u6298\u53E0 \u2192 \u91CC\u5C42\u6210\u5458\u85CF\uFF08\u4E0A\u6EAF\u5230 O\uFF09", isHiddenByCollapse(k, m) && collapsedAncestorOf(k, m) === "O");
  ok("C2 \u5916\u5C42\u6298\u53E0 \u2192 \u91CC\u5C42\u7EC4\u5361\u7167\u65E7\u663E\u793A\uFF08\u4E0E\u539F\u6E32\u67D3\u4E00\u81F4\uFF09", !isHiddenByCollapse(I, m));
  const ids = intersectCards(visibleOf(ns).map(box), { x: 30, y: 130, width: 900, height: 100 }).map((c) => c.id);
  ok("C3 \u6846\u626B\u8FC7 k \u7684\u4F4D\u7F6E\u4E0D\u4F1A\u9009\u4E2D k", !ids.includes("k") && ids.includes("t"), ids);
  const O2 = group("O", 0, 0, 600, 400, false);
  const I2 = group("I", 18, 70, 400, 52, true, "O");
  const m2 = mapOf([O2, I2, k, t]);
  ok("C4 \u91CC\u5C42\u6298\u53E0 \u2192 \u53EA\u85CF\u91CC\u5C42\u6210\u5458\uFF0C\u6700\u8FD1\u6298\u53E0\u7956\u5148 = I", isHiddenByCollapse(k, m2) && collapsedAncestorOf(k, m2) === "I");
  ok("C5 \u5916\u5C42\u7EC4\u5361 / \u91CC\u5C42\u7EC4\u5361\u90FD\u663E\u793A", !isHiddenByCollapse(O2, m2) && !isHiddenByCollapse(I2, m2));
  const Ge = group("g", 0, 0, 480, 400, false);
  const e1 = card("e1", 18, 70, "g");
  const e2 = card("e2", 240, 70, "g");
  const nse = [Ge, e1, e2, t];
  ok("C6 \u2605\u6CA1\u6709\u6298\u53E0\u7EC4 \u2192 \u53EF\u89C1\u96C6 = \u5168\u91CF\uFF08\u5F15\u7528\u53E3\u5F84\u4E0D\u53D8\uFF09", visibleOf(nse).length === nse.length);
  const all = intersectCards(nse.map(box), { x: -10, y: -10, width: 1e3, height: 500 }).map((c) => c.id);
  const vis = intersectCards(visibleOf(nse).map(box), { x: -10, y: -10, width: 1e3, height: 500 }).map((c) => c.id);
  ok("C7 \u2605\u5C55\u5F00\u7EC4\u6846\u9009\u7ED3\u679C\u4E0E\u65E7\u505A\u6CD5\u4E00\u81F4", JSON.stringify(all) === JSON.stringify(vis), { all, vis });
  ok("C8 \u5C55\u5F00\u7EC4 + \u6210\u5458\u4E00\u8D77\u6846 \u2192 \u5F52\u4E00\u540E\u540C\u5C42\uFF0C\u53EF\u6253\u7EC4", levelsAfterNormalize(nse, vis) === 1);
  const mixed = ["e1", "t"];
  ok("C9 \u7528\u6237 Shift \u6DF7\u9009\u7EC4\u5185\u5361 + \u7EC4\u5916\u5361 \u2192 \u4ECD\u8DE8\u5C42\uFF08\u540C\u5C42\u6821\u9A8C\u7167\u65E7\u62E6\uFF09", levelsAfterNormalize(nse, mixed) > 1);
}
{
  const stage = strip(read("src/app/editor/EditorStage.tsx"));
  const vi = strip(read("src/app/editor/useViewportInteraction.ts"));
  ok("D1 \u2605\u6846\u9009\u6C42\u4EA4\u7528 visibleCards", /intersectCards\(optRef\.current\.visibleCards\(\), worldRect\)/.test(vi));
  ok("D2 \u2605\u6846\u9009\u4E0D\u518D\u62FF\u5168\u91CF cards \u6C42\u4EA4", !/intersectCards\(optRef\.current\.cards\(\)/.test(vi));
  ok("D3 \u2605\u5438\u9644\u57FA\u51C6\u7528 visibleCards", /const others = optRef\.current\.visibleCards\(\)\.filter/.test(vi));
  ok("D4 \u2605\u62D6\u7EC4\u5E26\u6210\u5458\u4ECD\u7528\u5168\u91CF cards\uFF08expandGroups \u7684\u6765\u6E90\uFF09", /const all = optRef\.current\.cards\(\);/.test(vi));
  ok("D5 \u2605visibleCards = \u6E32\u67D3\u5165\u53E3 positionedNodes", /visibleCards: \(\) => positionedNodes\.map\(toSnapCard\)/.test(stage));
  ok("D6 cards \u4ECD\u662F\u5168\u91CF nodes", /cards: \(\) => nodes\.map\(toSnapCard\)/.test(stage));
  ok("D7 \u2605\u6298\u53E0\u65F6\u526A\u9009\u4E2D\uFF08visibleSelectionOf\uFF09", (() => {
    const a = stage.indexOf("const toggleGroupCollapsed");
    const b = stage.indexOf("const setGroupBackground");
    return a > 0 && b > a && /if \(nextCollapsed\)[\s\S]*visibleSelectionOf\(prev, after\)/.test(stage.slice(a, b));
  })());
  ok("D8 \u2605\u6298\u53E0\u5199\u56DE\u53EA\u6709\u4E00\u4EFD\uFF08applyTo \u540C\u65F6\u7ED9 setNodes \u548C\u526A\u9009\u4E2D\u7528\uFF09", /setNodes\(\(prev\) => prev\.map\(applyTo\)\)/.test(stage) && /const after = nodes\.map\(applyTo\)/.test(stage));
  ok("D9 \u2605\u64A4\u9500/\u91CD\u505A\u5E94\u7528\u5FEB\u7167\u4E5F\u526A\u9009\u4E2D", /setSelection\(\(prev\) => visibleSelectionOf\(prev, snap\.cards/.test(stage));
  ok("D10 \u2605EditorStage \u4E0D\u518D\u81EA\u5DF1\u5199\u4E0A\u6EAF\uFF08hiddenByCollapse \u5DF2\u5220\uFF09", !/const hiddenByCollapse/.test(stage) && !/isGroupCollapsed\(owner\)/.test(stage));
  ok("D11 \u2605\u540C\u5C42\u6821\u9A8C\u53EA\u5269\u4E00\u9053\uFF08\u5220\u6389\u91CD\u590D\u7684\u6B7B\u4EE3\u7801\uFF09", (stage.match(/if \(levels\.size > 1\)/g) ?? []).length === 1);
  ok("D12 \u8DE8\u5C42\u63D0\u793A\u4E0D\u518D\u8BEF\u62A5\u300C\u6570\u636E\u5F02\u5E38\u300D", !/可能数据异常/.test(stage));
}
console.log(`[\u6298\u53E0\u7EC4\u53EF\u89C1\u6027 / \u6846\u9009 / \u6253\u7EC4] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
