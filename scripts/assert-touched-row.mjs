// scripts/assert-touched-row.ts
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

// src/app/editor/business/types.ts
function businessOf(node) {
  const params = node.params;
  const biz = params?.business;
  if (!biz || typeof biz !== "object" || Array.isArray(biz)) return null;
  const data = biz;
  return typeof data.role === "string" && data.role ? data : null;
}
function withBusiness(node, patch) {
  const params = node.params ?? {};
  assertNoLegacyBusinessKeys(params, "withBusiness");
  const prev = businessOf(node) ?? {};
  const next = { ...prev, ...patch };
  const cleanParams = { ...params, business: next };
  for (const k of LEGACY_BUSINESS_KEYS) delete cleanParams[k];
  return {
    ...node,
    params: cleanParams,
    updatedAt: Date.now()
  };
}
var LEGACY_BUSINESS_KEYS = ["businessRole", "businessAttachment", "businessDxf", "businessReviewRows"];
function assertNoLegacyBusinessKeys(params, where) {
  if (!params) return;
  for (const k of LEGACY_BUSINESS_KEYS) {
    if (k in params) {
      throw new Error(
        `[\u4E1A\u52A1\u5951\u7EA6] ${where} \u5F80 params \u4E0A\u5199\u4E86\u65E7\u5B57\u6BB5 "${k}"\u3002\u4E1A\u52A1\u6570\u636E\u5FC5\u987B\u5199\u5728 params.business \u91CC\uFF08\u7528 withBusiness\uFF09\uFF0C\u65E7\u5B57\u6BB5\u4E0D\u4F1A\u88AB\u4EFB\u4F55\u8BFB\u53D6\u65B9\u8BFB\u5230\u3002`
      );
    }
  }
}

// src/app/editor/nodes/table/tableModel.ts
var TABLE_MAX_COLUMNS = 200;
var TABLE_MAX_ROWS = 5e3;
var TABLE_MAX_CELL_CHARS = 2e4;
function protocolParamsOf(node) {
  return node.params?.protocolParams ?? {};
}
function normalizeBox(raw) {
  if (!Array.isArray(raw) || raw.length !== 4) return void 0;
  const nums = raw.map((v) => Number(v));
  if (nums.some((n) => !Number.isFinite(n))) return void 0;
  const c = (n) => Math.min(Math.max(n, 0), 1);
  const box = [c(nums[0]), c(nums[1]), c(nums[2]), c(nums[3])];
  if (box[2] - box[0] <= 1e-3 || box[3] - box[1] <= 1e-3) return void 0;
  return box;
}
function tableConfigOf(node) {
  const raw = protocolParamsOf(node).table;
  const fromData = node.data;
  const usable = (cand) => !!cand && Array.isArray(cand.columns) && Array.isArray(cand.rowCards);
  const src = usable(raw) ? raw : usable(fromData) ? fromData : { columns: [], rowCards: [] };
  const columns = src.columns.slice(0, TABLE_MAX_COLUMNS).map((c) => String(c ?? "").trim() || "\u672A\u547D\u540D\u5217");
  const normalizeCells = (cells) => columns.map((_x, i) => String(cells[i] ?? "").slice(0, TABLE_MAX_CELL_CHARS));
  const rawCards = Array.isArray(src.rowCards) ? src.rowCards : [];
  const rowCards = [];
  const used = /* @__PURE__ */ new Set();
  for (const card of rawCards.slice(0, TABLE_MAX_ROWS)) {
    const o = card && typeof card === "object" ? card : {};
    const rid = String(o.rid ?? "").trim();
    if (!rid) continue;
    if (used.has(rid)) continue;
    used.add(rid);
    const box = normalizeBox(card.box);
    const srcRaw = card.src;
    const src2 = srcRaw && typeof srcRaw === "object" ? {
      nodeId: String(srcRaw.nodeId ?? ""),
      identity: String(srcRaw.identity ?? ""),
      /*
       * ★ 2026-11-15：`rowId` 必须一起带出来。
       *   本函数一直是"挑字段"的写法 —— 上面注释就写着当年丢过 src/box 的教训。
       *   这次加语义字段 rowId 时我又漏了它：读一次就丢，
       *   判据退回比 identity 整串，等于白改（断言抓到）。
       *   规则：**src 加字段，这里必须同步加**，不许漏。
       */
      ...(srcRaw.rowId ?? "") !== "" ? { rowId: String(srcRaw.rowId) } : {}
    } : void 0;
    const originRaw = card.origin;
    const origin = originRaw && typeof originRaw === "object" ? {
      reviewNodeId: String(originRaw.reviewNodeId ?? ""),
      rid: String(originRaw.rid ?? "")
    } : void 0;
    const touchedRaw = card.touched;
    const touched = Array.isArray(touchedRaw) ? touchedRaw.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n >= 0) : void 0;
    rowCards.push({
      rid,
      c: normalizeCells(Array.isArray(o.c) ? o.c : []),
      ...box ? { box } : {},
      ...touched && touched.length ? { touched } : {},
      /* ★ 2026-11-24 拆分来源（同上，挑字段写法必须同步加）*/
      ...typeof card.splitOf === "string" && card.splitOf.trim() ? { splitOf: card.splitOf.trim() } : {},
      ...src2 && src2.nodeId && src2.identity ? { src: src2 } : {},
      ...origin && origin.reviewNodeId && origin.rid ? { origin } : {}
    });
  }
  return {
    kind: "table",
    version: 1,
    columns,
    rows: rowCards.map((card) => card.c),
    rowCards,
    columnWidths: src.columnWidths,
    inputColumnWidths: src.inputColumnWidths,
    rowHeights: src.rowHeights,
    selectedRows: Array.isArray(src.selectedRows) ? src.selectedRows : [],
    mergedGroups: Array.isArray(src.mergedGroups) ? src.mergedGroups : []
  };
}

