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
function businessRoleOfType(nodeType) {
  if (!nodeType) return null;
  return BUSINESS_ROLE_OF_TYPE[nodeType] ?? null;
}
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
var LABEL_NAME_MAX = 20;
var LABEL_PRESETS = [
  { id: "canvas_label_preset_pending_check", name: "\u5F85\u6838\u5BF9", color: "#F7A74B", order: 0 },
  { id: "canvas_label_preset_checked", name: "\u5DF2\u6838\u5BF9", color: "#52992E", order: 1 },
  { id: "canvas_label_preset_needs_changes", name: "\u9700\u4FEE\u6539", color: "#F64E4B", order: 2 },
  { id: "canvas_label_preset_final", name: "\u5DF2\u5B9A\u7A3F", color: "#2698FF", order: 3 },
  { id: "canvas_label_preset_focus", name: "\u91CD\u70B9", color: "#9059FF", order: 4 }
];
var LABEL_PALETTE = LABEL_PRESETS.map((p) => p.color);
var PRESET_IDS = new Set(LABEL_PRESETS.map((p) => p.id));
function isPresetLabelId(id) {
  return PRESET_IDS.has(id);
}
var HEX3_RE = /^#?([0-9a-fA-F]{3})$/;
var HEX6_RE = /^#?([0-9a-fA-F]{6})$/;
function normalizeLabelColor(input) {
  const t = input.trim();
  if (t.length === 0) return null;
  const m3 = t.match(HEX3_RE);
  if (m3) {
    return "#" + m3[1].split("").map((h) => h + h).join("").toUpperCase();
  }
  const m6 = t.match(HEX6_RE);
  if (m6) {
    const up = m6[1].toUpperCase();
    return t.startsWith("#") ? t.toUpperCase() : "#" + up;
  }
  return null;
}
function listLabels(catalog) {
  const byId = catalog?.byId ?? {};
  const mergedPresets = LABEL_PRESETS.map((p) => byId[p.id] ?? p);
  const customs = [];
  for (const v of Object.values(byId)) {
    if (!PRESET_IDS.has(v.id)) customs.push(v);
  }
  customs.sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return [...mergedPresets, ...customs];
}
function labelsOfNode(catalog, labelRefs) {
  if (!labelRefs) return [];
  const all = listLabels(catalog);
  const byId = new Map(all.map((l) => [l.id, l]));
  const result = [];
  for (const id of Object.keys(labelRefs)) {
    if (labelRefs[id] !== true) continue;
    const l = byId.get(id);
    if (l) result.push(l);
  }
  result.sort((a, b) => a.order - b.order);
  return result;
}
function primaryLabelOf(labels) {
  const first = labels[0];
  if (!first) return null;
  return normalizeLabelColor(first.color) !== null ? first : null;
}
function membershipOf(nodes, nodeIds, labelId) {
  const set = new Set(nodeIds);
  let total = 0;
  let count = 0;
  for (const n of nodes) {
    if (!set.has(n.id)) continue;
    total += 1;
    if (n.labelRefs?.[labelId] === true) count += 1;
  }
  if (total === 0) return "unchecked";
  if (count === 0) return "unchecked";
  if (count === total) return "checked";
  return "indeterminate";
}
function labelUsageCount(nodes, labelId) {
  let c = 0;
  for (const n of nodes) {
    if (n.labelRefs?.[labelId] === true) c += 1;
  }
  return c;
}
function isLabelableNode(node) {
  return node.kind === "group" || businessRoleOfType(node.nodeType) != null;
}
function validateLabelName(labels, name, selfId) {
  const trimmed = name.trim();
  if (trimmed.length === 0) return "\u6807\u7B7E\u540D\u79F0\u4E0D\u80FD\u4E3A\u7A7A";
  if (Array.from(trimmed).length > LABEL_NAME_MAX) return "\u6807\u7B7E\u540D\u79F0\u6700\u591A 20 \u4E2A\u5B57\u7B26";
  const lower = trimmed.toLowerCase();
  for (const l of labels) {
    if (selfId !== void 0 && l.id === selfId) continue;
    if (l.name.trim().toLowerCase() === lower) return "\u5F53\u524D\u753B\u5E03\u5DF2\u5B58\u5728\u540C\u540D\u6807\u7B7E";
  }
  return null;
}
function nextLabelColor(labels) {
  return LABEL_PALETTE[labels.length % LABEL_PALETTE.length];
}
function normalizeLabelRefs(raw) {
  if (!raw || typeof raw !== "object") return void 0;
  const entries = [];
  for (const [k, v] of Object.entries(raw)) {
    if (k && v === true) entries.push([k, true]);
  }
  return entries.length > 0 ? Object.fromEntries(entries) : void 0;
}
function normalizeLabelCatalog(raw) {
  if (!raw || typeof raw !== "object") return void 0;
  const src = raw.byId;
  if (!src || typeof src !== "object" || Array.isArray(src)) return void 0;
  const byId = {};
  for (const [id, item] of Object.entries(src)) {
    if (!id || !item || typeof item !== "object") continue;
    const i = item;
    const name = i.name;
    const colorRaw = i.color;
    const order = i.order;
    if (typeof name !== "string") continue;
    if (name.trim().length === 0) continue;
    const color = typeof colorRaw === "string" ? normalizeLabelColor(colorRaw) : null;
    if (color === null) continue;
    if (typeof order !== "number" || !isFinite(order)) continue;
    byId[id] = { id, name, color, order };
  }
  return Object.keys(byId).length > 0 ? { byId } : void 0;
}
function stamp(n, changed) {
  if (!changed) return n;
  return { ...n, updatedAt: Date.now() };
}
function ensureCatalog(state) {
  const catalog = state.catalog ?? { byId: {} };
  return { catalog, labels: listLabels(catalog) };
}
function createLabel(state, params) {
  const { catalog, labels } = ensureCatalog(state);
  const err = validateLabelName(labels, params.name);
  if (err) throw new Error(err);
  const color = params.color != null ? normalizeLabelColor(params.color) : null;
  if (params.color != null && color === null) throw new Error("\u65E0\u6548\u7684\u989C\u8272\u683C\u5F0F");
  const resolved = color ?? nextLabelColor(labels);
  const maxOrder = labels.reduce((m, l) => Math.max(m, l.order), 0);
  const order = maxOrder + 1;
  const newLabel = { id: params.id, name: params.name.trim(), color: resolved, order };
  const newCatalog = { byId: { ...catalog.byId, [params.id]: newLabel } };
  if (!params.nodeIds || params.nodeIds.length === 0) {
    return { catalog: newCatalog, nodes: state.nodes };
  }
  const set = new Set(params.nodeIds);
  const newNodes = state.nodes.map((n) => {
    if (!set.has(n.id)) return n;
    const refs = { ...n.labelRefs, [params.id]: true };
    return stamp({ ...n, labelRefs: refs }, true);
  });
  return { catalog: newCatalog, nodes: newNodes };
}
function renameLabel(state, id, name) {
  let catalog = state.catalog ?? { byId: {} };
  if (isPresetLabelId(id) && !catalog.byId[id]) {
    const preset = LABEL_PRESETS.find((p) => p.id === id);
    catalog = { byId: { ...catalog.byId, [id]: { ...preset } } };
  }
  const entry = catalog.byId[id];
  if (!entry) throw new Error("\u6807\u7B7E\u4E0D\u5B58\u5728");
  const labels = listLabels(catalog);
  const err = validateLabelName(labels, name, id);
  if (err) throw new Error(err);
  const trimmed = name.trim();
  const newEntry = { ...entry, name: trimmed };
  const newCatalog = { byId: { ...catalog.byId, [id]: newEntry } };
  return { catalog: newCatalog, nodes: state.nodes };
}
function setLabelColor(state, id, color) {
  const normalized = normalizeLabelColor(color);
  if (!normalized) throw new Error("\u65E0\u6548\u7684\u989C\u8272\u683C\u5F0F");
  let catalog = state.catalog ?? { byId: {} };
  if (isPresetLabelId(id) && !catalog.byId[id]) {
    const preset = LABEL_PRESETS.find((p) => p.id === id);
    catalog = { byId: { ...catalog.byId, [id]: { ...preset } } };
  }
  const entry = catalog.byId[id];
  if (!entry) throw new Error("\u6807\u7B7E\u4E0D\u5B58\u5728");
  const newEntry = { ...entry, color: normalized };
  const newCatalog = { byId: { ...catalog.byId, [id]: newEntry } };
  return { catalog: newCatalog, nodes: state.nodes };
}
function setLabelMembership(state, params) {
  const set = new Set(params.nodeIds);
  const newNodes = state.nodes.map((n) => {
    if (!set.has(n.id)) return n;
    if (params.assigned) {
      if (n.labelRefs?.[params.labelId] === true) return n;
      const refs = { ...n.labelRefs, [params.labelId]: true };
      return stamp({ ...n, labelRefs: refs }, true);
    } else {
      if (!n.labelRefs?.[params.labelId]) return n;
      const { [params.labelId]: _, ...rest } = n.labelRefs;
      const newRefs = Object.keys(rest).length > 0 ? rest : void 0;
      return stamp({ ...n, labelRefs: newRefs }, true);
    }
  });
  return { catalog: state.catalog, nodes: newNodes };
}
function deleteLabel(state, id) {
  if (isPresetLabelId(id)) throw new Error("\u9884\u8BBE\u6807\u7B7E\u4E0D\u80FD\u5220\u9664");
  const catalog = state.catalog;
  if (!catalog || !catalog.byId[id]) throw new Error("\u6807\u7B7E\u4E0D\u5B58\u5728");
  const { [id]: _, ...rest } = catalog.byId;
  const newCatalog = Object.keys(rest).length > 0 ? { byId: rest } : void 0;
  const newNodes = state.nodes.map((n) => {
    if (!n.labelRefs?.[id]) return n;
    const { [id]: __, ...left } = n.labelRefs;
    const newRefs = Object.keys(left).length > 0 ? left : void 0;
    return stamp({ ...n, labelRefs: newRefs }, true);
  });
  return { catalog: newCatalog, nodes: newNodes };
}
function newLabelId() {
  const uuid = globalThis.crypto?.randomUUID?.();
  return `canvas_label_${uuid || `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`}`;
}
function applyLabelCommand(state, cmd) {
  switch (cmd.kind) {
    case "create":
      return createLabel(state, { id: newLabelId(), name: cmd.name, color: cmd.color, nodeIds: cmd.nodeIds });
    case "rename":
      return renameLabel(state, cmd.id, cmd.name);
    case "color":
      return setLabelColor(state, cmd.id, cmd.color);
    case "membership":
      return setLabelMembership(state, { labelId: cmd.labelId, nodeIds: cmd.nodeIds, assigned: cmd.assigned });
    case "delete":
      return deleteLabel(state, cmd.id);
  }
}

