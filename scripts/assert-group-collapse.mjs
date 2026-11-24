// scripts/assert-group-collapse.ts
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
var GROUP_COLLAPSED_W = 320;
var GROUP_COLLAPSED_H = 180;
var GROUP_COLLAPSED_MIN_W = 200;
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
function groupCollapseGeometry(args) {
  const { current, display, nextCollapsed, fallbackExpanded } = args;
  if (nextCollapsed) {
    if (display.collapsed) return { bounds: current, display };
    return {
      bounds: {
        x: current.x,
        y: current.y,
        /*
         * ★ 小云雀原值：折叠后固定 320×180（模块 12249 的 x2/yq），
         *   与组原尺寸无关（$E 里是无条件赋值）。
         *   用户 2026-11-21：「折叠尺寸要对齐小云雀，不要用我们项目的」。
         */
        w: GROUP_COLLAPSED_W,
        h: GROUP_COLLAPSED_H
      },
      /* ★ 记住展开尺寸（小云雀 C7 的等价）*/
      display: { ...display, collapsed: true, expandedSize: { ...current } }
    };
  }
  const target = display.expandedSize ?? fallbackExpanded ?? current;
  const nextDisplay = { ...display, collapsed: false };
  delete nextDisplay.expandedSize;
  return { bounds: { ...target }, display: nextDisplay };
}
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