// src/app/editor/nodes/table/tableOps.ts
function writeCards(node, columns, cards, patch = {}) {
  const pp = node.params?.protocolParams ?? {};
  const table = pp.table ?? {};
  const { rows: _legacyRows, rowRids: _legacyRids, ...tableRest } = table;
  void _legacyRows;
  void _legacyRids;
  const data = { ...node.data ?? {} };
  delete data.rows;
  delete data.columns;
  return {
    ...node,
    params: {
      ...node.params ?? {},
      protocolParams: {
        ...pp,
        table: { ...tableRest, kind: "table", version: 1, columns, rowCards: cards, ...patch }
      }
    },
    data
  };
}
function setRowCards(node, cards) {
  const cfg = tableConfigOf(node);
  return writeCards(
    node,
    cfg.columns,
    cards.map((card) => ({ ...card, c: card.c.slice() }))
  );
}

// src/app/editor/business/migrate.ts
function migrateTouchedColumns(nodes) {
  const byRid = /* @__PURE__ */ new Map();
  for (const node of nodes) {
    const tc = businessOf(node)?.touchedColumns;
    if (!tc) continue;
    for (const [rid, cols] of Object.entries(tc)) {
      const list = Array.isArray(cols) ? cols.map(Number).filter((n) => Number.isFinite(n)) : [];
      if (rid && list.length) byRid.set(rid, list);
    }
  }
  if (!byRid.size) return null;
  let changed = false;
  const next = nodes.map((node) => {
    const biz = businessOf(node);
    const legacyCols = biz?.touchedColumns;
    if (!legacyCols) return node;
    let out = node;
    const cfg = tableConfigOf(node);
    if (cfg.rowCards.length) {
      let hit = false;
      const cards = cfg.rowCards.map((card) => {
        const t = byRid.get(card.rid);
        if (!t) return card;
        hit = true;
        return { ...card, touched: t };
      });
      if (hit) out = setRowCards(out, cards);
    }
    const ownRows = biz?.rows;
    if (Array.isArray(ownRows) && ownRows.length) {
      let hit = false;
      const rows = ownRows.map((row) => {
        const t = byRid.get(String(row?.rid ?? ""));
        if (!t) return row;
        hit = true;
        return { ...row, touched: t };
      });
      if (hit) out = withBusiness(out, { rows });
    }
    const rest = { ...businessOf(out) ?? {} };
    delete rest.touchedColumns;
    out = {
      ...out,
      params: { ...out.params ?? {}, business: rest }
    };
    changed = true;
    return out;
  });
  return changed ? next : null;
}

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