// src/app/editor/fixedUi.ts
var FIXED_UI_MAX = 1.8;
var MENU_UI_MAX = 3;
var FIXED_UI_PAD = 24;
var MENU_UI_PAD = 8;
function worldUiVars(scale) {
  const e = 1 / Math.max(Number.MIN_VALUE, scale);
  const o = Math.min(FIXED_UI_MAX, e);
  const s = Math.min(MENU_UI_MAX, Math.max(1, e));
  const safeZoom = Math.max(Number.isFinite(scale) && scale > 0 ? scale : 1, 0.01);
  return {
    "--canvas-fixed-ui-scale": String(o),
    "--canvas-fixed-ui-offset": `${FIXED_UI_PAD * o}px`,
    "--canvas-menu-ui-scale": String(s),
    "--canvas-menu-ui-offset": `${MENU_UI_PAD * s}px`,
    "--canvas-label-ui-scale": String(Math.max(1, 0.5 / safeZoom)),
    "--canvas-label-frame-w": `${2 / safeZoom}px`,
    "--canvas-label-action-lift": `${4 / safeZoom}px`
  };
}

// src/app/editor/state/canvasHistory.ts
function deepClone(value) {
  try {
    return structuredClone(value);
  } catch {
    return JSON.parse(JSON.stringify(value));
  }
}
function signature(snapshot) {
  return snapshot ? JSON.stringify(snapshot) : "";
}
var LIMIT = 10;
var CanvasHistory = class {
  constructor() {
    /** 源码 `pu` L41105：撤销栈 */
    this.undoStack = [];
    /** 源码 `np` L41106：重做栈 */
    this.redoStack = [];
    /** 源码 `Td`：上一次快照 */
    this.last = null;
    /** 源码 `Js`：280ms 拖尾定时器 */
    this.timer = 0;
    /** 源码 `sg`：应用快照期间禁止再记录 */
    this.applying = false;
  }
  /** 源码 cf() L50238 */
  snapshot(state) {
    return deepClone({ cards: state.cards, connections: state.connections, nodeLabels: state.nodeLabels });
  }
  /** 源码 Fy() L50263：立即落快照 */
  commit(state) {
    if (this.timer) {
      window.clearTimeout(this.timer);
      this.timer = 0;
    }
    if (this.applying) return;
    const next = this.snapshot(state);
    if (!this.last) {
      this.last = next;
      return;
    }
    if (signature(next) !== signature(this.last)) {
      this.undoStack.push(this.last);
      if (this.undoStack.length > LIMIT) this.undoStack.shift();
      this.redoStack.splice(0);
      this.last = next;
    }
  }
  /** 源码 TA() L50287：280ms 内连续改动静默 */
  schedule(state) {
    if (this.applying) return;
    if (this.timer) window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.commit(state), 280);
  }
  /** 源码 Uy() L50254：清空（切画布时调） */
  reset(state) {
    if (this.timer) {
      window.clearTimeout(this.timer);
      this.timer = 0;
    }
    this.undoStack.splice(0);
    this.redoStack.splice(0);
    this.last = state ? this.snapshot(state) : null;
  }
  /** 源码 LA() L50329：撤销。返回应用哪份快照；没有可撤销的返回 null */
  undo(state) {
    if (this.timer) {
      window.clearTimeout(this.timer);
      this.timer = 0;
    }
    this.commit(state);
    const target = this.undoStack.pop();
    const current = this.snapshot(state);
    if (!target) return null;
    this.redoStack.push(current);
    if (this.redoStack.length > LIMIT) this.redoStack.shift();
    this.last = target;
    return target;
  }
  /** 源码 EA() L50344：重做 */
  redo(state) {
    if (this.timer) {
      window.clearTimeout(this.timer);
      this.timer = 0;
    }
    this.commit(state);
    const target = this.redoStack.pop();
    const current = this.snapshot(state);
    if (!target) return null;
    this.undoStack.push(current);
    if (this.undoStack.length > LIMIT) this.undoStack.shift();
    this.last = target;
    return target;
  }
  /** 供 UI 判断可用性（源码模板里用 pu.length / np.length 禁用按钮） */
  get sizes() {
    return { undo: this.undoStack.length, redo: this.redoStack.length };
  }
  /** 应用快照期间用，避免自己触发自己（源码 sg 的作用） */
  beginApply() {
    this.applying = true;
  }
  endApply() {
    this.applying = false;
  }
};

