// src/app/gallery/AssetLibraryPage.tsx
import { useCallback as useCallback5, useEffect as useEffect6, useMemo as useMemo5, useRef as useRef2, useState as useState6 } from "react";

// src/shared/scopes.ts
var V = { "data-v-11564ed9": "" };

// src/app/gallery/assetIcons.ts
var w = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor">${inner}</svg>`;
var ASSET_ICONS = {
  /** 返回（←） */
  BACK: w('<path d="M224,128a8,8,0,0,1-8,8H59.31l58.35,58.34a8,8,0,0,1-11.32,11.32l-72-72a8,8,0,0,1,0-11.32l72-72a8,8,0,0,1,11.32,11.32L59.31,120H216A8,8,0,0,1,224,128Z"/>'),
  /** 共享（◉） */
  SHARE: w('<path d="M176,160a39.89,39.89,0,0,0-28.62,12.09l-46.1-29.63a39.8,39.8,0,0,0,0-28.92l46.1-29.63a40,40,0,1,0-8.66-13.45l-46.1,29.63a40,40,0,1,0,0,55.82l46.1,29.63A40,40,0,1,0,176,160Zm0-128a24,24,0,1,1-24,24A24,24,0,0,1,176,32ZM64,152a24,24,0,1,1,24-24A24,24,0,0,1,64,152Zm112,72a24,24,0,1,1,24-24A24,24,0,0,1,176,224Z"/>'),
  /** 加号（＋） */
  PLUS: w('<path d="M224,128a8,8,0,0,1-8,8H136v80a8,8,0,0,1-16,0V136H40a8,8,0,0,1,0-16h80V40a8,8,0,0,1,16,0v80h80A8,8,0,0,1,224,128Z"/>'),
  /** 搜索（⌕） */
  SEARCH: w('<path d="M229.66,218.34l-50.07-50.06a88.11,88.11,0,1,0-11.31,11.31l50.06,50.07a8,8,0,0,0,11.32-11.32ZM40,112a72,72,0,1,1,72,72A72.08,72.08,0,0,1,40,112Z"/>'),
  /** 上传（↑） */
  UPLOAD: w('<path d="M224,144v64a8,8,0,0,1-8,8H40a8,8,0,0,1-8-8V144a8,8,0,0,1,16,0v56H208V144a8,8,0,0,1,16,0ZM93.66,77.66,120,51.31v92.69a8,8,0,0,0,16,0V51.31l26.34,26.35a8,8,0,0,0,11.32-11.32l-40-40a8,8,0,0,0-11.32,0l-40,40A8,8,0,0,0,93.66,77.66Z"/>'),
  /** 更多（⋯） */
  MORE: w('<path d="M140,128a12,12,0,1,1-12-12A12,12,0,0,1,140,128ZM56,116a12,12,0,1,0,12,12A12,12,0,0,0,56,116Zm144,0a12,12,0,1,0,12,12A12,12,0,0,0,200,116Z"/>'),
  /** 网格（▦，用于分类标签） */
  GRID: w('<path d="M104,40H56A16,16,0,0,0,40,56v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V56A16,16,0,0,0,104,40Zm0,64H56V56h48Zm96-64H152a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V56A16,16,0,0,0,200,40Zm0,64H152V56h48Zm-96,32H56a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V152A16,16,0,0,0,104,136Zm0,64H56V152h48Zm96-64H152a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V152A16,16,0,0,0,200,136Zm0,64H152V152h48Z"/>'),
  /** 图片 */
  IMAGE: w('<path d="M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40Zm0,16V158.75l-26.07-26.06a16,16,0,0,0-22.63,0l-20,20-44-44a16,16,0,0,0-22.62,0L40,149.37V56ZM40,172l52-52,80,80H40Zm176,28H194.63l-36-36,20-20L216,181.38V200ZM144,100a12,12,0,1,1,12,12A12,12,0,0,1,144,100Z"/>'),
  /** 视频 */
  VIDEO: w('<path d="M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40Zm0,16V158.75l-26.07-26.06a16,16,0,0,0-22.63,0l-20,20-44-44a16,16,0,0,0-22.62,0L40,149.37V56ZM40,172l52-52,80,80H40Zm176,28H194.63l-36-36,20-20L216,181.38V200Z"/>'),
  /** 提示词（≡） */
  PROMPT: w('<path d="M224,128a8,8,0,0,1-8,8H40a8,8,0,0,1,0-16H216A8,8,0,0,1,224,128ZM40,72H216a8,8,0,0,0,0-16H40a8,8,0,0,0,0,16ZM216,184H40a8,8,0,0,0,0,16H216a8,8,0,0,0,0-16Z"/>'),
  /** 工作流 */
  WORKFLOW: w('<path d="M232,56a24,24,0,1,0-32,22.63V96H136V64a8,8,0,0,0-8-8H104V78.63a24,24,0,1,0-16,0V120H56a8,8,0,0,0-8,8v16H30.63a24,24,0,1,0,0,16H48v16a8,8,0,0,0,8,8H88v18.63a24,24,0,1,0,16,0V184h40a8,8,0,0,0,8-8V152h18.63a24,24,0,1,0,0-16H152V72h64v22.63A24,24,0,0,0,232,56Z"/>'),
  /** 关联图片 */
  RELATED: w('<path d="M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40Zm0,16V158.75l-26.07-26.06a16,16,0,0,0-22.63,0l-20,20-44-44a16,16,0,0,0-22.62,0L40,149.37V56Z"/>'),
  /** 音频 */
  AUDIO: w('<path d="M212.92,17.69a8,8,0,0,0-6.86-1.45l-128,32A8,8,0,0,0,72,56V166.08A36,36,0,1,0,88,196V88.19L200,60.19V134.08A36,36,0,1,0,216,164V24A8,8,0,0,0,212.92,17.69Z"/>'),
  /** 编辑（✎） */
  EDIT: w('<path d="M227.31,73.37,182.63,28.68a16,16,0,0,0-22.63,0L36.69,152A15.86,15.86,0,0,0,32,163.31V208a16,16,0,0,0,16,16H92.69A15.86,15.86,0,0,0,104,219.31L227.31,96a16,16,0,0,0,0-22.63ZM92.69,208H48V163.31l88-88L180.69,120ZM192,108.68,147.31,64l24-24L216,84.68Z"/>'),
  /** 排序（⇅） */
  SORT: w('<path d="M120,40V200a8,8,0,0,1-16,0V59.31L73.66,90.34A8,8,0,0,1,62.34,79l40-40A8,8,0,0,1,110,39.1,8.05,8.05,0,0,1,120,40ZM189.66,165.66,152,203.31V56a8,8,0,0,0-16,0V203.31L98.34,165.66a8,8,0,0,0-11.32,11.32l40,40a8,8,0,0,0,11.32,0l40-40A8,8,0,0,0,189.66,165.66Z"/>'),
  /** 全选（☑） */
  CHECK: w('<path d="M173.66,98.34a8,8,0,0,1,0,11.32l-56,56a8,8,0,0,1-11.32,0l-24-24a8,8,0,0,1,11.32-11.32L112,148.69l50.34-50.35A8,8,0,0,1,173.66,98.34ZM224,56V200a16,16,0,0,1-16,16H48a16,16,0,0,1-16-16V56A16,16,0,0,1,48,40H208A16,16,0,0,1,224,56ZM208,56H48V200H208Z"/>'),
  /**
   * 文件（DXF / 文档这类"能打开读"的东西用的图标）。
   * ★ 与上面那些不同：这个是**标的 `Ka` 常量原文逐字照抄**（app-deobfuscated.js，
   *   标的用它表示 file 类资产），不是按 Phosphor 官方形状手写的等价路径。
   */
  FILE: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M213.66,82.34l-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V88A8,8,0,0,0,213.66,82.34ZM160,51.31,188.69,80H160ZM200,216H56V40h88V88a8,8,0,0,0,8,8h48V216Z"/></svg>',
  /* ★ 2026-11-27 资产库重设计新增（Phosphor 官方形状：folder-simple / download-simple / list）*/
  /** 文件夹（左栏画布）*/
  FOLDER: w('<path d="M216,72H131.31L104,44.69A15.86,15.86,0,0,0,92.69,40H40A16,16,0,0,0,24,56V200.62A15.4,15.4,0,0,0,39.38,216H216.89A15.13,15.13,0,0,0,232,200.89V88A16,16,0,0,0,216,72Zm0,128H40V56H92.69l29.65,29.66A8,8,0,0,0,128,88h88Z"/>'),
  /** 下载 */
  DOWNLOAD: w('<path d="M224,144v64a8,8,0,0,1-8,8H40a8,8,0,0,1-8-8V144a8,8,0,0,1,16,0v56H208V144a8,8,0,0,1,16,0Zm-101.66,5.66a8,8,0,0,0,11.32,0l40-40a8,8,0,0,0-11.32-11.32L136,124.69V32a8,8,0,0,0-16,0v92.69L93.66,98.34a8,8,0,0,0-11.32,11.32Z"/>'),
  /** 列表视图 */
  LIST: w('<path d="M224,128a8,8,0,0,1-8,8H40a8,8,0,0,1,0-16H216A8,8,0,0,1,224,128ZM40,72H216a8,8,0,0,0,0-16H40a8,8,0,0,0,0,16ZM216,184H40a8,8,0,0,0,0,16H216a8,8,0,0,0,0-16Z"/>')
};