// src/app/editor/business/table/material-rules.ts
var FILL_COLS = {
  subPart: COL.subPart,
  remarks: COL.remark,
  utilization: COL.utilization,
  unitPrice: COL.unitPrice
};
var KEY_COLS = { category: COL.category, name: COL.name };
var normalize = (value) => String(value ?? "").toLowerCase().replace(/[\s\u3000]/g, "");
function matchExact(category, name, rules) {
  if (!Array.isArray(rules) || rules.length === 0) return null;
  const c = normalize(category);
  const n = normalize(name);
  if (!c || !n) return null;
  return rules.find((rule) => normalize(rule.category) === c && normalize(rule.name) === n) || null;
}
function fillRow(row, rule, options = {}) {
  if (!rule) return row;
  const cells = Array.isArray(row?.c) ? [...row.c] : null;
  if (!cells) return row;
  const protect = new Set((options.protectedCols ?? []).map(Number));
  const overwrite = Boolean(options.overwrite);
  const put = (index, value) => {
    if (index < 0 || index >= cells.length) return;
    if (protect.has(index)) return;
    const text = String(value ?? "").trim();
    if (!text) return;
    if (!overwrite && String(cells[index] ?? "").trim() !== "") return;
    cells[index] = text;
  };
  put(FILL_COLS.subPart, rule.subPart);
  put(FILL_COLS.remarks, rule.remarks);
  put(FILL_COLS.utilization, rule.utilization);
  put(FILL_COLS.unitPrice, rule.unitPrice);
  return { ...row, c: cells };
}
function fillAfterCellEdit(row, col, rules, touched = []) {
  if (col !== KEY_COLS.category && col !== KEY_COLS.name) return row;
  const rule = matchExact(String(row?.c?.[KEY_COLS.category] ?? ""), String(row?.c?.[KEY_COLS.name] ?? ""), rules);
  if (!rule) return row;
  return fillRow(row, rule, { protectedCols: [...touched, col] });
}