// src/shared/canvasGraphWire.ts
function toWireGraph(graph) {
  const wire = {
    nodes: graph.cards,
    connections: graph.connections,
    viewport: graph.viewport
  };
  if (graph.nodeLabels) wire.nodeLabels = graph.nodeLabels;
  return wire;
}
function fromWireGraph(wire) {
  const w = wire && typeof wire === "object" ? wire : {};
  const vp = w.viewport;
  const validViewport = vp && typeof vp === "object" && Number.isFinite(Number(vp.scale)) ? { x: Number(vp.x) || 0, y: Number(vp.y) || 0, scale: Number(vp.scale) || 1 } : void 0;
  const graph = {
    cards: Array.isArray(w.nodes) ? w.nodes : [],
    connections: Array.isArray(w.connections) ? w.connections : [],
    viewport: validViewport
  };
  const labels = w.nodeLabels;
  const byId = labels && typeof labels === "object" ? labels.byId : void 0;
  if (byId && typeof byId === "object" && !Array.isArray(byId)) {
    graph.nodeLabels = { byId };
  }
  return graph;
}

// src/app/editor/state/canvasDocContract.ts
function graphToWire(graph) {
  return toWireGraph(graph);
}
function graphFromWire(wire) {
  const graph = fromWireGraph(wire);
  if (graph.nodeLabels === void 0) return graph;
  const nodeLabels = normalizeLabelCatalog(graph.nodeLabels);
  if (nodeLabels) return { ...graph, nodeLabels };
  const { nodeLabels: _dropped, ...rest } = graph;
  return rest;
}