// src/app/gallery/MaterialConfigTable.tsx
import { useCallback, useEffect as useEffect2, useMemo, useState as useState2 } from "react";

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

// src/app/editor/business/nodeLabels.ts
var LABEL_PRESETS = [
  { id: "canvas_label_preset_pending_check", name: "\u5F85\u6838\u5BF9", color: "#F7A74B", order: 0 },
  { id: "canvas_label_preset_checked", name: "\u5DF2\u6838\u5BF9", color: "#52992E", order: 1 },
  { id: "canvas_label_preset_needs_changes", name: "\u9700\u4FEE\u6539", color: "#F64E4B", order: 2 },
  { id: "canvas_label_preset_final", name: "\u5DF2\u5B9A\u7A3F", color: "#2698FF", order: 3 },
  { id: "canvas_label_preset_focus", name: "\u91CD\u70B9", color: "#9059FF", order: 4 }
];
var LABEL_PALETTE = LABEL_PRESETS.map((p) => p.color);
var PRESET_IDS = new Set(LABEL_PRESETS.map((p) => p.id));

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

// src/app/gallery/configUi.tsx
import { useEffect, useRef, useState } from "react";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
var OP_ICON = {
  edit: /* @__PURE__ */ jsx("svg", { viewBox: "0 0 16 16", width: "14", height: "14", fill: "none", stroke: "currentColor", strokeWidth: "1.4", ...V, children: /* @__PURE__ */ jsx("path", { d: "M10.5 2.5l3 3L6 13H3v-3z", ...V }) }),
  trash: /* @__PURE__ */ jsx("svg", { viewBox: "0 0 16 16", width: "14", height: "14", fill: "none", stroke: "currentColor", strokeWidth: "1.4", ...V, children: /* @__PURE__ */ jsx("path", { d: "M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4", ...V }) }),
  copy: /* @__PURE__ */ jsxs("svg", { viewBox: "0 0 16 16", width: "14", height: "14", fill: "none", stroke: "currentColor", strokeWidth: "1.4", ...V, children: [
    /* @__PURE__ */ jsx("rect", { x: "5", y: "5", width: "8.5", height: "8.5", rx: "1.5", ...V }),
    /* @__PURE__ */ jsx("path", { d: "M3 11V3.5A1 1 0 0 1 4 2.5h7", ...V })
  ] }),
  block: /* @__PURE__ */ jsxs("svg", { viewBox: "0 0 16 16", width: "14", height: "14", fill: "none", stroke: "currentColor", strokeWidth: "1.4", ...V, children: [
    /* @__PURE__ */ jsx("circle", { cx: "8", cy: "8", r: "5.5", ...V }),
    /* @__PURE__ */ jsx("path", { d: "M4.2 11.8l7.6-7.6", ...V })
  ] }),
  undo: /* @__PURE__ */ jsx("svg", { viewBox: "0 0 16 16", width: "14", height: "14", fill: "none", stroke: "currentColor", strokeWidth: "1.4", ...V, children: /* @__PURE__ */ jsx("path", { d: "M5 3L2 6l3 3M2 6h7.5a4 4 0 0 1 0 8H7", ...V }) })
};
function pctText(v) {
  const s = String(v ?? "").trim();
  if (!s) return "";
  const n = Number(s);
  if (!Number.isFinite(n)) return s;
  return n > 0 && n <= 1 ? `${Math.round(n * 1e3) / 10}%` : s;
}
function priceText(v) {
  const s = String(v ?? "").trim();
  if (!s) return "";
  const n = Number(s);
  return Number.isFinite(n) ? n.toFixed(2) : s;
}

