// scripts/assert-quickmenu-group.ts
import { readFileSync, existsSync } from "node:fs";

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
var GROUP_COLLAPSED_W = 320;
var GROUP_COLLAPSED_H = 180;
var GROUP_BACKGROUND_PALETTE = [
  { id: "default", label: "\u9ED8\u8BA4\u80CC\u666F\u8272", swatchColor: "#E8E8E8" },
  { id: "red", label: "\u7EA2\u8272", color: "#964243", swatchColor: "#964243" },
  { id: "brown", label: "\u68D5\u8272", color: "#834915", swatchColor: "#834915" },
  { id: "olive", label: "\u6A44\u6984", color: "#8F8030", swatchColor: "#8F8030" },
  { id: "green", label: "\u7EFF\u8272", color: "#3D7344", swatchColor: "#3D7344" },
  { id: "teal", label: "\u9752\u8272", color: "#337282", swatchColor: "#337282" },
  { id: "blue", label: "\u84DD\u8272", color: "#2B5284", swatchColor: "#2B5284" },
  { id: "purple", label: "\u7D2B\u8272", color: "#763886", swatchColor: "#763886" }
];
var GROUP_BACKGROUND_OPACITY = 0.3;
function groupBackgroundOf(display, palette = GROUP_BACKGROUND_PALETTE) {
  const v = display.background;
  if (!v) return null;
  if (isSafeGroupBackground(v)) return v.trim();
  const hit = palette.find((c) => c.id === v);
  return hit?.color ?? null;
}
function groupBackgroundOptionOf(color, palette = GROUP_BACKGROUND_PALETTE) {
  const fallback = palette[0];
  if (!color) return fallback;
  const norm = color.trim().toLowerCase();
  return palette.find((c) => c.color && c.color.toLowerCase() === norm) ?? fallback;
}
function isSafeGroupBackground(value) {
  if (typeof value !== "string") return false;
  const t = value.trim();
  if (!t || t.length > 128) return false;
  if (/(?:url|var|image-set)\s*\(/i.test(t)) return false;
  return /^(#[0-9a-f]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\)|hwb\([^)]*\)|lab\([^)]*\)|lch\([^)]*\)|oklab\([^)]*\)|oklch\([^)]*\)|color\([^)]*\)|transparent|currentcolor)$/i.test(
    t
  );
}

// src/app/editor/business/groupArrange.ts
var ARRANGE_LAYOUTS = [
  "horizontal",
  "vertical",
  "grid",
  "horizontal-directed-cluster",
  "vertical-directed-cluster"
];
var ARRANGE_LABEL = {
  horizontal: "\u6C34\u5E73\u6392\u5217",
  vertical: "\u5782\u76F4\u6392\u5217",
  grid: "\u5BAB\u683C\u6392\u5217",
  "horizontal-directed-cluster": "\u5DE6\u53F3\u5BFC\u56FE",
  "vertical-directed-cluster": "\u4E0A\u4E0B\u5BFC\u56FE"
};
function layeringOf(ids, edges) {
  const layer = /* @__PURE__ */ new Map();
  if (!ids.length) return layer;
  const idSet = new Set(ids);
  for (const id of ids) layer.set(id, 0);
  const outgoing = /* @__PURE__ */ new Map();
  const indegree = /* @__PURE__ */ new Map();
  for (const id of ids) {
    outgoing.set(id, []);
    indegree.set(id, 0);
  }
  const seen = /* @__PURE__ */ new Set();
  for (const e of edges) {
    if (!idSet.has(e.from) || !idSet.has(e.to) || e.from === e.to) continue;
    const key = `${e.from}->${e.to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    outgoing.get(e.from).push(e.to);
    indegree.set(e.to, (indegree.get(e.to) ?? 0) + 1);
  }
  const queue = ids.filter((id) => (indegree.get(id) ?? 0) === 0);
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head];
    head += 1;
    const curLayer = layer.get(cur) ?? 0;
    for (const next of outgoing.get(cur) ?? []) {
      layer.set(next, Math.max(layer.get(next) ?? 0, curLayer + 1));
      const d = (indegree.get(next) ?? 0) - 1;
      indegree.set(next, d);
      if (d === 0) queue.push(next);
    }
  }
  return layer;
}

// scripts/assert-quickmenu-group.ts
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
var menu = strip(read("src/app/editor/nodes/CardQuickMenu.tsx"));
var menuRaw = read("src/app/editor/nodes/CardQuickMenu.tsx");
var stage = strip(read("src/app/editor/EditorStage.tsx"));
var stageRaw = read("src/app/editor/EditorStage.tsx");
var gnode = strip(read("src/app/editor/nodes/GroupNode.tsx"));
var css = read("src/styles/canvas-app.css");
{
  ok("A1 \u2605\u6298\u53E0\u5728\uFF08collapse \u89C4\u5219\uFF09", /id: "collapse"/.test(menu));
  ok("A2 \u2605\u80CC\u666F\u8272\u5728\uFF08group-bg \u89C4\u5219\uFF09", /id: "group-bg"/.test(menu));
  ok("A3 \u2605\u6574\u7406\u5728\uFF08arrange \u89C4\u5219\uFF09", /id: "arrange"/.test(menu));
  ok("A4 \u2605\u89E3\u7EC4\u5728\uFF08ungroup \u89C4\u5219\uFF09", /id: "ungroup"/.test(menu));
  ok("A5 \u2605\u5220\u9664\u4FDD\u7559\uFF08delete \u89C4\u5219\u8FD8\u5728\uFF09", /id: "delete"/.test(menu));
  ok("A6 \u56DB\u9879\u90FD\u53EA\u5BF9\u7EC4\u663E\u793A\uFF08when: kind === group\uFF09", (() => {
    const g = ["collapse", "group-bg", "ungroup"];
    return g.every((id) => {
      const i = menu.indexOf(`id: "${id}"`);
      return i > 0 && /kind === "group"/.test(menu.slice(i, i + 400));
    });
  })());
}
{
  ok("B1 \u2605\u6298\u53E0\u5BBD = 320\uFF08\u5C0F\u4E91\u96C0 x2\uFF09", GROUP_COLLAPSED_W === 320, GROUP_COLLAPSED_W);
  ok("B2 \u2605\u6298\u53E0\u9AD8 = 180\uFF08\u5C0F\u4E91\u96C0 yq\uFF09", GROUP_COLLAPSED_H === 180, GROUP_COLLAPSED_H);
  ok("B3 \u6298\u53E0\u6587\u6848\u968F\u72B6\u6001\u5207\u6362\uFF08\u6298\u53E0/\u5C55\u5F00\uFF09", /isGroupCollapsed\(.*\) \? "展开" : "折叠"/.test(menu));
  ok("B4 \u6298\u53E0\u91CC\u663E\u793A\u9884\u89C8\u62FC\u8D34\uFF08\u4E0D\u662F\u7A84\u6761\uFF09", /group-collapsed-body/.test(gnode));
  ok("B5 \u6700\u591A 6 \u4E2A\u9884\u89C8", /PREVIEW_MAX = 6/.test(read("src/app/editor/business/groupCollapsedPreview.ts")));
  ok("B6 \u6EA2\u51FA\u663E\u793A +N", /\+\{preview\.hiddenCount\}/.test(gnode));
  ok("B7 \u5E95\u90E8\u300C\u5305\u542B N \u9879\u5185\u5BB9\u300D", /包含 \{children\.length\} 项内容/.test(gnode));
  ok(
    "B8 \u2605\u9884\u89C8\u5757\u7528\u5361\u7247\u81EA\u5DF1\u7684\u56FE\u6807\uFF08titleIconOf\uFF09",
    /titleIconOf\(m\.nodeType\)/.test(gnode)
  );
  ok("B9 \u2605\u56FE\u6807\u6765\u6E90\u662F BUSINESS_NODE_SPECS \u7684 menu.icon", /BUSINESS_NODE_SPECS/.test(read("src/app/editor/business/titleIcon.ts")));
}
{
  ok('C1 \u2605\u80CC\u666F\u8272\u662F\u5F39\u7A97\uFF08openMenu === "background"\uFF09', /openMenu === "background"/.test(menu));
  ok("C2 \u2605\u4E0D\u518D\u662F\u5E73\u94FA\uFF08\u6CA1\u6709 groupColorRow \u53D8\u91CF\uFF09", !/const groupColorRow/.test(menu));
  ok("C3 \u8272\u677F 8 \u9879", GROUP_BACKGROUND_PALETTE.length === 8);
  ok("C4 \u900F\u660E\u5EA6 0.3", GROUP_BACKGROUND_OPACITY === 0.3);
  ok("C5 \u2605\u5B58\u8272\u503C\u80FD\u8BFB\u56DE\u6765\uFF08\u4FEE\u8FC7\u7684 bug\uFF09", groupBackgroundOf({ background: "#964243" }) === "#964243");
  ok("C6 \u6309 id \u5B58\u4E5F\u80FD\u8BFB\uFF08\u517C\u5BB9\uFF09", groupBackgroundOf({ background: "red" }) === "#964243");
  ok("C7 default\uFF08\u65E0 color\uFF09\u2192 null = \u6E05\u9664", groupBackgroundOf({ background: "default" }) === null);
  ok("C8 \u53CD\u67E5\uFF1A\u8272\u503C \u2192 \u8272\u677F\u9879", groupBackgroundOptionOf("#964243").id === "red");
  ok("C9 \u2605\u9009\u4E2D\u9879\u6253\u52FE", /✓/.test(menuRaw) || /group-bg-check/.test(menu));
  ok("C10 \u2605\u9009\u5B8C\u81EA\u52A8\u5173\u83DC\u5355", /onPickGroupBackground\?\.\(.*\);\s*\n\s*setOpenMenu\(null\)/.test(menu));
  ok("C11 \u2605\u5199\u5165\u524D\u8D70\u5B89\u5168\u6821\u9A8C", /isSafeGroupBackground/.test(stage));
  ok("C12 \u6298\u53E0\u5361\u80CC\u666F\u8D70 ::before + 0.3", /\.group-node-collapsed\[data-v-11564ed9\]::before/.test(css));
}
{
  ok('D1 \u2605\u6574\u7406\u662F\u4E0B\u62C9\uFF08openMenu === "arrange"\uFF09', /openMenu === "arrange"/.test(menu));
  ok("D2 \u2605\u4E0D\u518D\u76F4\u63A5\u6267\u884C onArrange\uFF08\u89E3\u6784\u91CC\u5DF2\u79FB\u9664\uFF09", !/^\s+onArrange,/m.test(menu));
  ok("D3 \u2605\u4E0B\u62C9 5 \u9879\uFF08\u4E0D\u662F 6 \u4E2A\u5BF9\u9F50\u6DF7\u8FDB\u6765\uFF09", ARRANGE_LAYOUTS.length === 5, ARRANGE_LAYOUTS.length);
  ok("D4 \u6BCF\u9879\u90FD\u6709\u4E2D\u6587\u540D", ARRANGE_LAYOUTS.every((l) => !!ARRANGE_LABEL[l]));
  ok("D5 \u4E0B\u62C9\u9879\u5E26 data-arrange-action\uFF08\u53EF\u6D4B\uFF09", /data-arrange-action=\{layout\}/.test(menu));
  ok("D6 \u2605\u9009\u5B8C\u81EA\u52A8\u5173", /onArrangeByLayout\?\.\(layout\);\s*\n\s*setOpenMenu\(null\)/.test(menu));
}
{
  const fn = (() => {
    const i = stage.indexOf("const arrangeGroupContentsByLayout");
    if (i < 0) return "";
    const rest = stage.slice(i);
    const j = rest.indexOf("\n    const ");
    return j > 0 ? rest.slice(0, j) : rest.slice(0, 5e3);
  })();
  ok(
    "E1 \u2605\u4F5C\u7528\u57DF\u89E3\u6790\u5931\u8D25\u9759\u9ED8 return\uFF08\u6E90\u7801 `if(!a)return`\uFF09",
    /if \(!group\) return;/.test(fn) && !/setToast/.test(fn)
  );
  ok(
    "E2 \u2605\u6210\u5458<2 \u9759\u9ED8 return\uFF08\u6E90\u7801 `r.length>=2?...:void 0`\uFF09",
    /if \(members\.length < 2\) return;/.test(fn) && !/setToast/.test(fn)
  );
  ok("E3 \u2605\u5BFC\u56FE\u65CF\u8D70\u72EC\u7ACB\u5206\u652F", /horizontal-directed-cluster/.test(fn));
  ok(
    "E4 \u2605\u7528**\u7EC4\u5185\u8FDE\u7EBF**\u5224\u65AD\uFF08\u4E0D\u662F\u5750\u6807\u731C\uFF09",
    /innerEdges/.test(fn) && /connections\.filter/.test(fn)
  );
  ok("E5 \u2605\u6709\u8FDE\u7EBF \u2192 \u62D3\u6251\u5206\u5C42\uFF08layeringOf\uFF09", /layeringOf\(members\.map/.test(fn));
  ok("E6 \u2605\u65E0\u8FDE\u7EBF \u2192 \u9000\u5316 f() \u4E14\u8F74\u76F8\u53CD", /const opposite = horizontal \? "vertical" : "horizontal"/.test(fn));
  ok("E7 \u2605\u9000\u5316\u7528 F() \u7684 gap", /GAP_F_DC_HORIZONTAL|GAP_F_DC_VERTICAL/.test(fn));
  ok(
    "E8 \u2605\u9000\u5316\u540E\u504F\u79FB = (PAD, HEAD+PAD)\uFF0C\u4E0E\u7EC4\u6846\u516C\u5F0F\u540C\u53E3\u5F84",
    /\+ GROUP_PAD,/.test(fn) && /\+ GROUP_HEAD \+ GROUP_PAD,/.test(fn)
  );
  ok("E9 \u2605\u504F\u79FB\u57FA\u51C6 = \u6210\u5458\u5305\u56F4\u76D2 base\uFF08\u4E0D\u662F\u7EC4\u6846\u65E7\u503C\uFF0C\u810F\u6846\u53EF\u81EA\u6108\uFF09", /base\.x \+ \(p\.x - minX\)/.test(fn) && /const base = groupBoundsOf\(members, visualH\)/.test(fn));
  ok("E10 \u2605\u6392\u5B8C\u91CD\u7B97\u7EC4\u6846\uFF08Q(nodes,parentId)\uFF09", /groupBoundsOf\(kids, visualH\)/.test(fn));
  ok("E11 \u5176\u4ED6\u4E09\u79CD\u8D70 arrangeSimple", /arrangeSimple\(rects, layout\)/.test(fn));
}
{
  const chain = layeringOf(["a", "b", "c"], [{ from: "a", to: "b" }, { from: "b", to: "c" }]);
  ok(
    "E12 \u2605\u94FE\u5F0F\u5206\u5C42 a=0 b=1 c=2",
    chain.get("a") === 0 && chain.get("b") === 1 && chain.get("c") === 2,
    { a: chain.get("a"), b: chain.get("b"), c: chain.get("c") }
  );
  const diamond = layeringOf(["a", "b", "c", "d"], [
    { from: "a", to: "b" },
    { from: "a", to: "c" },
    { from: "b", to: "d" },
    { from: "c", to: "d" }
  ]);
  ok("E13 \u2605\u83F1\u5F62\u53D6\u6700\u957F\u8DEF\u5F84\uFF08d=2\uFF09", diamond.get("d") === 2, diamond.get("d"));
  const messy = layeringOf(["a", "b"], [
    { from: "a", to: "a" },
    { from: "a", to: "b" },
    { from: "a", to: "b" },
    { from: "a", to: "zzz" }
  ]);
  ok("E14 \u81EA\u73AF/\u91CD\u590D/\u5916\u90E8\u7AEF\u70B9\u88AB\u5FFD\u7565", messy.get("a") === 0 && messy.get("b") === 1);
  ok("E15 \u7A7A\u8F93\u5165\u4E0D\u5D29", layeringOf([], []).size === 0);
}
{
  ok(
    "F1 \u2605SelectionToolbar.tsx \u5DF2\u5220\u9664\uFF08\u4E0D\u9020\u7B2C\u4E8C\u5957\uFF09",
    !existsSync("src/app/editor/nodes/SelectionToolbar.tsx")
  );
  ok("F2 \u2605EditorStage \u91CC\u6CA1\u6709 SelectionToolbar \u5F15\u7528", !/SelectionToolbar/.test(stage));
  ok("F4 \u56DB\u9879\u90FD\u5728\u65E2\u6709\u7684 .card-quick-menu \u91CC\uFF08\u4E0D\u65B0\u5EFA\u5BB9\u5668\uFF09", /className="card-quick-menu"/.test(menu));
}
{
  ok(
    "G1 \u2605\u4E0D\u662F UI disabled\uFF08CardQuickMenu \u91CC\u6CA1\u6709 arrange \u7684 disabled\uFF09",
    !/disabled=\{rule\.id === "arrange"/.test(menu)
  );
  ok("G2 \u2605\u6298\u53E0\u5224\u636E\u5728 arrangeGroupContents \u7B97\u6CD5\u5165\u53E3", (() => {
    const i = stage.indexOf("const arrangeGroupContents = ");
    return i > 0 && /if \(isGroupCollapsed\(group\)\) return;/.test(stage.slice(i, i + 1200));
  })());
  ok("G3 \u2605\u6298\u53E0\u5224\u636E\u4E5F\u5728 arrangeGroupContentsByLayout \u5165\u53E3", (() => {
    const i = stage.indexOf("const arrangeGroupContentsByLayout");
    return i > 0 && /if \(isGroupCollapsed\(group\)\) return;/.test(stage.slice(i, i + 1200));
  })());
  ok(
    "G4 \u4E24\u5904\u5224\u636E\uFF08\u4E0D\u662F\u4E00\u4E2A\u5165\u53E3\u6709\u3001\u53E6\u4E00\u4E2A\u6F0F\uFF09",
    (stage.match(/if \(isGroupCollapsed\(group\)\) return;/g) ?? []).length === 2
  );
  ok("G5 \u2605\u6574\u7406\u6536\u5C3E\u7528 groupBoundsOf \u91CD\u7B97\u5B8C\u6574\u6846\uFF08x/y \u4E5F\u8981\u4FEE\uFF0C\u4E0D\u53EA w/h\uFF09", (() => {
    const a = stage.indexOf("const arrangeGroupContents = ");
    const b = stage.indexOf("const arrangeGroupContentsByLayout");
    return /groupBoundsOf\(kids, visualH\)/.test(stage.slice(a, b)) && /const base = groupBoundsOf\(members, visualH\)/.test(stage.slice(a, b));
  })());
  ok("G6 \u2605\u6392\u5217\u8D70 Q \u7684\u5305\u56F4\u76D2\uFF08groupBoundsOf\uFF09", (() => {
    const b = stage.indexOf("const arrangeGroupContentsByLayout");
    return /groupBoundsOf\(kids, visualH\)/.test(stage.slice(b, b + 3e3));
  })());
  ok(
    "G7 \u2605\u62D6\u62FD\u4E2D\u4E0D\u6269\u7EC4\u6846\uFF08groupBoundsGrowOf \u5DF2\u5220\uFF09",
    !stage.includes("groupBoundsGrowOf") && !read("src/app/editor/business/groupRules.ts").includes("groupBoundsGrowOf")
  );
  ok("G8 \u2605onDragMove \u53EA\u5199\u4F4D\u7F6E\uFF0C\u7EC4\u6846\u7B49\u677E\u624B\u518D\u7B97", (() => {
    const i2 = stage.indexOf("onDragMove:");
    const seg = stage.slice(i2, i2 + 900);
    return /commitGroupMembership\(items\)/.test(seg) && !/groupBoundsOf/.test(seg);
  })());
}
{
  const prev = read("src/app/editor/business/groupCollapsedPreview.ts");
  ok("H1 \u2605\u5217\u6570\u6309**\u7EC4\u5BBD**\u7B97\uFF08round(w/160)\uFF09", /PREVIEW_COL_BASE = 160/.test(prev) && /byWidth/.test(prev));
  ok("H2 \u2605\u4E0D\u518D\u6309\u5BBD\u9AD8\u6BD4\u7B97\u6743\u91CD\uFF08\u65E0\u7F29\u7565\u56FE\u65F6\u6BD4\u4F8B\u65E0\u610F\u4E49\uFF09", !/heightWeight: 1 \/ aspect/.test(prev));
  ok("H3 \u2605\u4E0D\u518D\u6709\u7011\u5E03\u6D41\u300C\u585E\u6700\u77EE\u5217\u300D", !/heights\[i\]! < heights\[shortest\]!/.test(prev));
  ok("H4 \u2605\u4E0D\u518D\u6709\u5217\u5185\u6743\u91CD\u5F52\u4E00\u5316", !/heightWeight \/ sum\) \* 100/.test(prev));
  ok("H5 \u2605\u4E0D\u518D\u6709\u6BD4\u4F8B\u5939\u7D27\u5E38\u91CF\uFF083/4 ~ 16/9 \u5DF2\u5220\uFF09", !/PREVIEW_ASPECT_MIN/.test(prev) && !/PREVIEW_ASPECT_MAX/.test(prev));
  ok("H6 \u6700\u591A 6 \u4E2A", /PREVIEW_MAX = 6/.test(prev));
  ok("H7 \u2605\u6E32\u67D3\u7528 CSS grid \u7B49\u5206\uFF08\u6BCF\u5757\u5C3A\u5BF8\u4E00\u81F4\uFF09", /group-collapsed-grid/.test(gnode) && /data-collapsed-columns=\{preview\.colCount\}/.test(gnode));
  ok("H8 \u6298\u53E0\u6001\u65E0\u6587\u5B57\u6807\u7B7E\uFF08\u7EAF\u56FE\u6807\uFF0C\u540C\u5C0F\u4E91\u96C0\uFF09", !/>\{item\.label\}</.test(gnode));
}
{
  ok(
    "I1 \u2605\u5C55\u5F00\u6001 background \u662F\u9ED8\u8BA4\u5E95\uFF08\u4E0D\u518D\u5403 --group-bg\uFF09",
    !/\.group-node\[data-v-11564ed9\] \{[\s\S]{0,400}?background: var\(--group-bg/.test(css)
  );
  ok("I2 \u2605\u5C55\u5F00\u6001\u8272\u5C42\u8D70 ::before + 30%", /\.group-node\[data-v-11564ed9\]::before[\s\S]{0,300}?opacity: var\(--group-bg-opacity, 0\.3\)/.test(css));
  ok(
    "I3 \u2605\u8272\u5C42\u5706\u89D2 inherit\uFF08\u8DDF\u7EC4\u5361\u5F62\u72B6\uFF0C\u4E0D\u5199\u6B7B 36\uFF09",
    /\.group-node\[data-v-11564ed9\]::before[\s\S]{0,300}?border-radius: inherit/.test(css)
  );
  ok("I4 \u2605\u6298\u53E0\u5361\u5706\u89D2 12\uFF08\u8DDF\u6211\u9879\u76EE\u5361\u7247\uFF0C\u4E0D\u662F\u5C0F\u4E91\u96C0\u7684 36\uFF09", /\.group-node-collapsed\[data-v-11564ed9\] \{[\s\S]{0,400}?border-radius: 12px/.test(css));
  ok("I5 \u5185\u5BB9\u538B\u5728\u8272\u5C42\u4E0A\uFF08z-index:1\uFF09", /\.group-node\[data-v-11564ed9\] > \* \{[\s\S]{0,120}?z-index: 1/.test(css));
}
console.log(`[\u7EC4\u5361\u6309\u94AE\u6761\u56DB\u9879] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