// scripts/assert-labels.ts
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) pass += 1;
  else {
    fail += 1;
    console.log(`  \u2717 ${n}${extra !== void 0 ? "  " + JSON.stringify(extra) : ""}`);
  }
};
{
  const listed = listLabels();
  ok("A1 \u7A7A\u76EE\u5F55\u8FD4\u56DE 5 \u4E2A\u9884\u8BBE", listed.length === 5 && listed.every((l, i) => l.id === LABEL_PRESETS[i].id));
  const cat = {
    byId: { canvas_label_preset_pending_check: { id: "canvas_label_preset_pending_check", name: "\u5DF2\u6539", color: "#000000", order: 99 } }
  };
  const merged = listLabels(cat);
  const p0 = merged.find((l) => l.id === "canvas_label_preset_pending_check");
  ok("A2 \u540C\u540D\u9884\u8BBE\u88AB byId \u8986\u76D6", p0.name === "\u5DF2\u6539" && p0.color === "#000000" && p0.order === 99);
  ok("A3.1 \u9884\u8BBE id \u5224 true", isPresetLabelId("canvas_label_preset_focus"));
  ok("A3.2 \u975E\u9884\u8BBE id \u5224 false", !isPresetLabelId("custom_abc"));
}
{
  const cat = {
    byId: {
      z: { id: "z", name: "Z", color: "#AAAAAA", order: 10 },
      a: { id: "a", name: "A", color: "#AAAAAA", order: 5 },
      same_order_b: { id: "same_order_b", name: "B", color: "#AAAAAA", order: 5 }
    }
  };
  const all = listLabels(cat);
  ok("B1 \u81EA\u5B9A\u4E49\u6309 order \u5347\u5E8F", all[5].id === "a" && all[6].id === "same_order_b" && all[7].id === "z");
  const labeled = labelsOfNode(cat, { z: true, ghost: true });
  ok("B2 \u60AC\u7A7A ref \u8FC7\u6EE4", labeled.length === 1 && labeled[0].id === "z");
  ok("B2.1 ghost ref \u4E0D\u51FA\u73B0\u5728\u7ED3\u679C\u4E2D", !labeled.find((l) => l.id === "ghost"));
  const presetRef = { canvas_label_preset_final: true };
  ok(
    "B3 catalog=undefined + \u9884\u8BBE ref \u2192 \u89E3\u6790\u51FA'\u5DF2\u5B9A\u7A3F'",
    labelsOfNode(void 0, presetRef).length === 1 && labelsOfNode(void 0, presetRef)[0].id === "canvas_label_preset_final"
  );
  ok("B3.1 \u65E0 catalog + \u975E\u9884\u8BBE ref \u2192 \u7A7A", labelsOfNode(void 0, { ghost: true }).length === 0);
  ok("B3.2 \u65E0 refs \u2192 \u7A7A", labelsOfNode(cat, void 0).length === 0);
}
{
  const nodes = [
    { id: "n1", labelRefs: { la: true } },
    { id: "n2", labelRefs: { la: true } },
    { id: "n3", labelRefs: {} }
  ];
  ok("C1 \u5168\u90E8 checked", membershipOf(nodes, ["n1", "n2"], "la") === "checked");
  ok("C2 unchecked\uFF08\u5168\u6CA1\u6253\uFF09", membershipOf(nodes, ["n1", "n3"], "lb") === "unchecked");
  ok("C3 indeterminate", membershipOf(nodes, ["n1", "n2", "n3"], "la") === "indeterminate");
  ok("C4 \u7A7A\u8282\u70B9\u5217\u8868 \u2192 unchecked", membershipOf(nodes, [], "la") === "unchecked");
  ok("C5 labelUsageCount=2", labelUsageCount(nodes, "la") === 2);
  ok("C5.1 \u672A\u7528\u6807\u7B7E=0", labelUsageCount(nodes, "no") === 0);
}
{
  const labels = [
    { id: "existing", name: "\u5DF2\u6709\u6807\u7B7E", color: "#AAAAAA", order: 0 }
  ];
  ok("D1 \u7A7A\u540D\u79F0", validateLabelName(labels, "") === "\u6807\u7B7E\u540D\u79F0\u4E0D\u80FD\u4E3A\u7A7A");
  ok("D1.1 \u7A7A\u683C\u540D\u79F0", validateLabelName(labels, "   ") === "\u6807\u7B7E\u540D\u79F0\u4E0D\u80FD\u4E3A\u7A7A");
  ok("D2 \u8D85 20 \u7801\u70B9", validateLabelName(labels, "123456789012345678901") === "\u6807\u7B7E\u540D\u79F0\u6700\u591A 20 \u4E2A\u5B57\u7B26");
  ok("D2.1 \u6B63\u597D 20 \u7801\u70B9", validateLabelName(labels, "12345678901234567890") === null);
  const emoji19 = "\u{1F3F3}\uFE0F\u200D\u{1F308}\u{1F3F3}\uFE0F\u200D\u{1F308}12345678901234567";
  const emoji20 = "\u{1F600}\u{1F600}\u{1F600}\u{1F600}\u{1F600}\u{1F600}\u{1F600}\u{1F600}\u{1F600}\u{1F600}\u{1F600}\u{1F600}\u{1F600}\u{1F600}\u{1F600}\u{1F600}\u{1F600}\u{1F600}\u{1F600}\u{1F600}";
  ok("D2.2 20 \u4E2A emoji \u5408\u6CD5", validateLabelName(labels, emoji20) === null);
  ok("D2.3 21 \u4E2A emoji \u8D85\u957F", validateLabelName(labels, emoji20 + "\u{1F600}") === "\u6807\u7B7E\u540D\u79F0\u6700\u591A 20 \u4E2A\u5B57\u7B26");
  ok("D3 \u91CD\u540D", validateLabelName(labels, "  \u5DF2\u6709\u6807\u7B7E  ") === "\u5F53\u524D\u753B\u5E03\u5DF2\u5B58\u5728\u540C\u540D\u6807\u7B7E");
  ok("D3.1 \u4E0D\u91CD\u540D", validateLabelName(labels, "\u65B0\u6807\u7B7E") === null);
  ok("D3.2 \u6392\u9664\u81EA\u5DF1", validateLabelName(labels, "\u5DF2\u6709\u6807\u7B7E", "existing") === null);
}
{
  ok("E1 \u5408\u6CD5 #RGB \u2192 #RRGGBB", normalizeLabelColor("#abc") === "#AABBCC");
  ok("E1.1 \u65E0 # \u524D\u7F00 RGB", normalizeLabelColor("abc") === "#AABBCC");
  ok("E2 \u5408\u6CD5 #RRGGBB", normalizeLabelColor("#AABBCC") === "#AABBCC");
  ok("E2.1 \u65E0 # \u524D\u7F00 RRGGBB", normalizeLabelColor("aabbcc") === "#AABBCC");
  ok("E2.2 \u5927\u5C0F\u5199\u6DF7\u5408", normalizeLabelColor("#AaBbCc") === "#AABBCC");
  ok("E3 \u975E\u6CD5 \u2192 null", normalizeLabelColor("red") === null);
  ok("E3.1 \u7A7A \u2192 null", normalizeLabelColor("") === null);
  ok("E3.2 \u8D85\u957F \u2192 null", normalizeLabelColor("#AABBCCDD") === null);
  ok("E3.3 \u975E\u6CD5\u5B57\u7B26 \u2192 null", normalizeLabelColor("#GGGGGG") === null);
}
{
  ok("F1 \u7B2C 0 \u4E2A \u2192 \u7B2C 0 \u8272", nextLabelColor([]) === LABEL_PALETTE[0]);
  ok("F2 \u7B2C 5 \u4E2A \u2192 \u56DE\u5230\u7B2C 0 \u8272", nextLabelColor([{ id: "a", name: "", color: "", order: 0 }, { id: "b", name: "", color: "", order: 1 }, { id: "c", name: "", color: "", order: 2 }, { id: "d", name: "", color: "", order: 3 }, { id: "e", name: "", color: "", order: 4 }]) === LABEL_PALETTE[0]);
  ok("F3 \u7B2C 3 \u4E2A \u2192 \u7B2C 3 \u8272", nextLabelColor([{ id: "a", name: "", color: "", order: 0 }, { id: "b", name: "", color: "", order: 1 }, { id: "c", name: "", color: "", order: 2 }]) === LABEL_PALETTE[3]);
}
{
  const st = { catalog: void 0, nodes: [] };
  const r1 = createLabel(st, { id: "custom_1", name: "\u7D27\u6025", nodeIds: void 0 });
  ok("G1 create \u5165 catalog", r1.catalog?.byId["custom_1"]?.name === "\u7D27\u6025");
  ok("G1.1 \u81EA\u52A8\u53D6\u8272\uFF08\u7B2C 5 \u4E2A=\u56DE\u5230 0\uFF09", r1.catalog?.byId["custom_1"]?.color === LABEL_PALETTE[0]);
  const st2 = { catalog: void 0, nodes: [{ id: "n1" }] };
  const r2 = createLabel(st2, { id: "custom_2", name: "\u7D27\u6025", nodeIds: ["n1"] });
  ok("G1.2 \u5E26 nodeIds \u2192 \u8282\u70B9\u6253\u4E0A ref", r2.nodes[0].labelRefs?.["custom_2"] === true);
  ok("G1.3 \u8282\u70B9 updatedAt \u66F4\u65B0", r2.nodes[0].updatedAt !== void 0);
  let threw = false;
  try {
    createLabel(st, { id: "x", name: "" });
  } catch {
    threw = true;
  }
  ok("G1.4 \u7A7A\u540D\u79F0\u629B\u9519", threw);
}
{
  const cat = { byId: {} };
  const r1 = renameLabel({ catalog: cat, nodes: [] }, "canvas_label_preset_pending_check", "\u65B0\u540D\u79F0");
  ok("G2 rename \u9884\u8BBE\u9996\u6B21\u5199\u5165", r1.catalog?.byId["canvas_label_preset_pending_check"]?.name === "\u65B0\u540D\u79F0");
  ok("G2.1 rename \u4E0D\u4E22\u989C\u8272", r1.catalog?.byId["canvas_label_preset_pending_check"]?.color === "#F7A74B");
  const cat2 = { byId: { a: { id: "a", name: "\u5DF2\u6709", color: "#AAAAAA", order: 0 } } };
  let threw2 = false;
  try {
    renameLabel({ catalog: cat2, nodes: [] }, "canvas_label_preset_checked", "  \u5DF2\u6709  ");
  } catch {
    threw2 = true;
  }
  ok("G2.2 \u91CD\u540D\u629B\u9519", threw2);
}
{
  const cat = { byId: {} };
  const r1 = setLabelColor({ catalog: cat, nodes: [] }, "canvas_label_preset_focus", "#abc");
  ok("G3 setColor \u9884\u8BBE\u9996\u6B21\u5199\u5165", r1.catalog?.byId["canvas_label_preset_focus"]?.color === "#AABBCC");
  let threw = false;
  try {
    setLabelColor({ catalog: cat, nodes: [] }, "canvas_label_preset_focus", "red");
  } catch {
    threw = true;
  }
  ok("G3.1 \u975E\u6CD5\u989C\u8272\u629B\u9519", threw);
}
{
  const cat = { byId: { la: { id: "la", name: "A", color: "#AAAAAA", order: 0 } } };
  const nodes = [{ id: "n1" }, { id: "n2", labelRefs: { la: true } }, { id: "n3" }];
  const r1 = setLabelMembership({ catalog: cat, nodes }, { labelId: "la", nodeIds: ["n1", "n3"], assigned: true });
  ok("G4.1 \u6253\u4E0A \u2192 n1 \u6709 ref", r1.nodes[0].labelRefs?.["la"] === true);
  ok("G4.2 n2 \u4E0D\u53D8\uFF08\u5DF2\u7ECF\u6253\u4E86\uFF09", r1.nodes[1] === nodes[1]);
  ok("G4.3 n1 updatedAt \u66F4\u65B0", r1.nodes[0].updatedAt !== void 0);
  const nodes3 = [{ id: "n1", labelRefs: { la: true } }];
  const r1b = setLabelMembership({ catalog: cat, nodes: nodes3 }, { labelId: "la", nodeIds: ["n1"], assigned: true });
  ok("G4.3a \u5DF2\u6709 ref \u2192 \u518D\u6253\u5F15\u7528\u4E0D\u53D8", r1b.nodes[0] === nodes3[0]);
  const r2 = setLabelMembership({ catalog: cat, nodes }, { labelId: "la", nodeIds: ["n1"], assigned: false });
  ok("G4.4 \u672A\u6253 \u2192 \u4E0D\u53D8", r2.nodes[0] === nodes[0]);
  const nodes2 = [{ id: "n1", labelRefs: { la: true } }];
  const r3 = setLabelMembership({ catalog: cat, nodes: nodes2 }, { labelId: "la", nodeIds: ["n1"], assigned: false });
  ok("G4.5 \u53D6\u6D88 \u2192 labelRefs undefined", r3.nodes[0].labelRefs === void 0);
  ok("G4.6 \u53D6\u6D88\u540E updatedAt \u66F4\u65B0", r3.nodes[0].updatedAt !== void 0);
}
{
  const cat = { byId: { custom_a: { id: "custom_a", name: "A", color: "#AAAAAA", order: 0 } } };
  const nodes = [
    { id: "n1", labelRefs: { custom_a: true } },
    { id: "n2", labelRefs: { custom_a: true, other: true } },
    { id: "n3" }
  ];
  const r = deleteLabel({ catalog: cat, nodes }, "custom_a");
  ok("G5.1 \u5220\u540E catalog \u4E3A\u7A7A", r.catalog === void 0 || Object.keys(r.catalog.byId).length === 0);
  ok("G5.2 n1 ref \u6E05\u6389", r.nodes[0].labelRefs === void 0);
  ok("G5.3 n2 \u53EA\u5269 other", r.nodes[1].labelRefs !== void 0 && r.nodes[1].labelRefs["other"] === true && r.nodes[1].labelRefs["custom_a"] === void 0);
  ok("G5.4 n3 \u4E0D\u53D8", r.nodes[2] === nodes[2]);
}
{
  let threw = false;
  try {
    deleteLabel({ catalog: void 0, nodes: [] }, "canvas_label_preset_focus");
  } catch {
    threw = true;
  }
  ok("U1 \u5220\u9884\u8BBE\u629B\u9519", threw);
}
{
  const cat = { byId: { la: { id: "la", name: "A", color: "#AAAAAA", order: 0 } } };
  const nodes = [{ id: "n1" }, { id: "n2" }];
  const r = setLabelMembership({ catalog: cat, nodes }, { labelId: "la", nodeIds: ["n1"], assigned: true });
  ok("I1 n1 \u53D8\u4E86\uFF08\u6253\u4E0A ref\uFF09", r.nodes[0] !== nodes[0]);
  ok("I2 n2 \u5F15\u7528\u4E0D\u53D8", r.nodes[1] === nodes[1]);
}
{
  ok("J1 refs \u53EA\u4FDD\u7559 true", Object.keys(normalizeLabelRefs({ a: true, b: false, c: "yes" })).length === 1 && normalizeLabelRefs({ a: true })["a"] === true);
  ok("J2 refs \u7A7A \u2192 undefined", normalizeLabelRefs({}) === void 0);
  ok("J3 refs \u975E\u5BF9\u8C61 \u2192 undefined", normalizeLabelRefs(null) === void 0);
  ok("J4 refs \u5168 false \u2192 undefined", normalizeLabelRefs({ a: false }) === void 0);
  ok("J5 refs key \u4E3A\u7A7A \u2192 \u8DF3\u8FC7", normalizeLabelRefs({ "": true }) === void 0);
  ok("J6 \u5408\u6CD5 catalog \u2192 \u4FDD\u7559", normalizeLabelCatalog({ byId: { a: { id: "a", name: "A", color: "#AAAAAA", order: 0 } } })?.byId["a"]?.name === "A");
  ok("J7 \u7F3A\u5C11 name \u2192 \u4E22\u5F03", Object.keys(normalizeLabelCatalog({ byId: { a: { color: "#AAAAAA", order: 0 } } })?.byId ?? {}).length === 0);
  ok("J8 \u975E\u6CD5 color \u2192 \u4E22\u5F03", Object.keys(normalizeLabelCatalog({ byId: { a: { id: "a", name: "A", color: "red", order: 0 } } })?.byId ?? {}).length === 0);
  ok("J9 NaN order \u2192 \u4E22\u5F03", Object.keys(normalizeLabelCatalog({ byId: { a: { id: "a", name: "A", color: "#AAAAAA", order: NaN } } })?.byId ?? {}).length === 0);
  ok("J10 \u6574\u4F53\u975E\u5BF9\u8C61 \u2192 undefined", normalizeLabelCatalog(null) === void 0);
  ok("J11 byId \u975E\u5BF9\u8C61 \u2192 undefined", normalizeLabelCatalog({ byId: "nope" }) === void 0);
  ok("J12 \u7A7A byId \u2192 undefined", normalizeLabelCatalog({ byId: {} }) === void 0);
  ok("J13 color \u4E3A\u7A7A \u2192 \u4E22\u5F03", Object.keys(normalizeLabelCatalog({ byId: { a: { id: "a", name: "A", color: "", order: 0 } } })?.byId ?? {}).length === 0);
  ok("J14 byId \u662F\u6570\u7EC4 \u2192 undefined", normalizeLabelCatalog({ byId: [] }) === void 0);
  ok("J15 name \u7A7A\u4E32\uFF08trim \u540E\uFF09\u2192 \u4E22\u5F03", Object.keys(normalizeLabelCatalog({ byId: { a: { id: "a", name: "   ", color: "#AAAAAA", order: 0 } } })?.byId ?? {}).length === 0);
}
{
  ok("K1 group \u2192 true", isLabelableNode({ kind: "group" }));
  ok("K2 \u666E\u901A\u8282\u70B9\uFF08\u65E0 kind\uFF09\u2192 false", !isLabelableNode({}));
  ok("K3 \u975E\u4E1A\u52A1 \u2192 false", !isLabelableNode({ kind: "card" }));
}
{
  const list = [
    { id: "a", name: "A", color: "#AAAAAA", order: 0 },
    { id: "b", name: "B", color: "#BBBBBB", order: 1 }
  ];
  ok("L1 \u53D6\u7B2C\u4E00\u4E2A", primaryLabelOf(list)?.id === "a");
  ok("L2 \u7A7A\u5217\u8868 \u2192 null", primaryLabelOf([]) === null);
  const badColor = [{ id: "x", name: "X", color: "red", order: 0 }];
  ok("L3 \u989C\u8272\u975E\u6CD5 \u2192 primaryLabelOf=null", primaryLabelOf(badColor) === null);
}
{
  const st = { catalog: void 0, nodes: [] };
  const r = createLabel(st, { id: "c1", name: "\u6D4B\u8BD5", color: "#abc" });
  ok("M1 \u6307\u5B9A\u989C\u8272 \u2192 \u89C4\u8303\u5316\u4E3A #AABBCC", r.catalog?.byId["c1"]?.color === "#AABBCC");
}
{
  const st = { catalog: void 0, nodes: [{ id: "n1" }, { id: "n2" }] };
  const r = createLabel(st, { id: "c2", name: "\u6D4B\u8BD5", nodeIds: ["n1"] });
  ok("N1 n2 \u4E0D\u53D8", r.nodes[1] === st.nodes[1]);
}
{
  const wire = {
    nodes: [{ id: "n1", kind: "group", labelRefs: { c1: true } }],
    connections: [],
    viewport: { x: 0, y: 0, scale: 1 },
    nodeLabels: { byId: { c1: { id: "c1", name: "\u81EA\u5B9A\u4E49", color: "#abc", order: 5 } } }
  };
  const g = graphFromWire(wire);
  ok("W1 \u8BFB\u5165\u4FDD\u7559 nodeLabels \u4E14\u989C\u8272\u89C4\u8303\u5316", g.nodeLabels?.byId.c1?.color === "#AABBCC", g.nodeLabels);
  ok("W1.1 \u8BFB\u5165\u4FDD\u7559\u8282\u70B9 labelRefs", g.cards[0]?.labelRefs?.c1 === true);
  const back = graphToWire(g);
  ok("W2 \u5F80\u8FD4\u4FDD\u7559 nodeLabels", back.nodeLabels?.byId.c1?.name === "\u81EA\u5B9A\u4E49");
  const again = graphToWire(graphFromWire(JSON.parse(JSON.stringify(back))));
  ok("W2.1 JSON \u5F80\u8FD4\u4E24\u6B21\u7A33\u5B9A", JSON.stringify(again) === JSON.stringify(back));
  const old = graphToWire(graphFromWire({ nodes: [], connections: [] }));
  ok("W3 \u8001\u6570\u636E\u5F80\u8FD4\u4E0D\u51FA\u73B0 nodeLabels \u952E", !("nodeLabels" in old));
  for (const [name, bad] of [
    ["\u5B57\u7B26\u4E32", "x"],
    ["\u6570\u7EC4", []],
    ["byId \u4E3A\u6570\u7EC4", { byId: [] }],
    ["\u6761\u76EE\u989C\u8272\u975E\u6CD5", { byId: { c1: { id: "c1", name: "a", color: "red", order: 1 } } }]
  ]) {
    const r = graphFromWire({ nodes: [], connections: [], nodeLabels: bad });
    ok(`W4 \u574F\u5F62\u72B6\u515C\u5E95\uFF1A${name}`, !("nodeLabels" in r), r);
  }
}
{
  const g = globalThis;
  if (!g.window) g.window = { setTimeout: () => 0, clearTimeout: () => {
  } };
  const cat = { byId: { x: { id: "x", name: "X", color: "#AAAAAA", order: 5 } } };
  const h = new CanvasHistory();
  const snap = h.snapshot({ cards: [], connections: [], nodeLabels: cat });
  ok("U1 \u5FEB\u7167\u542B nodeLabels", JSON.stringify(snap.nodeLabels) === JSON.stringify(cat));
  cat.byId.x.name = "\u6539\u4E86";
  ok("U2 \u5FEB\u7167\u662F\u6DF1\u62F7\u8D1D", snap.nodeLabels.byId.x.name === "X");
  const before = { byId: { x: { id: "x", name: "\u65E7", color: "#AAAAAA", order: 5 } } };
  const after = { byId: { x: { id: "x", name: "\u65B0", color: "#AAAAAA", order: 5 } } };
  const h2 = new CanvasHistory();
  h2.commit({ cards: [], connections: [], nodeLabels: before });
  h2.commit({ cards: [], connections: [], nodeLabels: after });
  const target = h2.undo({ cards: [], connections: [], nodeLabels: after });
  ok("U3 \u53EA\u6539\u76EE\u5F55\u4E5F\u80FD\u64A4\u9500\uFF0C\u56DE\u5230\u6539\u4E4B\u524D", target?.nodeLabels?.byId.x.name === "\u65E7", target);
  const redo = h2.redo({ cards: [], connections: [], nodeLabels: before });
  ok("U4 \u91CD\u505A\u56DE\u5230\u6539\u4E4B\u540E", redo?.nodeLabels?.byId.x.name === "\u65B0", redo);
}
{
  const cases = [
    [0.25, "2", "8px", "16px"],
    [0.5, "1", "4px", "8px"],
    [1, "1", "2px", "4px"],
    [2, "1", "1px", "2px"],
    [0, "1", "2px", "4px"],
    [Number.NaN, "1", "2px", "4px"]
  ];
  for (const [s, ui, fw, lift] of cases) {
    const v = worldUiVars(s);
    ok(
      `Z scale=${s}`,
      v["--canvas-label-ui-scale"] === ui && v["--canvas-label-frame-w"] === fw && v["--canvas-label-action-lift"] === lift,
      v
    );
  }
}
{
  const st = { catalog: void 0, nodes: [{ id: "n1" }, { id: "n2" }] };
  const r1 = applyLabelCommand(st, { kind: "create", name: "\u5916\u534F", nodeIds: ["n1"] });
  const created = Object.values(r1.catalog?.byId ?? {})[0];
  ok("R1 create \u751F\u6210 canvas_label_ \u524D\u7F00 id", !!created && created.id.startsWith("canvas_label_") && !isPresetLabelId(created.id), created);
  ok("R1.1 create \u6253\u5230\u6307\u5B9A\u5361", r1.nodes[0].labelRefs?.[created.id] === true && r1.nodes[1] === st.nodes[1]);
  ok("R2 \u4E24\u6B21 newLabelId \u4E0D\u540C", newLabelId() !== newLabelId());
  const r2 = applyLabelCommand(r1, { kind: "membership", labelId: "canvas_label_preset_final", nodeIds: ["n2"], assigned: true });
  ok("R3 membership \u6253\u9884\u8BBE", labelsOfNode(r2.catalog, r2.nodes[1].labelRefs)[0]?.name === "\u5DF2\u5B9A\u7A3F");
  const r3 = applyLabelCommand(r2, { kind: "color", id: "canvas_label_preset_final", color: "#123" });
  ok("R4 \u6539\u9884\u8BBE\u8272 \u2192 \u7269\u5316\u8FDB\u76EE\u5F55", r3.catalog?.byId.canvas_label_preset_final?.color === "#112233");
  const r4 = applyLabelCommand(r3, { kind: "rename", id: created.id, name: "\u5916\u534F\u4EF6" });
  ok("R5 rename", r4.catalog?.byId[created.id]?.name === "\u5916\u534F\u4EF6");
  let threw = "";
  try {
    applyLabelCommand(r4, { kind: "create", name: "\u5916\u534F\u4EF6" });
  } catch (e) {
    threw = e.message;
  }
  ok("R6 \u91CD\u540D create \u629B\u89C4\u5219\u5C42\u6587\u6848", threw === "\u5F53\u524D\u753B\u5E03\u5DF2\u5B58\u5728\u540C\u540D\u6807\u7B7E", threw);
  const r5 = applyLabelCommand(r4, { kind: "delete", id: created.id });
  ok("R7 delete \u6E05 ref \u4E0E\u76EE\u5F55", !r5.catalog?.byId[created.id] && !r5.nodes[0].labelRefs);
}
console.log(`[\u6807\u7B7E\u89C4\u5219\u5C42] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