// src/app/gallery/MaterialConfigTable.tsx
import { Fragment as Fragment2, jsx as jsx2, jsxs as jsxs2 } from "react/jsx-runtime";
var parseKeywords = (text) => String(text).split(/[,，、\s]+/).map((s) => s.trim()).filter(Boolean);

// src/app/gallery/CategoryConfigTable.tsx
import { useCallback as useCallback2, useEffect as useEffect3, useMemo as useMemo2, useState as useState3 } from "react";
import { Fragment as Fragment3, jsx as jsx3, jsxs as jsxs3 } from "react/jsx-runtime";
function rowToSaveItem(r) {
  return {
    category: r.category,
    system: r.system,
    unit: r.unit,
    process: r.process,
    matchMode: r.matchMode === "includes" ? "includes" : "exact",
    descriptionRule: r.descriptionRule,
    remarkDefaultsKey: r.remarkDefaultsKey,
    operators: {
      ...r.netUsage ? { netUsage: r.netUsage } : {},
      ...r.actualUsage ? { actualUsage: r.actualUsage } : {},
      ...r.unitPrice ? { unitPrice: r.unitPrice } : {},
      ...r.labor === "zero" ? { labor: "zero" } : {}
    }
  };
}
function fieldOf(item, k) {
  if (!item) return "";
  if (k === "netUsage" || k === "actualUsage" || k === "unitPrice" || k === "labor") return String(item.operators?.[k] ?? "");
  return String(item[k] ?? "");
}
function withField(item, k, v) {
  if (k === "netUsage" || k === "actualUsage" || k === "unitPrice" || k === "labor") {
    const ops = { ...item.operators };
    if (v) ops[k] = v;
    else delete ops[k];
    return { ...item, operators: ops };
  }
  return { ...item, [k]: v };
}
var FIELDS = ["system", "unit", "process", "netUsage", "actualUsage", "unitPrice", "descriptionRule", "labor"];
function isRuleDirty(pending, server) {
  if (!server) return true;
  const base = rowToSaveItem(server);
  if (FIELDS.some((k) => fieldOf(pending, k) !== fieldOf(base, k))) return true;
  return (pending.remarkDefaultsKey || "") !== (server.remarkDefaultsKey || "");
}