// scripts/assert-touched-row.ts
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
function reviewNode(id, cards) {
  return {
    id,
    kind: "table",
    nodeType: "infinite-canvas.review",
    x: 0,
    y: 0,
    w: 1e3,
    h: 560,
    title: "\u6838\u5BF9\u8868",
    params: {
      protocolParams: {
        table: {
          columns: ["\u7C7B\u522B", "\u540D\u79F0", "\u5B50\u90E8\u4EF6\u540D\u79F0", "\u5C3A\u5BF8", "\u6570\u91CF", "\u5305\u677F", "\u7B49\u4EFD", "\u5907\u6CE8", "\u5229\u7528\u7387", "\u5355\u4EF7", "\u62C6\u5206", "\u5DE5\u827A"],
          rows: cards.map((c) => c.c),
          rowCards: cards.map((c) => ({ rid: c.rid, c: c.c, ...c.touched ? { touched: c.touched } : {} }))
        }
      },
      business: { role: "review" }
    }
  };
}
{
  const tm = read("src/app/editor/nodes/table/tableModel.ts");
  ok("A1 TableRowCard \u6709 touched \u5B57\u6BB5\uFF08\u884C\u7684\u4E00\u90E8\u5206\uFF09", /touched\?: number\[\];/.test(tm));
  ok("A2 \u6CE8\u91CA\u5199\u660E\u653E\u884C\u4E0A\u7684\u7406\u7531\uFF08\u9632\u6F02\u79FB\uFF09", /与 box 同性质|行上/.test(tm));
  const rr = read("src/app/editor/business/reviewRows.ts");
  ok("A3 ReviewRow \u4E5F\u6709 touched \u5B57\u6BB5", /touched\?: number\[\];/.test(rr));
  const ty = read("src/app/editor/business/types.ts");
  ok("A4 \u2605\u8282\u70B9\u7EA7 touchedColumns \u5DF2\u4ECE\u7C7B\u578B\u5220\u9664", !/^\s*touchedColumns\?: Record<string, number\[\]>;/m.test(ty));
  ok("A5 \u4FDD\u7559\u4E86\u5220\u9664\u8BF4\u660E\uFF08\u540E\u4EBA\u80FD\u67E5\u4E3A\u4EC0\u4E48\u6CA1\u6709\uFF09", /已删除 `touchedColumns/.test(ty));
}
{
  const RID = "rid-abc";
  const old = reviewNode("R1", [{ rid: RID, c: ["\u7532", "\u4E59", "\u4E19", "1", "2", "3", "4", "5", "6", "7", "8", "9"] }]);
  old.params.business = { role: "review", touchedColumns: { [RID]: [4, 3] } };
  const migrated = migrateTouchedColumns([old]);
  ok("B1 \u6709\u8001\u5B57\u6BB5\u65F6\u8FD4\u56DE\u65B0\u6570\u7EC4", Array.isArray(migrated), typeof migrated);
  const node = (migrated ?? [old])[0];
  const cfg = node.params.protocolParams.table;
  ok("B2 \u2605\u6807\u8BB0\u642C\u5230\u884C\u4E0A\u4E86", JSON.stringify(cfg.rowCards[0].touched) === JSON.stringify([4, 3]), cfg.rowCards[0].touched);
  const biz = node.params.business ?? {};
  ok("B3 \u2605\u8282\u70B9\u7EA7\u65E7\u5B57\u6BB5\u5DF2\u5220\u9664", biz.touchedColumns === void 0, biz.touchedColumns);
  const again = migrateTouchedColumns(migrated ?? [old]);
  ok("B4 \u5E42\u7B49\uFF08\u7B2C\u4E8C\u6B21\u8FD4\u56DE null\uFF09", again === null, again === null ? "null" : "\u6709\u53D8\u66F4");
  const clean = reviewNode("R2", [{ rid: "x", c: ["a"] }]);
  ok("B5 \u65E0\u8001\u5B57\u6BB5\u65F6\u4E0D\u52A8\uFF08\u8FD4\u56DE null\uFF09", migrateTouchedColumns([clean]) === null);
}
{
  const ops = read("src/app/editor/nodes/table/tableOps.ts");
  ok("C1 setTableShape \u6574\u6761\u590D\u5236\uFF08{...card}\uFF09", /\{\s*\.\.\.card,\s*c:\s*card\.c\.slice\(\)\s*\}/.test(ops));
  ok("C2 setRowCards \u6574\u6761\u590D\u5236\uFF08{...card}\uFF09", /cards\.map\(\(card\) => \(\{ \.\.\.card, c: card\.c\.slice\(\) \}\)\)/.test(ops));
  const node = reviewNode("R3", [{ rid: "r1", c: ["a"], touched: [2] }]);
  const next = setRowCards(node, [{ rid: "r1", c: ["b"], touched: [2] }]);
  const cfg = next.params.protocolParams.table;
  ok("C3 setRowCards \u771F\u8DD1\u540E touched \u4FDD\u7559", JSON.stringify(cfg.rowCards[0].touched) === JSON.stringify([2]), cfg.rowCards[0].touched);
  const prod = strip(read("src/app/editor/business/flow/producers.ts"));
  ok("C4 producer \u628A touched \u968F\u884C\u6D41\u51FA", /touched: row\.touched/.test(prod));
  const der = strip(read("src/app/editor/business/flow/derivers/review.ts"));
  ok("C5 derive seeds \u63A5\u6536 touched", /touched\?: number\[\]/.test(der));
  ok("C6 derive \u65B0\u884C\u843D\u5E93\u5E26 touched", /seed\.touched/.test(der));
  const rec = strip(read("src/app/editor/business/recognition.ts"));
  ok("C7 \u8BC6\u522B\u5199\u56DE\u4E0D\u518D\u6311\u5B57\u6BB5\uFF08\u6574\u6761\u62F7\u8D1D\uFF09", /\{\s*\.\.\.row,\s*c:\s*row\.c\.map/.test(rec));
}
{
  const te = strip(read("src/app/editor/business/table/TableEditorCore.tsx"));
  const rp = strip(read("src/app/editor/business/rowParts.ts"));
  ok("D1 duplicateRow \u8D70\u5171\u7528\u6784\u9020\uFF0C\u6784\u9020\u6574\u6761\u6CBF\u7528\uFF08{...source}\uFF09", /splitCopyOf\(source, rows, ridOfUserRow\(used\)\)/.test(te) && /\{\s*\.\.\.source,\s*rid,\s*c:\s*\[\.\.\.source\.c\]/.test(rp));
  ok("D2 \u2605\u53F3\u952E\u590D\u5236\u884C\u4E5F\u8D70\u540C\u4E00\u6784\u9020\uFF08\u5DF2\u4FEE\uFF09", /splitCopyOf\(next\[i\], rows, rid\)/.test(te));
  ok("D3 \u4E0D\u518D\u6709\u53EA\u62FF { rid, c } \u7684\u590D\u5236\u884C", !/\{\s*rid,\s*c:\s*\[\.\.\.next\[i\]\.c\]\s*\}/.test(te));
}
{
  const mr = strip(read("src/app/editor/business/table/material-rules.ts"));
  ok("E1 fillAfterCellEdit \u5F62\u53C2\u53EB touched\uFF08\u884C\u7EA7\u8BED\u4E49\uFF09", /touched: readonly number\[\] = \[\]/.test(mr));
  ok("E2 protectedCols \u7528\u884C\u4E0A\u6807\u8BB0 + \u672C\u6B21\u5217", /protectedCols: \[\.\.\.touched, col\]/.test(mr));
  const te = strip(read("src/app/editor/business/table/TableEditorCore.tsx"));
  ok("E3 commitCell \u4ECE\u884C\u4E0A\u8BFB\u6807\u8BB0\uFF08\u4E0D\u8BFB\u8282\u70B9\u8868\uFF09", /row\.touched \?\? \[\]/.test(te));
  ok("E4 commitCell \u628A\u6807\u8BB0\u5199\u56DE\u884C", /\.\.\.row, c, touched/.test(te));
  ok("E5 \u2605commitCell \u4E0D\u518D\u5199\u8282\u70B9\u7EA7 touchedColumns", !/touchedColumns/.test(te));
  const rules = [
    {
      id: "m1",
      category: "\u6D77\u7EF5",
      name: "\u6D77\u7EF5A",
      subPart: "\u9760\u80CC",
      remarks: "\u89C4\u5219\u5907\u6CE8",
      utilization: "0.85",
      unitPrice: "12.5"
    }
  ];
  const base = ["\u6D77\u7EF5", "\u6D77\u7EF5A", "", "\u5C3A\u5BF8X", "", "", "", "", "", "", "", ""];
  const plain = fillAfterCellEdit({ rid: "r", c: [...base] }, 0, rules, []);
  ok("E6 \u672A\u6807\u8BB0\u65F6\u89C4\u5219\u8865\u7B2C2\u5217\uFF08\u5B50\u90E8\u4EF6\uFF09", String(plain.c[2]) === "\u9760\u80CC", { got: plain.c[2] });
  ok("E7 \u672A\u6807\u8BB0\u65F6\u89C4\u5219\u8865\u7B2C7\u5217\uFF08\u5907\u6CE8\uFF09", String(plain.c[7]) === "\u89C4\u5219\u5907\u6CE8", { got: plain.c[7] });
  const guarded = fillAfterCellEdit({ rid: "r", c: [...base], touched: [2] }, 0, rules, [2]);
  ok("E8 \u2605\u624B\u6539\u5217(2)\u4E0D\u88AB\u89C4\u5219\u8986\u76D6", String(guarded.c[2]) === "", { got: guarded.c[2] });
  ok("E9 \u5176\u5B83\u672A\u6807\u8BB0\u5217\u7167\u5E38\u8865\u5168", String(guarded.c[7]) === "\u89C4\u5219\u5907\u6CE8", { got: guarded.c[7] });
  const justTyped = fillAfterCellEdit({ rid: "r", c: [...base], touched: [7] }, 7, rules, [7]);
  ok("E10 \u2605\u521A\u624B\u6253\u7684\u5217\u4E0D\u88AB\u540C\u4E00\u6761\u89C4\u5219\u7ACB\u523B\u8986\u76D6", String(justTyped.c[7]) === "", { got: justTyped.c[7] });
  const filled = fillAfterCellEdit({ rid: "r", c: [...base], touched: [] }, 0, rules, []);
  ok("E11 \u5DF2\u6709\u503C\u7684\u5217(3)\u4FDD\u6301\u539F\u6837", String(filled.c[3]) === "\u5C3A\u5BF8X", { got: filled.c[3] });
}
console.log(`[\u624B\u6539\u6807\u8BB0\u4E0B\u6C89] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