// scripts/assert-group-collapse.ts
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
var box = (x, y, w, h) => ({ x, y, w, h });
var nodeWith = (group) => ({ params: { business: { group } } });
{
  ok("A1 \u65E0 params \u2192 \u7A7A\u72B6\u6001\uFF08\u4E0D\u731C\u9ED8\u8BA4\uFF09", Object.keys(groupDisplayOf({})).length === 0);
  ok("A2 collapsed=true \u80FD\u8BFB\u51FA", isGroupCollapsed(nodeWith({ collapsed: true })));
  ok("A3 collapsed=false \u2192 \u672A\u6298\u53E0", !isGroupCollapsed(nodeWith({ collapsed: false })));
  ok("A4 \u53EA\u6709 truthy \u7684 true \u624D\u7B97\u6298\u53E0\uFF08\u4E0D\u9760\u771F\u5047\u503C\u5BBD\u677E\u5339\u914D\uFF09", !isGroupCollapsed(nodeWith({ collapsed: "yes" })));
  ok("A5 expandedSize \u80FD\u8BFB\u51FA\u56DB\u4E2A\u6570", (() => {
    const d = groupDisplayOf(nodeWith({ expandedSize: { x: 1, y: 2, w: 3, h: 4 } }));
    return d.expandedSize?.x === 1 && d.expandedSize?.h === 4;
  })());
  ok("A6 \u975E\u6CD5 expandedSize \u88AB\u4E22\u5F03\uFF08NaN/\u7F3A\u5B57\u6BB5\u90FD\u4E0D\u6536\uFF09", (() => {
    const d = groupDisplayOf(nodeWith({ expandedSize: { x: "a", y: 2, w: 3, h: 4 } }));
    return d.expandedSize === void 0;
  })());
  ok("A7 background \u80FD\u8BFB\u51FA", groupDisplayOf(nodeWith({ background: "blue" })).background === "blue");
  ok("A8 \u7A7A background \u4E0D\u7B97\u8BBE\u8FC7\u8272", groupDisplayOf(nodeWith({ background: "" })).background === void 0);
}
{
  const current = box(100, 200, 800, 600);
  const fold = groupCollapseGeometry({ current, display: {}, nextCollapsed: true });
  ok("B1 \u2605\u6298\u53E0\u540E\u9AD8\u5EA6 = GROUP_COLLAPSED_H", fold.bounds.h === GROUP_COLLAPSED_H, fold.bounds);
  ok("B2 \u6298\u53E0\u540E\u5BBD\u5EA6\u4E0D\u4F4E\u4E8E\u4E0B\u9650", fold.bounds.w >= GROUP_COLLAPSED_MIN_W);
  ok("B3 \u6298\u53E0\u4E0D\u79FB\u52A8\u5DE6\u4E0A\u89D2", fold.bounds.x === 100 && fold.bounds.y === 200);
  ok(
    "B4 \u2605\u6298\u53E0\u65F6\u8BB0\u4F4F expandedSize\uFF08\u5C0F\u4E91\u96C0 expandedSize \u7684\u7B49\u4EF7\uFF09",
    fold.display.expandedSize?.w === 800 && fold.display.expandedSize?.h === 600,
    fold.display
  );
  ok("B5 \u6298\u53E0\u540E collapsed=true", fold.display.collapsed === true);
  const expand = groupCollapseGeometry({
    current: fold.bounds,
    display: fold.display,
    nextCollapsed: false,
    fallbackExpanded: box(0, 0, 100, 100)
    // 故意给个错的兜底，验证优先用 expandedSize
  });
  ok(
    "B6 \u2605\u5C55\u5F00\u6062\u590D\u6298\u53E0\u524D\u5C3A\u5BF8\uFF08\u4F18\u5148 expandedSize\uFF0C\u4E0D\u662F\u91CD\u7B97\uFF09",
    expand.bounds.w === 800 && expand.bounds.h === 600,
    expand.bounds
  );
  ok("B7 \u5C55\u5F00\u540E\u6E05\u6389 expandedSize\uFF08\u907F\u514D\u4E0B\u6B21\u6298\u53E0\u8BFB\u5230\u8FC7\u671F\u503C\uFF09", expand.display.expandedSize === void 0);
  const again = groupCollapseGeometry({ current: fold.bounds, display: fold.display, nextCollapsed: true });
  ok("B8 \u5DF2\u6298\u53E0\u518D\u6298\u53E0\u662F\u5E42\u7B49\u7684", again.bounds === fold.bounds);
  const legacy = groupCollapseGeometry({
    current: fold.bounds,
    display: { collapsed: true },
    nextCollapsed: false,
    fallbackExpanded: box(5, 6, 300, 400)
  });
  ok("B9 \u2605\u8001\u6570\u636E\u65E0 expandedSize \u2192 \u7528 fallback \u91CD\u7B97", legacy.bounds.w === 300 && legacy.bounds.h === 400, legacy.bounds);
  const bare = groupCollapseGeometry({ current: fold.bounds, display: { collapsed: true }, nextCollapsed: false });
  ok("B10 \u5B8C\u5168\u65E0\u515C\u5E95\u4E5F\u4E0D\u5D29\uFF08\u9000\u56DE\u5F53\u524D\u51E0\u4F55\uFF09", bare.bounds.w === fold.bounds.w);
  const withBg = groupCollapseGeometry({ current, display: { background: "blue" }, nextCollapsed: true });
  ok("B11 \u80CC\u666F\u8272\u4E0D\u5E72\u6270\u6298\u53E0\u51E0\u4F55", withBg.bounds.h === GROUP_COLLAPSED_H);
  ok("B12 \u6298\u53E0\u4FDD\u7559\u80CC\u666F\u8272\u8BBE\u7F6E", withBg.display.background === "blue");
}
{
  const stage = strip(read("src/app/editor/EditorStage.tsx"));
  const rules = strip(read("src/app/editor/business/groupRules.ts"));
  ok("C0 \u2605positionedNodes \u7528\u552F\u4E00\u53E3\u5F84 isHiddenByCollapse \u8FC7\u6EE4", /nodes\.filter\(\(n\) => !isHiddenByCollapse\(n, byId\)\)/.test(stage));
  ok("C1 \u2605\u6CBF groupId \u4E0A\u6EAF\uFF08\u652F\u6301\u5D4C\u5957\u7EC4\uFF09", /while \(gid && !seen\.has\(gid\)\)/.test(rules));
  ok("C2 \u2605\u7EC4\u5361\u672C\u8EAB\u4E0D\u9690\u85CF\uFF08\u53EA\u85CF\u6210\u5458\uFF09", /node\.kind !== "group" && collapsedAncestorOf/.test(rules));
  ok("C3 \u6709\u9632\u73AF\uFF08seen\uFF09", /seen\.add\(gid\)/.test(rules));
  ok("C4 \u6CA1\u6709\u6298\u53E0\u7EC4\u65F6\u8D70\u539F\u8DEF\u5F84\uFF08\u4E0D\u591A\u505A\u6392\u5E8F\uFF09", /visible\.length === nodes\.length/.test(stage));
  const gnode = strip(read("src/app/editor/nodes/GroupNode.tsx"));
  const gnodeRaw = read("src/app/editor/nodes/GroupNode.tsx");
  const css = read("src/styles/canvas-app.css");
  const previewSrc = read("src/app/editor/business/groupCollapsedPreview.ts");
  ok("C5 \u2605\u6298\u53E0\u65F6\u6E32\u67D3\u9884\u89C8\u62FC\u8D34\uFF0C\u4E0D\u6E32\u67D3\u63A5\u6536\u533A", /collapsed \? \(/.test(gnode) && /group-collapsed-body/.test(gnode));
  ok("C6 \u7EC4\u5361\u6709\u6298\u53E0\u6001\u7C7B\u540D", /group-node-collapsed/.test(gnode));
  ok("C7 \u2605\u6700\u591A 6 \u4E2A\u9884\u89C8\u6210\u5458\uFF08\u7B49\u4EF7 slice(0,6)\uFF09", /PREVIEW_MAX = 6/.test(previewSrc));
  ok(
    "C8 \u2605\u6EA2\u51FA\u5FBD\u7AE0 +N \u4E0E\u5207\u7247\u540C\u6E90\uFF08\u4E0D\u4E24\u5904\u5404\u7B97\uFF09",
    /\+\{preview\.hiddenCount\}/.test(gnode)
  );
  ok("C11 \u2605\u5217\u6570\u6309\u7EC4\u5BBD\u7B97\uFF08\u4E0D\u662F\u6210\u5458\u6570\uFF09", /PREVIEW_COL_BASE = 160/.test(previewSrc) && /byWidth/.test(previewSrc));
  ok(
    "C12 \u2605\u5217\u6570\u8FDB data \u5C5E\u6027\uFF08CSS \u4E0D\u53E6\u6284\u4E00\u4EFD\uFF09",
    /data-collapsed-columns=\{preview\.colCount\}/.test(gnode)
  );
  ok("C13 \u2605\u6298\u53E0\u5361\u80CC\u666F\u8272\u8D70 ::before \u4F2A\u5143\u7D20", /\.group-node-collapsed\[data-v-11564ed9\]::before/.test(css));
  ok(
    "C14 \u2605::before \u7528 --group-bg + 0.3 \u900F\u660E\u5EA6",
    /background: var\(--group-bg, transparent\)/.test(css) && /opacity: var\(--group-bg-opacity, 0\.3\)/.test(css)
  );
  ok(
    "C15 \u2605\u6298\u53E0\u5361\u672C\u4F53\u7528\u5361\u9762\u4EE4\u724C\uFF08\u6DF1\u8272\u6A21\u5F0F\u81EA\u52A8\u8DDF\u968F\uFF0C\u4E0D\u518D\u786C\u7F16\u7801\u767D\u5E95\uFF09",
    /\.group-node-collapsed\[data-v-11564ed9\] \{[\s\S]{0,400}background: var\(--canvas-card-face\)/.test(css)
  );
  ok(
    "C16 \u2605\u6298\u53E0\u5361\u5706\u89D2 12\uFF08\u8DDF\u6211\u4EEC\u7684\u5361\u7247\uFF0C\u4E0D\u662F\u5C0F\u4E91\u96C0\u7684 36\uFF09",
    /\.group-node-collapsed\[data-v-11564ed9\] \{[\s\S]{0,400}?border-radius: 12px/.test(css)
  );
  ok("C17 \u2605\u4E0D\u5F15\u7528\u4FBF\u7B7E STICKY_COLORS\uFF08\u7EC4\u8272\u677F\u72EC\u7ACB\uFF09", !/STICKY_COLORS/.test(gnode));
  ok("C18 \u2605\u7528 groupBackgroundOf\uFF08\u89C4\u5219\u5C42\u552F\u4E00\u67E5\u8272\u5165\u53E3\uFF09", /groupBackgroundOf\(display\)/.test(gnode));
}
{
  const legend = [
    { id: "default", swatchColor: "#E8E8E8" },
    { id: "blue", color: "#2B5284", swatchColor: "#2B5284" }
  ];
  ok("D1 \u2605\u6309 id \u67E5\u51FA\u8272\u503C\uFF08\u5B58 id \u4E0D\u5B58 RGB\uFF09", groupBackgroundOf({ background: "blue" }, legend) === "#2B5284");
  ok("D2 \u672A\u8BBE\u8272 \u2192 null\uFF08\u8D70\u9ED8\u8BA4\u5E95\u8272\uFF09", groupBackgroundOf({}, legend) === null);
  ok("D3 \u672A\u77E5 id \u2192 null\uFF08\u4E0D\u5D29\uFF09", groupBackgroundOf({ background: "nope" }, legend) === null);
  ok("D3.1 default \u9879\u65E0 color \u2192 null\uFF08= \u6E05\u9664\uFF09", groupBackgroundOf({ background: "default" }, legend) === null);
  ok("D3.2 \u2605\u8272\u677F 8 \u9879\uFF08\u7B49\u4EF7\u5C0F\u4E91\u96C0 h7\uFF09", GROUP_BACKGROUND_PALETTE.length === 8, GROUP_BACKGROUND_PALETTE.length);
  ok("D3.3 default \u65E0 color\uFF08= \u6E05\u9664\uFF09", GROUP_BACKGROUND_PALETTE[0].color === void 0);
  ok("D3.4 \u5176\u4F59 7 \u9879\u90FD\u6709 color", GROUP_BACKGROUND_PALETTE.slice(1).every((c) => !!c.color));
  ok(
    "D3.5 \u2605\u8272\u503C\u4E0E\u6E90\u7801\u9010\u5B57\u4E00\u81F4\uFF08olive #8F8030\uFF09",
    GROUP_BACKGROUND_PALETTE.find((c) => c.id === "olive")?.color === "#8F8030"
  );
  ok(
    "D3.6 \u2605\u8272\u503C\u4E0E\u6E90\u7801\u9010\u5B57\u4E00\u81F4\uFF08blue #2B5284\uFF09",
    GROUP_BACKGROUND_PALETTE.find((c) => c.id === "blue")?.color === "#2B5284"
  );
  ok("D3.7 \u80CC\u666F\u900F\u660E\u5EA6 = 0.3\uFF08\u5C0F\u4E91\u96C0\u5B9E\u6D4B\uFF09", GROUP_BACKGROUND_OPACITY === 0.3);
  ok("D3.8 \u53CD\u67E5\uFF1A\u8272\u503C\u5339\u914D\u5230\u5BF9\u5E94\u9879", groupBackgroundOptionOf("#2B5284", legend).id === "blue");
  ok("D3.9 \u53CD\u67E5\uFF1A\u672A\u8BBE\u8272 \u2192 default", groupBackgroundOptionOf(null, legend).id === "default");
  ok("D3.10 \u53CD\u67E5\uFF1A\u672A\u77E5\u8272 \u2192 default", groupBackgroundOptionOf("#123456", legend).id === "default");
  ok("D3.11 \u2605\u62D2\u7EDD url() \u6CE8\u5165", !isSafeGroupBackground("url(javascript:alert(1))"));
  ok("D3.12 \u2605\u62D2\u7EDD var() \u6CE8\u5165", !isSafeGroupBackground("var(--x)"));
  ok("D3.13 \u62D2\u7EDD\u8D85\u957F", !isSafeGroupBackground("#" + "a".repeat(200)));
  ok("D3.14 \u63A5\u53D7\u5408\u6CD5 hex", isSafeGroupBackground("#964243"));
  ok("D3.15 \u63A5\u53D7 rgba", isSafeGroupBackground("rgba(0,0,0,0.3)"));
  ok("D3.16 \u63A5\u53D7 transparent", isSafeGroupBackground("transparent"));
  const rules = strip(read("src/app/editor/business/groupRules.ts"));
  ok("D4 \u2605\u7EC4\u8272\u677F\u72EC\u7ACB\uFF0C\u4E0D\u5F15\u7528 STICKY_COLORS", !/STICKY_COLORS/.test(rules));
  ok("D5 \u2605\u8272\u677F\u5B9A\u4E49\u5728\u89C4\u5219\u5C42\uFF08\u552F\u4E00 owner\uFF09", /GROUP_BACKGROUND_PALETTE/.test(rules));
  ok("D6 \u80CC\u666F\u900F\u660E\u5EA6\u63D0\u6210\u5E38\u91CF", /GROUP_BACKGROUND_OPACITY/.test(rules));
}
{
  const stage = strip(read("src/app/editor/EditorStage.tsx"));
  ok("E1 \u2605\u6709\u6298\u53E0\u52A8\u4F5C toggleGroupCollapsed", /const toggleGroupCollapsed =/.test(stage));
  ok("E2 \u2605\u6709\u80CC\u666F\u8272\u52A8\u4F5C setGroupBackground", /const setGroupBackground =/.test(stage));
  ok("E3 \u6298\u53E0\u52A8\u4F5C\u8D70 groupCollapseGeometry\uFF08\u4E0D\u5728\u89C6\u56FE\u5C42\u7B97\u51E0\u4F55\uFF09", /groupCollapseGeometry\(\{/.test(stage));
  ok("E4 \u4E24\u4E2A\u52A8\u4F5C\u90FD\u5224 canEdit\uFF08\u53EA\u8BFB\u6587\u6863\u4E0D\u53EF\u6539\uFF09", (() => {
    const a = stage.indexOf("const toggleGroupCollapsed");
    const b = stage.indexOf("const setGroupBackground");
    return a > 0 && b > a && /canEdit/.test(stage.slice(a, b)) && /canEdit/.test(stage.slice(b, b + 600));
  })());
  ok("E5 \u5199\u56DE params.business.group\uFF08\u4E0E groupDisplayOf \u540C\u4E00\u4F4D\u7F6E\uFF09", /business\.group = /.test(stage));
  ok("E6 \u6298\u53E0\u4E0E\u80CC\u666F\u8272\u90FD\u63A8\u5230 NodeCard", /onToggleCollapse=/.test(stage) && /onPickGroupBackground=/.test(stage));
}
console.log(`[\u5206\u7EC4\u6298\u53E0+\u80CC\u666F\u8272] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