// src/app/gallery/VocabPanel.tsx
import { useCallback as useCallback3, useEffect as useEffect4, useMemo as useMemo3, useState as useState4 } from "react";

// src/app/editor/business/table/vocab.ts
var SUGGEST_COL_KEYS = ["category", "name", "subPart", "remark", "split", "process"];
var SUGGEST_COLS = SUGGEST_COL_KEYS.map((key) => COL[key]);
var SUGGEST_COL_LABELS = Object.fromEntries(
  SUGGEST_COLS.map((col) => [col, REVIEW_COLUMNS[col]?.zh ?? `\u5217${col}`])
);
function normalizeVocabEdits(raw) {
  const out = { add: {}, del: {} };
  if (!raw || typeof raw !== "object") return out;
  const src = raw;
  for (const k of ["add", "del"]) {
    const group = src[k];
    if (!group || typeof group !== "object") continue;
    const bag = group;
    for (const col of SUGGEST_COLS) {
      const list = Array.isArray(bag[String(col)]) ? bag[String(col)] : [];
      const seen = /* @__PURE__ */ new Set();
      const vals = [];
      for (const x of list) {
        const v = String(x ?? "").trim();
        if (!v || seen.has(v)) continue;
        seen.add(v);
        vals.push(v);
      }
      if (vals.length) out[k][col] = vals;
    }
  }
  return out;
}

