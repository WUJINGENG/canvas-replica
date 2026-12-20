var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/app/editor/business/plugin.ts
var BUSINESS_PLUGIN_ID, BUSINESS_NODE_TYPES;
var init_plugin = __esm({
  "src/app/editor/business/plugin.ts"() {
    "use strict";
    BUSINESS_PLUGIN_ID = "infinite-canvas";
    BUSINESS_NODE_TYPES = {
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
  }
});

// src/app/editor/business/businessFlow.ts
var FUTURE_NODE_TYPES, BUSINESS_ROLE_OF_TYPE, BUSINESS_FLOW;
var init_businessFlow = __esm({
  "src/app/editor/business/businessFlow.ts"() {
    "use strict";
    init_plugin();
    FUTURE_NODE_TYPES = {
      contour: BUSINESS_NODE_TYPES.contour,
      nesting: BUSINESS_NODE_TYPES.nesting,
      costing: "infinite-canvas.costing",
      bom: "infinite-canvas.bom"
    };
    BUSINESS_ROLE_OF_TYPE = {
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
    BUSINESS_FLOW = {
      /**
       * 产品主图的下游（2026-12-09 定稿）。
       *
       * 两个出口、两个接收方，语义分工：
       *   · 「产品主图」= 图片 → **BOM 卡**（导出嵌图）
       *   · 「产品规格」= 规格/尺寸/米数/类别 → **变换卡**（提供原始规格做加减）
       *   · 「产品主图 → 模板图片 / DXF」这条链**不用**了（用户口径）：模板图都是单独上传的，
       *     DXF 也没有输入口。
       *
       * 规格之后不再单独连线：变换卡把**加减过尺寸的规格**作为行的上下文
       * （每行 payload 带 spec）随「数据」口一起传给 BOM —— 所以 BOM 只需要
       * 一根数据线 + 一根图片线，不会出现"同两张卡两根规格线"。
       */
      [BUSINESS_NODE_TYPES.productImage]: [BUSINESS_NODE_TYPES.transform, FUTURE_NODE_TYPES.bom],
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
  }
});

// src/app/editor/business/nodeLabels.ts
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
var LABEL_PRESETS, LABEL_PALETTE, PRESET_IDS, HEX3_RE, HEX6_RE;
var init_nodeLabels = __esm({
  "src/app/editor/business/nodeLabels.ts"() {
    "use strict";
    init_businessFlow();
    LABEL_PRESETS = [
      { id: "canvas_label_preset_pending_check", name: "\u5F85\u6838\u5BF9", color: "#F7A74B", order: 0 },
      { id: "canvas_label_preset_checked", name: "\u5DF2\u6838\u5BF9", color: "#52992E", order: 1 },
      { id: "canvas_label_preset_needs_changes", name: "\u9700\u4FEE\u6539", color: "#F64E4B", order: 2 },
      { id: "canvas_label_preset_final", name: "\u5DF2\u5B9A\u7A3F", color: "#2698FF", order: 3 },
      { id: "canvas_label_preset_focus", name: "\u91CD\u70B9", color: "#9059FF", order: 4 }
    ];
    LABEL_PALETTE = LABEL_PRESETS.map((p) => p.color);
    PRESET_IDS = new Set(LABEL_PRESETS.map((p) => p.id));
    HEX3_RE = /^#?([0-9a-fA-F]{3})$/;
    HEX6_RE = /^#?([0-9a-fA-F]{6})$/;
  }
});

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
var DEFAULT_VIEWPORT;
var init_canvasGraphWire = __esm({
  "src/shared/canvasGraphWire.ts"() {
    "use strict";
    DEFAULT_VIEWPORT = { x: 0, y: 0, scale: 1 };
  }
});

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
function graphFromUnknown(raw) {
  if (!raw || typeof raw !== "object") return emptyCanvasGraph();
  return graphFromWire(raw);
}
function emptyCanvasGraph() {
  return { cards: [], connections: [], viewport: { ...DEFAULT_VIEWPORT } };
}
var init_canvasDocContract = __esm({
  "src/app/editor/state/canvasDocContract.ts"() {
    "use strict";
    init_nodeLabels();
    init_canvasGraphWire();
  }
});

// src/app/editor/nodes/table/tableModel.ts
var init_tableModel = __esm({
  "src/app/editor/nodes/table/tableModel.ts"() {
    "use strict";
  }
});

// src/app/editor/business/reviewRows.ts
var REVIEW_COLUMNS, REVIEW_COLUMN_COUNT, COL, REVIEW_HEADERS, FIELD_ORDER;
var init_reviewRows = __esm({
  "src/app/editor/business/reviewRows.ts"() {
    "use strict";
    init_tableModel();
    init_tableModel();
    REVIEW_COLUMNS = [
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
    REVIEW_COLUMN_COUNT = REVIEW_COLUMNS.length;
    COL = Object.fromEntries(REVIEW_COLUMNS.map((column, index) => [column.key, index]));
    REVIEW_HEADERS = REVIEW_COLUMNS.map((column) => column.zh);
    FIELD_ORDER = REVIEW_COLUMNS.filter((column) => column.recognized).map((column) => column.key);
  }
});

// src/app/platform/backend.ts
var backend_exports = {};
__export(backend_exports, {
  COL: () => COL,
  CanvasApiError: () => CanvasApiError,
  DEFAULT_BACKEND_URL: () => DEFAULT_BACKEND_URL,
  REVIEW_COLUMNS: () => REVIEW_COLUMNS,
  REVIEW_COLUMN_COUNT: () => REVIEW_COLUMN_COUNT,
  REVIEW_HEADERS: () => REVIEW_HEADERS,
  backendFetch: () => backendFetch,
  createCostProBackend: () => createCostProBackend,
  createMockBackend: () => createMockBackend,
  fetchAttachmentBytes: () => fetchAttachmentBytes,
  getBackend: () => getBackend,
  getBackendUrl: () => getBackendUrl,
  getToken: () => getToken,
  requestBase: () => requestBase,
  setBackend: () => setBackend,
  setBackendUrl: () => setBackendUrl,
  setToken: () => setToken,
  streamNesting: () => streamNesting,
  subscribeRecognitionTask: () => subscribeRecognitionTask,
  toAttachmentRelPath: () => toAttachmentRelPath
});
function getBackendUrl() {
  const saved = localStorage.getItem(URL_KEY);
  return saved && saved.trim() || DEFAULT_BACKEND_URL;
}
async function backendFetch(input, init) {
  try {
    return await fetch(input, init);
  } catch (reason) {
    if (reason instanceof TypeError) {
      throw new CanvasApiError(`\u65E0\u6CD5\u8FDE\u63A5\u540E\u7AEF\uFF08${describeBackendHost()}\uFF09\uFF0C\u8BF7\u786E\u8BA4\u540E\u7AEF\u5DF2\u542F\u52A8`, 0);
    }
    throw reason;
  }
}
function describeBackendHost() {
  const url = getBackendUrl();
  try {
    return new URL(url).host || url;
  } catch {
    return url;
  }
}
function setBackendUrl(url) {
  localStorage.setItem(URL_KEY, url.trim().replace(/\/$/, ""));
}
function getToken() {
  return localStorage.getItem(TOKEN_KEY) || "";
}
function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token.trim());
}
function toAttachmentRelPath(path) {
  return String(path || "").trim().replace(/^\/?uploads\//, "").replace(/^\/+/, "");
}
async function fetchAttachmentBytes(path) {
  const token = getToken();
  if (!token) throw new CanvasApiError("\u672A\u767B\u5F55\uFF1A\u8BF7\u5148\u767B\u5F55", 401);
  const rel = toAttachmentRelPath(path);
  if (!rel) throw new CanvasApiError("\u9644\u4EF6\u8DEF\u5F84\u4E3A\u7A7A", 400);
  const res = await backendFetch(`${getBackendUrl()}/uploads/${rel}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) throw new CanvasApiError(`\u9644\u4EF6\u8BFB\u53D6\u5931\u8D25\uFF08HTTP ${res.status}\uFF09`, res.status);
  return new Uint8Array(await res.arrayBuffer());
}
function createMockBackend() {
  const projects = [
    { id: "p1", name: "\u65E0\u9650\u753B\u5E03", mine: true },
    { id: "p2", name: "\u57FA\u51C6\u753B\u5E03", mine: true }
  ];
  const assets = [];
  const mockMaterials = [];
  const mockVocabEdits = { add: {}, del: {} };
  const mockGeneralMaterials = [];
  const tasks = /* @__PURE__ */ new Map();
  const mockCanvasDocs = /* @__PURE__ */ new Map();
  const mockGroups = [{ id: "g-default", name: "\u9ED8\u8BA4\u5206\u7EC4", isDefault: true, canvasCount: 2 }];
  return {
    listProjects: async () => projects,
    /** 离线 mock：内存里维护画布表，行为与真实后端同构（新建/复制/删除/改名都能走通） */
    createCanvas: async (input) => {
      const doc = {
        id: `mock-${Date.now().toString(36)}`,
        projectId: "",
        title: input.title ?? "",
        revision: 0,
        access: "owner",
        data: { cards: [], connections: [], viewport: { x: 0, y: 0, scale: 1 } },
        modelNumber: input.modelNumber ?? "",
        supplier: input.supplier || void 0
      };
      mockCanvasDocs.set(doc.id, doc);
      return doc;
    },
    loadCanvas: async (canvasId) => {
      const found = mockCanvasDocs.get(canvasId);
      if (found) return found;
      const doc = {
        id: canvasId,
        projectId: "p1",
        title: "\u57FA\u51C6\u753B\u5E03",
        revision: 0,
        access: "owner",
        data: { cards: [], connections: [], viewport: { x: 0, y: 0, scale: 1 } }
      };
      mockCanvasDocs.set(canvasId, doc);
      return doc;
    },
    saveCanvas: async (doc) => {
      const nextRev = (mockCanvasDocs.get(doc.id)?.revision ?? doc.revision ?? 0) + 1;
      mockCanvasDocs.set(doc.id, { ...doc, revision: nextRev });
      return { revision: nextRev };
    },
    cloneCanvas: async (canvasId) => {
      const src = mockCanvasDocs.get(canvasId);
      const copy = {
        ...src ?? {
          id: canvasId,
          projectId: "",
          title: "\u57FA\u51C6\u753B\u5E03",
          revision: 0,
          access: "owner",
          data: { cards: [], connections: [] }
        },
        id: `mock-${Date.now().toString(36)}`,
        title: `${src?.title ?? "\u57FA\u51C6\u753B\u5E03"}\uFF08\u526F\u672C\uFF09`,
        revision: 0,
        supplier: void 0
      };
      mockCanvasDocs.set(copy.id, copy);
      return copy;
    },
    deleteCanvas: async (canvasId) => {
      mockCanvasDocs.delete(canvasId);
    },
    listTrash: async () => [],
    restoreCanvas: async () => {
    },
    purgeCanvas: async (canvasId) => {
      mockCanvasDocs.delete(canvasId);
    },
    /*
     * 演示模式分组：只有一个默认分组，新建/改名/删除都在内存里走一遍，
     * 保证界面在没后端时也不报错（演示数据本来就不持久化）。
     */
    listGroups: async () => mockGroups.slice(),
    createGroup: async (name) => {
      const g = { id: `g-${Date.now()}`, name, isDefault: false, canvasCount: 0 };
      mockGroups.push(g);
      return g;
    },
    renameGroup: async (groupId, name) => {
      const g = mockGroups.find((x) => x.id === groupId);
      if (!g) throw new CanvasApiError("\u5206\u7EC4\u4E0D\u5B58\u5728", 404);
      if (g.isDefault) throw new CanvasApiError("\u9ED8\u8BA4\u5206\u7EC4\u4E0D\u80FD\u6539\u540D", 400);
      g.name = name;
    },
    deleteGroup: async (groupId) => {
      const g = mockGroups.find((x) => x.id === groupId);
      if (g?.isDefault) throw new CanvasApiError("\u9ED8\u8BA4\u5206\u7EC4\u4E0D\u80FD\u5220\u9664", 400);
      const at = mockGroups.findIndex((x) => x.id === groupId);
      if (at >= 0) mockGroups.splice(at, 1);
    },
    moveCanvases: async (canvasIds, groupId) => {
      canvasIds.forEach((id) => {
        const doc = mockCanvasDocs.get(id);
        if (doc) mockCanvasDocs.set(id, { ...doc, groupId });
      });
      return { moved: canvasIds.length };
    },
    /* 演示模式：没有附件账可查，返回空列表（页面显示"还没有文件"，不编假数据） */
    listCanvasAssets: async () => [],
    renameCanvas: async (canvasId, title) => {
      const cur = mockCanvasDocs.get(canvasId);
      if (!cur) throw new CanvasApiError("\u753B\u5E03\u4E0D\u5B58\u5728", 404);
      mockCanvasDocs.set(canvasId, { ...cur, title, revision: (cur.revision ?? 0) + 1 });
    },
    listAssets: async (scope) => assets.filter((a) => a.scope === scope),
    uploadAsset: async (file) => {
      const a = { id: `a-${Date.now()}`, kind: "image", name: file.name, url: URL.createObjectURL(file), scope: "local" };
      assets.push(a);
      return a;
    },
    submitGeneration: async () => {
      const task = { id: `g-${Date.now()}`, status: "queued", outputs: [] };
      tasks.set(task.id, { ...task, status: "running" });
      return task;
    },
    getGeneration: async (taskId) => tasks.get(taskId) ?? { id: taskId, status: "failed", error: "not found" },
    invoke: async () => void 0,
    login: async (username) => {
      if (!username) throw new CanvasApiError("\u7528\u6237\u540D\u548C\u5BC6\u7801\u4E0D\u80FD\u4E3A\u7A7A", 400);
      return "mock-token";
    },
    isLoggedIn: () => Boolean(getToken()),
    logout: () => setToken(""),
    fetchAttachmentBytes: async () => new Uint8Array(),
    getAiConfig: async () => ({
      vision_model: "",
      text_model: "",
      api_base_url: "",
      temperature: 0.3,
      max_tokens: 8e3,
      has_api_key: false,
      text_provider_id: null,
      vision_provider_id: null
    }),
    saveAiConfig: async () => {
    },
    listAiModels: async () => [],
    listAiProviders: async () => [],
    createAiProvider: async () => ({
      id: "mock",
      name: "",
      api_base_url: "",
      protocol: "openai",
      enabled: true,
      models: [],
      sort: 0,
      has_api_key: false
    }),
    importLocalAiProviders: async () => ({ created: 0, skipped: 0, providers: [] }),
    uploadAttachment: async () => ({ path: "" }),
    uploadReviewReport: async () => {
      throw new Error("\u6F14\u793A\u6A21\u5F0F\u6CA1\u6709\u8BC4\u5BA1\u62A5\u544A\u89E3\u6790");
    },
    parseSheetFile: async () => "",
    listCategorySystems: async () => [],
    cancelRecognitionItem: async () => {
    },
    startRecognition: async () => ({ id: `r-${Date.now()}`, status: "pending" }),
    getRecognitionTask: async (taskId) => ({ id: taskId, status: "done" }),
    getRecognitionTaskPartial: async (taskId) => ({ id: taskId, status: "done", items: [] }),
    /* 演示模式没有真任务：返回空 = 没有需要接管的东西（不是"接管失败"）*/
    listActiveRecognitionTasks: async () => [],
    cancelRecognition: async () => {
    },
    listMaterials: async () => mockMaterials.slice(),
    createMaterial: async (rule) => {
      if (mockMaterials.some((x) => x.category === rule.category && x.name === rule.name)) {
        throw new CanvasApiError(`\u300C${rule.category} / ${rule.name}\u300D\u5DF2\u7ECF\u5B58\u5728\uFF0C\u8BF7\u76F4\u63A5\u7F16\u8F91\u90A3\u6761`, 409);
      }
      const row = {
        id: `m-${mockMaterials.length + 1}`,
        category: rule.category,
        name: rule.name,
        subPart: rule.subPart ?? "",
        remarks: rule.remarks ?? "",
        utilization: rule.utilization ?? "",
        unitPrice: rule.unitPrice ?? "",
        keywords: rule.keywords ?? [],
        source: "manual"
      };
      mockMaterials.push(row);
      return row;
    },
    updateMaterial: async (id, rule) => {
      const at = mockMaterials.findIndex((x) => x.id === id);
      if (at < 0) throw new CanvasApiError("\u89C4\u5219\u4E0D\u5B58\u5728", 404);
      if (mockMaterials.some((x, i) => i !== at && x.category === rule.category && x.name === rule.name)) {
        throw new CanvasApiError("\u6539\u6210\u300C\u7C7B\u522B + \u540D\u79F0\u300D\u540E\u4E0E\u53E6\u4E00\u6761\u91CD\u590D\u4E86", 409);
      }
      const next = {
        ...mockMaterials[at],
        category: rule.category,
        name: rule.name,
        subPart: rule.subPart ?? "",
        remarks: rule.remarks ?? "",
        utilization: rule.utilization ?? "",
        unitPrice: rule.unitPrice ?? "",
        keywords: rule.keywords ?? []
      };
      mockMaterials[at] = next;
      return next;
    },
    deleteMaterial: async (id) => {
      const at = mockMaterials.findIndex((x) => x.id === id);
      if (at < 0) throw new CanvasApiError("\u89C4\u5219\u4E0D\u5B58\u5728", 404);
      mockMaterials.splice(at, 1);
    },
    listCategoryRules: async () => [],
    getCategoryRulesCatalog: async () => ({ labels: { netUsage: {}, actualUsage: {}, unitPrice: {} }, crossRow: { name: "", say: "" }, descriptionRules: {}, systems: [], units: [], processes: [] }),
    saveCategoryRules: async () => ({ count: 0 }),
    /* 候选词：离线调试没有画布可扫，返回空语料 + 空覆盖（界面据此显示"还没有语料"，不编假数据）*/
    getCanvasVocabRows: async () => ({
      canvases: [],
      rows: [],
      truncated: false,
      meta: { canvasTotal: 0, canvasWithRows: 0, rowCount: 0, fallbackTables: 0, truncated: false }
    }),
    getVocabEdits: async () => ({ ...mockVocabEdits }),
    saveVocabEdits: async (data) => {
      mockVocabEdits.add = { ...data?.add || {} };
      mockVocabEdits.del = { ...data?.del || {} };
      return { add: { ...mockVocabEdits.add }, del: { ...mockVocabEdits.del } };
    },
    clearVocabEdits: async () => {
      mockVocabEdits.add = {};
      mockVocabEdits.del = {};
    },
    /* 通用物料：离线也用同一套增删改语义（空库起步，不编假数据）*/
    listGeneralMaterials: async () => {
      const index = /* @__PURE__ */ new Map();
      for (const row of mockGeneralMaterials) {
        const key = row.canvasId || `title:${row.canvasTitle}`;
        let g = index.get(key);
        if (!g) {
          g = { key, canvasId: row.canvasId, label: row.canvasTitle, supplier: row.supplier, productSpec: row.productSpec, sizeM: row.sizeM, category: row.category, rows: [] };
          index.set(key, g);
        }
        g.rows.push(row);
      }
      return [...index.values()];
    },
    listGeneralMaterialSources: async () => {
      return [];
    },
    pullGeneralMaterials: async () => {
      throw new CanvasApiError("\u79BB\u7EBF\u6A21\u5F0F\u6CA1\u6709\u753B\u5E03\u53EF\u626B\u63CF", 400);
    },
    createGeneralMaterial: async (input) => {
      const row = {
        id: `gm-${mockGeneralMaterials.length + 1}`,
        canvasId: input.canvasId ?? "",
        canvasTitle: input.canvasTitle,
        supplier: input.supplier ?? "",
        productSpec: input.productSpec ?? "",
        sizeM: input.sizeM == null || input.sizeM === "" ? null : Number(input.sizeM),
        category: input.category ?? "",
        cells: input.cells,
        source: "manual"
      };
      mockGeneralMaterials.push(row);
      return row;
    },
    updateGeneralMaterial: async (id, input) => {
      const at = mockGeneralMaterials.findIndex((x) => x.id === id);
      if (at < 0) throw new CanvasApiError("\u8BB0\u5F55\u4E0D\u5B58\u5728", 404);
      const next = { ...mockGeneralMaterials[at], ...input, sizeM: input.sizeM == null || input.sizeM === "" ? null : Number(input.sizeM), source: "manual" };
      mockGeneralMaterials[at] = next;
      return next;
    },
    deleteGeneralMaterial: async (id) => {
      const at = mockGeneralMaterials.findIndex((x) => x.id === id);
      if (at < 0) throw new CanvasApiError("\u8BB0\u5F55\u4E0D\u5B58\u5728", 404);
      mockGeneralMaterials.splice(at, 1);
    },
    deleteGeneralMaterialGroup: async (label) => {
      const before = mockGeneralMaterials.length;
      for (let i = mockGeneralMaterials.length - 1; i >= 0; i -= 1) {
        if (mockGeneralMaterials[i].canvasTitle === label) mockGeneralMaterials.splice(i, 1);
      }
      return { deleted: before - mockGeneralMaterials.length };
    }
  };
}
async function requestBase(base, path, init = {}) {
  const token = getToken();
  if (!token) throw new CanvasApiError("\u672A\u767B\u5F55\uFF1A\u8BF7\u5148\u767B\u5F55", 401);
  const res = await backendFetch(`${getBackendUrl()}${base}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...init.headers || {}
    }
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    const rec = json;
    throw new CanvasApiError(rec?.message || `\u8BF7\u6C42\u5931\u8D25\uFF08HTTP ${res.status}\uFF09`, res.status, rec?.currentRevision);
  }
  return json;
}
async function subscribeRecognitionTask(taskId, onEvent, signal) {
  const token = getToken();
  if (!token) throw new CanvasApiError("\u672A\u767B\u5F55\uFF1A\u8BF7\u5148\u767B\u5F55", 401);
  const res = await backendFetch(`${getBackendUrl()}/api/ai/recognize/${encodeURIComponent(taskId)}/events`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "text/event-stream" },
    ...signal ? { signal } : {}
  });
  if (!res.ok || !res.body) {
    throw new CanvasApiError(`\u8BA2\u9605\u8BC6\u522B\u8FDB\u5EA6\u5931\u8D25\uFF08HTTP ${res.status}\uFF09`, res.status);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  try {
    for (; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let cut = buf.indexOf("\n\n");
      while (cut >= 0) {
        const frame = buf.slice(0, cut);
        buf = buf.slice(cut + 2);
        cut = buf.indexOf("\n\n");
        if (!frame || frame.startsWith(":")) continue;
        let name = "message";
        const dataLines = [];
        for (const line of frame.split("\n")) {
          if (line.startsWith("event:")) name = line.slice(6).trim();
          else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
        }
        if (!dataLines.length) continue;
        let payload;
        try {
          payload = JSON.parse(dataLines.join("\n"));
        } catch {
          continue;
        }
        const common = {
          id: String(payload.id ?? taskId),
          status: String(payload.status ?? ""),
          done: Number(payload.done ?? 0),
          total: Number(payload.total ?? 0),
          failed: Number(payload.failed ?? 0),
          error: String(payload.error ?? ""),
          serverAgeMs: Number(payload.server_age_ms ?? 0)
        };
        if (name === "progress") onEvent({ type: "progress", ...common });
        else if (name === "done") {
          onEvent({
            type: "done",
            ...common,
            items: Array.isArray(payload.items) ? payload.items : []
          });
        } else if (name === "error") {
          onEvent({ type: "error", message: String(payload.message ?? "\u8BC6\u522B\u8FDB\u5EA6\u8FDE\u63A5\u51FA\u9519") });
        }
      }
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
    }
  }
}
async function streamNesting(body, onRecord, signal) {
  const token = getToken();
  if (!token) throw new CanvasApiError("\u672A\u767B\u5F55\uFF1A\u8BF7\u5148\u767B\u5F55", 401);
  const res = await backendFetch(`${getBackendUrl()}/api/nesting-stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/x-ndjson",
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(body),
    ...signal ? { signal } : {}
  });
  if (!res.ok || !res.body) {
    throw new CanvasApiError(`\u6392\u6837\u8BF7\u6C42\u5931\u8D25\uFF08HTTP ${res.status}\uFF09`, res.status);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  try {
    for (; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let cut = buf.indexOf("\n");
      while (cut >= 0) {
        const line = buf.slice(0, cut).trim();
        buf = buf.slice(cut + 1);
        cut = buf.indexOf("\n");
        if (!line) continue;
        let record;
        try {
          record = JSON.parse(line);
        } catch {
          continue;
        }
        onRecord(record);
      }
    }
    const tail = buf.trim();
    if (tail) {
      try {
        onRecord(JSON.parse(tail));
      } catch {
      }
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
    }
  }
}
async function requestUpload(path, file, field = "file") {
  const token = getToken();
  if (!token) throw new CanvasApiError("\u672A\u767B\u5F55\uFF1A\u8BF7\u5148\u767B\u5F55", 401);
  const fd = new FormData();
  fd.append(field, file);
  const res = await backendFetch(`${getBackendUrl()}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: fd
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    const rec = json;
    throw new CanvasApiError(rec?.message || `\u4E0A\u4F20\u5931\u8D25\uFF08HTTP ${res.status}\uFF09`, res.status);
  }
  return json;
}
function createCostProBackend(fetchImpl = fetch) {
  const v2 = "/api/v2";
  const api = (path, init) => requestBase(v2, path, init);
  void fetchImpl;
  return {
    async listProjects() {
      const res = await api("/canvas");
      const rows = res.data ?? [];
      return rows.map((r) => ({
        id: r.id,
        name: r.title,
        mine: true,
        updatedAt: r.updated_at,
        // 后端只给数量（不含 graph）；拿不到就当 0，不猜
        cardCount: Number(r.card_count) || 0,
        // 封面 = 该画布的产品主图路径；没有就是空（列表渲染占位）
        thumbnailPath: String(r.thumbnail_path ?? ""),
        groupId: String(r.group_id ?? "")
      }));
    },
    /* ── 画布分组（后端表 canvas_groups；口径见 controllers/v2/canvasController.js）── */
    async listGroups() {
      const res = await api("/canvas/groups");
      return (res?.data ?? []).map((g) => ({
        id: g.id,
        name: g.name,
        isDefault: Boolean(g.is_default),
        canvasCount: Number(g.canvas_count) || 0
      }));
    },
    async createGroup(name) {
      const res = await api("/canvas/groups", { method: "POST", body: JSON.stringify({ name }) });
      const g = res?.data;
      if (!g?.id) throw new CanvasApiError("\u65B0\u5EFA\u5206\u7EC4\u6CA1\u62FF\u5230 id", 500);
      return {
        id: g.id,
        name: g.name,
        isDefault: Boolean(g.is_default),
        canvasCount: Number(g.canvas_count) || 0
      };
    },
    async renameGroup(groupId, name) {
      await api(`/canvas/groups/${encodeURIComponent(groupId)}`, {
        method: "PUT",
        body: JSON.stringify({ name })
      });
    },
    async deleteGroup(groupId, mode) {
      const q = mode ? `?mode=${mode}` : "";
      await api(`/canvas/groups/${encodeURIComponent(groupId)}${q}`, { method: "DELETE" });
    },
    async moveCanvases(canvasIds, groupId) {
      const res = await api("/canvas/move", {
        method: "POST",
        body: JSON.stringify({ ids: canvasIds, groupId })
      });
      return { moved: Number(res?.data?.moved) || 0 };
    },
    async listCanvasAssets() {
      const res = await api("/canvas/assets");
      return (res?.data ?? []).map((g) => ({
        canvasId: g.canvasId,
        canvasTitle: g.canvasTitle || "\u672A\u547D\u540D\u753B\u5E03",
        updatedAt: g.updatedAt,
        files: g.files ?? []
      }));
    },
    async createCanvas(input) {
      const res = await api("/canvas", {
        method: "POST",
        body: JSON.stringify({
          title: input.title ?? "",
          modelNumber: input.modelNumber ?? "",
          supplier: input.supplier ?? ""
        })
      });
      const doc = res?.data ?? {};
      return {
        id: String(doc.id ?? ""),
        projectId: "",
        title: String(doc.title ?? ""),
        revision: Number(doc.revision) || 0,
        access: "owner",
        data: graphFromUnknown(doc.graph),
        modelNumber: String(doc.model_number ?? ""),
        supplier: doc.supplier || void 0,
        meta: doc.meta ?? void 0
      };
    },
    async loadCanvas(canvasId) {
      const res = await api(`/canvas/${encodeURIComponent(canvasId)}`);
      const doc = res?.data ?? {};
      return {
        id: String(doc.id ?? canvasId),
        projectId: String(doc.project_id ?? ""),
        title: String(doc.title ?? ""),
        revision: Number(doc.revision) || 0,
        access: "owner",
        data: graphFromUnknown(doc.graph),
        modelNumber: String(doc.model_number ?? ""),
        supplier: doc.supplier || void 0,
        meta: doc.meta ?? void 0
      };
    },
    async saveCanvas(doc) {
      const res = await api(`/canvas/${encodeURIComponent(doc.id)}`, {
        method: "PUT",
        body: JSON.stringify({
          // ★ 乐观锁：后端缺这个字段直接 400，与库里不一致 409
          revision: doc.revision ?? 0,
          title: doc.title,
          modelNumber: doc.modelNumber ?? "",
          supplier: doc.supplier ?? "",
          meta: doc.meta ?? {},
          graph: graphToWire(doc.data)
        })
      });
      return { revision: Number(res?.data?.revision) || (doc.revision ?? 0) + 1 };
    },
    async cloneCanvas(canvasId) {
      await api(`/canvas/${encodeURIComponent(canvasId)}/clone`, { method: "POST" });
      const list = await api("/canvas");
      const rows = Array.isArray(list?.data) ? list.data : [];
      const newId = String(rows[0]?.id ?? "");
      if (!newId) throw new CanvasApiError("\u590D\u5236\u6210\u529F\u4F46\u62FF\u4E0D\u5230\u65B0\u753B\u5E03 id", 500);
      const self = this;
      return self.loadCanvas(newId);
    },
    async deleteCanvas(canvasId) {
      await api(`/canvas/${encodeURIComponent(canvasId)}`, { method: "DELETE" });
    },
    async listTrash() {
      const res = await api("/canvas/trash");
      const rows = res?.canvases ?? res?.data ?? [];
      return rows.map((r) => ({
        id: r.id,
        name: r.title,
        mine: true,
        updatedAt: r.updated_at,
        cardCount: Number(r.card_count) || 0,
        thumbnailPath: ""
      }));
    },
    async restoreCanvas(canvasId) {
      await api(`/canvas/${encodeURIComponent(canvasId)}/restore`, { method: "POST" });
    },
    async purgeCanvas(canvasId) {
      await api(`/canvas/${encodeURIComponent(canvasId)}/purge`, { method: "DELETE" });
    },
    async renameCanvas(canvasId, title) {
      const self = this;
      const doc = await self.loadCanvas(canvasId);
      await self.saveCanvas({ ...doc, title });
    },
    async listAssets(scope) {
      void scope;
      return [];
    },
    async uploadAsset(file) {
      const res = await requestUpload("/api/ai/attachments", file);
      return {
        id: res.path ?? file.name,
        kind: "image",
        name: res.name ?? file.name,
        url: res.path ?? "",
        scope: "local"
      };
    },
    async submitGeneration() {
      throw new CanvasApiError("\u672C\u9879\u76EE\u6682\u672A\u63A5\u5165\u751F\u6210\u63A5\u53E3", 501);
    },
    async getGeneration() {
      throw new CanvasApiError("\u672C\u9879\u76EE\u6682\u672A\u63A5\u5165\u751F\u6210\u63A5\u53E3", 501);
    },
    async invoke(command, args) {
      void command;
      void args;
      return void 0;
    },
    /* ── 登录 ── */
    async login(username, password) {
      const res = await backendFetch(`${getBackendUrl()}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.data?.token) {
        throw new CanvasApiError(json?.message || `\u767B\u5F55\u5931\u8D25\uFF08HTTP ${res.status}\uFF09`, res.status);
      }
      return json.data.token;
    },
    isLoggedIn() {
      return Boolean(getToken());
    },
    logout() {
      setToken("");
    },
    /* ── 业务链路 ── */
    async uploadAttachment(file) {
      const res = await requestUpload("/api/ai/attachments", file);
      const path = res.data?.path ?? res.path ?? "";
      return { path, ...res.data ?? {} };
    },
    async uploadReviewReport(canvasId, file) {
      const res = await requestUpload(
        `${v2}/canvas/${encodeURIComponent(canvasId)}/review-report`,
        file
      );
      if (!res?.data?.canvas) throw new Error("\u8BC4\u5BA1\u62A5\u544A\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u753B\u5E03\u6570\u636E");
      return res.data;
    },
    async parseSheetFile(file) {
      const res = await requestUpload(`${v2}/sheet/parse-file`, file);
      if (!res?.success) throw new Error("\u8868\u683C\u89E3\u6790\u5931\u8D25\uFF08\u540E\u7AEF\u672A\u8FD4\u56DE success\uFF09");
      return String(res.data?.text ?? "");
    },
    async listCategorySystems() {
      const res = await api("/category-systems");
      return Array.isArray(res?.data) ? res.data : [];
    },
    async cancelRecognitionItem(taskId, itemId) {
      await requestBase("/api", `/ai/recognize/${encodeURIComponent(taskId)}/cancel-item`, {
        method: "POST",
        body: JSON.stringify({ itemId })
      });
    },
    async startRecognition(payload) {
      const res = await requestBase("/api", "/ai/recognize", {
        method: "POST",
        body: JSON.stringify({
          canvasId: payload.canvasId ?? null,
          modelNumber: payload.modelNumber,
          prompt: payload.prompt ?? "",
          images: payload.images,
          reExtractOf: payload.reExtractOf ?? null
        })
      });
      return res.data ?? { id: "", status: "pending" };
    },
    async getRecognitionTask(taskId) {
      const res = await requestBase("/api", `/ai/recognize/${encodeURIComponent(taskId)}?full=1`);
      return res.data ?? { id: taskId, status: "unknown" };
    },
    /**
     * ★ 2026-11-19 **边出边写**用的轻量查询（用户口径：每张完成就要看得见，不等到整批结束）。
     *
     * 后端：GET /ai/recognize/:taskId?partial=1
     *   —— 后端每张图完成就把轻量条目 append 进 items（recognitionTaskController
     *      的 appendPartialItem，只放 rawText/error/reasoning，**不放 image**，
     *      避免一张几 MB 把数据库压垮 —— 那是踩过的坑）。
     *
     * 为什么必须用它：终态 SSE 才带完整 items，若只在终态写回，
     *   跑到 16/17 时节点里**一条结果都没有** → 此时刷新，17 张全被判"需要识别"→ 从头重跑。
     */
    async getRecognitionTaskPartial(taskId) {
      const res = await requestBase(
        "/api",
        `/ai/recognize/${encodeURIComponent(taskId)}?partial=1`
      );
      return res.data ?? { id: taskId, status: "unknown", items: [] };
    },
    /**
     * ★ 2026-11-19 刷新接管：列出本画布还在跑的识别任务。
     * 后端 GET /ai/recognize/tasks?canvasId=&status=pending,running
     * 路由已注册在 /:taskId 之前，不会被当成 taskId 匹配。
     */
    async listActiveRecognitionTasks(opts) {
      const status = (opts.statuses ?? ["pending", "running"]).join(",");
      const qs = `?canvasId=${encodeURIComponent(opts.canvasId)}&status=${encodeURIComponent(status)}`;
      const res = await requestBase("/api", `/ai/recognize/tasks${qs}`);
      return res.data ?? [];
    },
    async getAiConfig() {
      const res = await requestBase("/api", "/ai/config");
      return res.data ?? {
        vision_model: "",
        text_model: "",
        api_base_url: "",
        temperature: 0.3,
        max_tokens: 8e3,
        has_api_key: false,
        text_provider_id: null,
        vision_provider_id: null
      };
    },
    async saveAiConfig(input) {
      await requestBase("/api", "/ai/config", {
        method: "POST",
        body: JSON.stringify({
          vision_model: input.vision_model,
          text_model: input.text_model,
          api_key: input.api_key ?? "",
          api_base_url: input.api_base_url,
          temperature: input.temperature ?? 0.3,
          max_tokens: input.max_tokens ?? 8e3,
          text_provider_id: input.text_provider_id,
          vision_provider_id: input.vision_provider_id
        })
      });
    },
    async listAiModels(input) {
      const res = await requestBase("/api", "/ai/models", {
        method: "POST",
        body: JSON.stringify({
          apiBaseUrl: input?.apiBaseUrl,
          apiKey: input?.apiKey,
          providerId: input?.providerId
        })
      });
      return res.data?.models ?? [];
    },
    async listAiProviders() {
      const res = await requestBase("/api", "/ai/providers");
      return Array.isArray(res.data) ? res.data : [];
    },
    async createAiProvider(input) {
      const res = await requestBase("/api", "/ai/providers", {
        method: "POST",
        body: JSON.stringify({
          name: input.name,
          api_base_url: input.api_base_url,
          api_key: input.api_key,
          protocol: input.protocol ?? "openai",
          enabled: input.enabled !== false,
          models: input.models ?? []
        })
      });
      if (!res.data) throw new CanvasApiError("\u521B\u5EFA\u7F51\u5173\u5931\u8D25", 500);
      return res.data;
    },
    async importLocalAiProviders(sites) {
      const res = await requestBase(
        "/api",
        "/ai/providers/import-local",
        { method: "POST", body: JSON.stringify({ sites }) }
      );
      return res.data ?? { created: 0, skipped: 0, providers: [] };
    },
    async fetchAttachmentBytes(path) {
      return fetchAttachmentBytes(path);
    },
    async cancelRecognition(taskId) {
      await requestBase("/api", `/ai/recognize/${encodeURIComponent(taskId)}/cancel`, { method: "POST" });
    },
    async listMaterials() {
      const res = await api("/materials");
      return Array.isArray(res?.data) ? res.data : [];
    },
    /* ── 材料字典的维护接口（后端一直有，2026-11-13 才补上前端调用）──
     * 出错时 requestBase 会抛 CanvasApiError(message, status)，
     * message 直接来自后端（如"这个类别 + 名称字典里已经有了一条…"），界面可直接显示。 */
    async createMaterial(rule) {
      const res = await api("/materials", {
        method: "POST",
        body: JSON.stringify(rule)
      });
      if (!res?.data) throw new CanvasApiError("\u65B0\u589E\u6750\u6599\u6CA1\u6709\u8FD4\u56DE\u6570\u636E", 500);
      return res.data;
    },
    async updateMaterial(id, rule) {
      const res = await api(`/materials/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify(rule)
      });
      if (!res?.data) throw new CanvasApiError("\u4FEE\u6539\u6750\u6599\u6CA1\u6709\u8FD4\u56DE\u6570\u636E", 500);
      return res.data;
    },
    async deleteMaterial(id) {
      await api(`/materials/${encodeURIComponent(id)}`, { method: "DELETE" });
    },
    /* ── 类别计算规则：GET/PUT /category-rules*（categoryRulesController）──
     * 注意：保存是**覆盖式**（把整份自定义列表替换掉），所以前端必须提交完整列表，
     * 不能只提交改动的那一条。 */
    async listCategoryRules() {
      const res = await api("/category-rules");
      return Array.isArray(res?.data) ? res.data : [];
    },
    async getCategoryRulesCatalog() {
      const res = await api("/category-rules/catalog");
      if (!res?.data) throw new CanvasApiError("\u540E\u7AEF\u672A\u8FD4\u56DE\u7B97\u5B50\u6E05\u5355", 500);
      return res.data;
    },
    async saveCategoryRules(rules) {
      const res = await api("/category-rules", {
        method: "PUT",
        body: JSON.stringify({ rules })
      });
      return { count: res?.data?.count ?? 0 };
    },
    /* ── 候选词：语料走 /api/v2，人工覆盖走 /api（后端就注册在这两个前缀下）──
     * ⚠ 覆盖层是**整份替换**语义（PUT body {data} → 后端 normalize 后 UPSERT 一行），
     *   所以调用方必须提交完整覆盖，不能只提交改动的那一条。 */
    async getCanvasVocabRows() {
      const res = await api("/canvas-vocab-rows");
      const d = res?.data;
      return {
        canvases: Array.isArray(d?.canvases) ? d.canvases : [],
        rows: Array.isArray(d?.rows) ? d.rows : [],
        truncated: Boolean(d?.truncated),
        meta: d?.meta ?? { canvasTotal: 0, canvasWithRows: 0, rowCount: 0, fallbackTables: 0, truncated: false }
      };
    },
    async getVocabEdits() {
      const res = await requestBase("/api", "/ai/review-vocab-edits");
      return { add: res?.data?.add ?? {}, del: res?.data?.del ?? {} };
    },
    async saveVocabEdits(data) {
      const res = await requestBase("/api", "/ai/review-vocab-edits", {
        method: "PUT",
        body: JSON.stringify({ data })
      });
      return { add: res?.data?.add ?? {}, del: res?.data?.del ?? {} };
    },
    async clearVocabEdits() {
      await requestBase("/api", "/ai/review-vocab-edits", { method: "DELETE" });
    },
    /* ── 通用物料：/general-materials*（generalMaterialsController）──
     * 分组在后端算（按画布），前端不再自己 group 一遍 —— 避免两处分组口径漂移。 */
    async listGeneralMaterials() {
      const res = await api("/general-materials");
      return Array.isArray(res?.data?.groups) ? res.data.groups : [];
    },
    async listGeneralMaterialSources() {
      const res = await api("/general-materials/sources");
      return Array.isArray(res?.data?.sources) ? res.data.sources : [];
    },
    async pullGeneralMaterials(scope) {
      const body = scope?.supplier && scope?.title ? { supplier: scope.supplier, title: scope.title } : void 0;
      const res = await api(
        "/general-materials/pull",
        { method: "POST", ...body ? { body: JSON.stringify(body) } : null }
      );
      return res?.data ?? { inserted: 0, canvases: 0, canvasesWithRows: 0, sheets: 0, skippedNoIdentity: 0, scoped: false };
    },
    async createGeneralMaterial(input) {
      const res = await api("/general-materials", {
        method: "POST",
        body: JSON.stringify(input)
      });
      if (!res?.data) throw new CanvasApiError("\u65B0\u589E\u901A\u7528\u7269\u6599\u6CA1\u6709\u8FD4\u56DE\u6570\u636E", 500);
      return res.data;
    },
    async updateGeneralMaterial(id, input) {
      const res = await api(`/general-materials/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify(input)
      });
      if (!res?.data) throw new CanvasApiError("\u4FEE\u6539\u901A\u7528\u7269\u6599\u6CA1\u6709\u8FD4\u56DE\u6570\u636E", 500);
      return res.data;
    },
    async deleteGeneralMaterial(id) {
      await api(`/general-materials/${encodeURIComponent(id)}`, { method: "DELETE" });
    },
    async deleteGeneralMaterialGroup(label) {
      const res = await api(`/general-materials/group/${encodeURIComponent(label)}`, {
        method: "DELETE"
      });
      return { deleted: res?.data?.deleted ?? 0 };
    }
  };
}
function getBackend() {
  if (!current) {
    current = createCostProBackend();
  }
  return current;
}
function setBackend(next) {
  current = next;
}
var CanvasApiError, URL_KEY, TOKEN_KEY, DEFAULT_BACKEND_URL, current;
var init_backend = __esm({
  "src/app/platform/backend.ts"() {
    "use strict";
    init_canvasDocContract();
    init_reviewRows();
    CanvasApiError = class extends Error {
      constructor(message, status, currentRevision) {
        super(message);
        this.name = "CanvasApiError";
        this.status = status;
        this.currentRevision = currentRevision;
      }
    };
    URL_KEY = "canvas-backend-url";
    TOKEN_KEY = "canvas-backend-token";
    DEFAULT_BACKEND_URL = "http://127.0.0.1:3001";
    current = null;
  }
});

// scripts/assert-backend-fetch.ts
import { readFileSync } from "node:fs";
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) pass += 1;
  else {
    fail += 1;
    console.log(`  \u2717 ${n}${extra !== void 0 ? "  " + JSON.stringify(extra) : ""}`);
  }
};
var store = /* @__PURE__ */ new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => void store.set(k, String(v)),
  removeItem: (k) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0
};
var { createCostProBackend: createCostProBackend2, CanvasApiError: CanvasApiError2, backendFetch: backendFetch2, setBackendUrl: setBackendUrl2 } = await Promise.resolve().then(() => (init_backend(), backend_exports));
var realFetch = globalThis.fetch;
var setFetch = (impl) => {
  globalThis.fetch = impl;
};
{
  setFetch((async () => {
    throw new TypeError("Failed to fetch");
  }));
  let err = null;
  await createCostProBackend2().login("canvas_replica", "x").catch((e2) => err = e2);
  const e = err;
  ok("A1 \u767B\u5F55\uFF1A\u7F51\u7EDC\u5931\u8D25\u629B CanvasApiError", e instanceof CanvasApiError2, String(err));
  ok("A2 \u63D0\u793A\u542B\u9ED8\u8BA4\u5730\u5740 127.0.0.1:3001", !!e && e.message === "\u65E0\u6CD5\u8FDE\u63A5\u540E\u7AEF\uFF08127.0.0.1:3001\uFF09\uFF0C\u8BF7\u786E\u8BA4\u540E\u7AEF\u5DF2\u542F\u52A8", e?.message);
  ok("A3 status=0\uFF08\u65E0 HTTP \u54CD\u5E94\uFF09", e?.status === 0);
  ok("A4 \u4E0D\u518D\u51FA\u73B0\u82F1\u6587 Failed to fetch", !!e && !/Failed to fetch/i.test(e.message));
  let err2 = null;
  await backendFetch2("http://127.0.0.1:3001/x").catch((x) => err2 = x);
  ok("A5 backendFetch \u76F4\u63A5\u8C03\u7528\u540C\u6837\u8F6C\u6362", err2 instanceof CanvasApiError2);
}
{
  const abort = new DOMException("The operation was aborted.", "AbortError");
  setFetch((async () => {
    throw abort;
  }));
  let err = null;
  await backendFetch2("http://127.0.0.1:3001/x").catch((x) => err = x);
  ok("B1 AbortError \u539F\u6837\u629B\u51FA", err === abort);
}
{
  setFetch((async () => new Response(JSON.stringify({ message: "\u7528\u6237\u540D\u6216\u5BC6\u7801\u9519\u8BEF" }), {
    status: 401,
    headers: { "Content-Type": "application/json" }
  })));
  let err = null;
  await createCostProBackend2().login("canvas_replica", "bad").catch((e2) => err = e2);
  const e = err;
  ok("C1 \u767B\u5F55 401 \u4ECD\u663E\u793A\u540E\u7AEF\u539F\u8BDD", e?.message === "\u7528\u6237\u540D\u6216\u5BC6\u7801\u9519\u8BEF" && e?.status === 401, e?.message);
  setFetch(realFetch);
  let err2 = null;
  await createCostProBackend2().listProjects().catch((x) => err2 = x);
  ok("C2 \u65E0 token \u4ECD\u662F\u300C\u672A\u767B\u5F55\uFF1A\u8BF7\u5148\u767B\u5F55\u300D", err2?.message === "\u672A\u767B\u5F55\uFF1A\u8BF7\u5148\u767B\u5F55", err2?.message);
}
{
  setBackendUrl2("http://192.168.1.5:4000/");
  setFetch((async () => {
    throw new TypeError("Failed to fetch");
  }));
  let err = null;
  await backendFetch2("x").catch((x) => err = x);
  ok("D1 \u63D0\u793A\u91CC\u7684\u5730\u5740\u8DDF\u968F setBackendUrl", err?.message.includes("192.168.1.5:4000") === true, err?.message);
}
{
  const src = readFileSync("src/app/platform/backend.ts", "utf8");
  const direct = src.split(/\r?\n/).filter((l) => /\bfetch\(/.test(l) && !/^\s*(\*|\/\/)/.test(l));
  ok("E1 backend.ts \u53EA\u5269 backendFetch \u5185\u90E8\u4E00\u5904 fetch(", direct.length === 1, direct);
}
setFetch(realFetch);
console.log(fail === 0 ? `\u2713 assert-backend-fetch \u5168\u90E8\u901A\u8FC7\uFF08${pass} \u9879\uFF09` : `\u2717 assert-backend-fetch \u5931\u8D25 ${fail} \u9879\uFF08\u901A\u8FC7 ${pass}\uFF09`);
process.exit(fail === 0 ? 0 : 1);