// src/app/editor/business/table/vocab-store.ts
var edits = normalizeVocabEdits(null);
var lastSaved = normalizeVocabEdits(null);

// src/app/gallery/VocabPanel.tsx
import { Fragment as Fragment4, jsx as jsx4, jsxs as jsxs4 } from "react/jsx-runtime";

// src/app/gallery/GeneralMaterialsTable.tsx
import { useCallback as useCallback4, useEffect as useEffect5, useMemo as useMemo4, useState as useState5 } from "react";
import { Fragment as Fragment5, jsx as jsx5, jsxs as jsxs5 } from "react/jsx-runtime";
var HEADS = REVIEW_COLUMNS.map((c) => c.zh);
var COL_COUNT = HEADS.length;

// src/app/gallery/AssetLibraryPage.tsx
import { Fragment as Fragment6, jsx as jsx6, jsxs as jsxs6 } from "react/jsx-runtime";
function sizeText(bytes) {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
function timeText(iso, full = false) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n) => String(n).padStart(2, "0");
  const hm = `${p(d.getHours())}:${p(d.getMinutes())}`;
  return full ? `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${hm}` : `${p(d.getMonth() + 1)}/${p(d.getDate())} ${hm}`;
}
function displayNameOf(name) {
  const base = String(name ?? "").replace(/\.[^.]+$/, "");
  const m = base.match(/^(.*)_attr\d+_subject$/);
  return m ? { title: m[1] || base, tag: "\u62A0\u56FE" } : { title: base || String(name ?? ""), tag: "" };
}

// scripts/assert-asset-library.ts
var pass = 0;
var fails = [];
var eq = (name, a, b) => {
  if (JSON.stringify(a) === JSON.stringify(b)) pass += 1;
  else fails.push(`${name}  \u5B9E\u9645=${JSON.stringify(a)} \u671F\u671B=${JSON.stringify(b)}`);
};
eq("1.1 \u62A0\u56FE\u540E\u7F00 \u2192 \u6807\u7B7E", displayNameOf("\u5934\u5C42\u725B\u76AE (2)_attr1_subject.png"), { title: "\u5934\u5C42\u725B\u76AE (2)", tag: "\u62A0\u56FE" });
eq("1.2 \u5176\u5B83\u6570\u5B57\u4E5F\u8BA4", displayNameOf("\u73AF\u4FDD\u677F\u6750_attr12_subject.jpg"), { title: "\u73AF\u4FDD\u677F\u6750", tag: "\u62A0\u56FE" });
eq("1.3 \u666E\u901A\u6587\u4EF6\u53EA\u53BB\u6269\u5C55\u540D", displayNameOf("\u6D77\u7EF5 (3).jpg"), { title: "\u6D77\u7EF5 (3)", tag: "" });
eq("1.4 DXF", displayNameOf("\u4EBA\u9020\u9769.dxf"), { title: "\u4EBA\u9020\u9769", tag: "" });
eq("1.5 \u540D\u5B57\u91CC\u542B attr \u4F46\u4E0D\u662F\u540E\u7F00", displayNameOf("attr1_subject\u8BF4\u660E.docx"), { title: "attr1_subject\u8BF4\u660E", tag: "" });
eq("1.6 \u6CA1\u6709\u6269\u5C55\u540D", displayNameOf("README"), { title: "README", tag: "" });
eq("1.7 \u53EA\u6709\u540E\u7F00\uFF08\u4E0D\u541E\u6210\u7A7A\u540D\uFF09", displayNameOf("_attr1_subject.png"), { title: "_attr1_subject", tag: "\u62A0\u56FE" });
eq("2.1 \u5927\u5C0F MB", sizeText(2.1 * 1024 * 1024), "2.1 MB");
eq("2.2 \u5927\u5C0F KB", sizeText(911 * 1024), "911 KB");
eq("2.3 0 \u4E0D\u663E\u793A", sizeText(0), "");
eq("3.1 \u65E0\u6548\u65F6\u95F4\u4E0D\u663E\u793A", timeText("x"), "");
eq("3.2 \u5B8C\u6574\u65F6\u95F4\u683C\u5F0F", /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(timeText("2026-11-24T15:16:00Z", true)), true);
eq("4.1 \u5229\u7528\u7387 0.92 \u2192 92%", pctText("0.92"), "92%");
eq("4.2 \u5229\u7528\u7387 0.875 \u2192 87.5%", pctText("0.875"), "87.5%");
eq("4.3 \u4E0D\u662F 0~1 \u539F\u6837\uFF08\u4E0D\u731C\uFF09", pctText("92"), "92");
eq("4.4 \u7A7A", pctText(""), "");
eq("4.5 \u975E\u6570\u5B57\u539F\u6837", pctText("\u7EA6\u4E5D\u6210"), "\u7EA6\u4E5D\u6210");
eq("4.6 \u5355\u4EF7\u4E24\u4F4D\u5C0F\u6570", priceText("18"), "18.00");
eq("4.7 \u5355\u4EF7\u975E\u6570\u5B57\u539F\u6837", priceText("\u9762\u8BAE"), "\u9762\u8BAE");
eq("5.1 \u5173\u952E\u8BCD\u5206\u9694\uFF1A\u9017\u53F7/\u987F\u53F7/\u7A7A\u683C", parseKeywords("SG201\uFF0C\u897F\u76AE\u3001 \u725B\u76AE a,b"), ["SG201", "\u897F\u76AE", "\u725B\u76AE", "a", "b"]);
eq("5.2 \u5173\u952E\u8BCD\u7A7A", parseKeywords("  "), []);
{
  const row = {
    category: "\u4EBA\u9020\u9769",
    system: "\u9762\u6599",
    unit: "\u7C73",
    process: "\u88C1\u526A",
    matchMode: "exact",
    netUsage: "areaDivWidth",
    actualUsage: "netDivUtil",
    unitPrice: "asIs",
    labor: "",
    descriptionRule: "remark",
    remarkDefaultsKey: "",
    custom: false,
    note: ""
  };
  const base = rowToSaveItem(row);
  eq("6.1 \u539F\u6837\u4E0D\u7B97\u6539\u52A8", isRuleDirty(base, row), false);
  eq("6.2 \u6539\u5DE5\u5E8F \u2192 \u6539\u52A8", isRuleDirty(withField(base, "process", "\u8F66\u7F1D"), row), true);
  eq("6.3 \u6539\u7B97\u5B50 \u2192 \u6539\u52A8", isRuleDirty(withField(base, "unitPrice", "fromMaterial"), row), true);
  eq("6.4 \u6539\u56DE\u539F\u503C \u2192 \u4E0D\u7B97\u6539\u52A8", isRuleDirty(withField(withField(base, "process", "\u8F66\u7F1D"), "process", "\u88C1\u526A"), row), false);
  eq("6.5 \u670D\u52A1\u5668\u6CA1\u6709 = \u65B0\u589E", isRuleDirty(base, void 0), true);
  eq("6.6 \u8BFB\u7B97\u5B50", fieldOf(base, "netUsage"), "areaDivWidth");
  eq("6.7 \u6E05\u7A7A\u7B97\u5B50\u4ECE operators \u53BB\u6389", "netUsage" in withField(base, "netUsage", "").operators, false);
  eq("6.8 \u4EBA\u5DE5 zero \u8BFB\u5199", fieldOf(withField(base, "labor", "zero"), "labor"), "zero");
  eq("6.9 withField \u4E0D\u6539\u5165\u53C2", fieldOf(base, "process"), "\u88C1\u526A");
  eq("6.10 \u5907\u6CE8\u9ED8\u8BA4\u952E\u53D8\u5316 \u2192 \u6539\u52A8", isRuleDirty({ ...base, remarkDefaultsKey: "sponge" }, row), true);
}
console.log(`
\u8D44\u4EA7\u5E93\u663E\u793A\u53E3\u5F84\uFF1A${pass} \u901A\u8FC7 / ${fails.length} \u5931\u8D25`);
for (const f of fails) console.log(`  \u2717 ${f}`);
if (fails.length) process.exit(1);
