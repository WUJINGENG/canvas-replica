// scripts/assert-agent-stream.ts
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

// src/app/editor/agent/client.ts
async function readStepStream(body, onDelta) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  const handle = (frame2) => {
    if (!frame2 || frame2.startsWith(":")) return null;
    let name = "message";
    const data = [];
    for (const line of frame2.split("\n")) {
      if (line.startsWith("event:")) name = line.slice(6).trim();
      else if (line.startsWith("data:")) data.push(line.slice(5).trim());
    }
    if (!data.length) return null;
    let payload;
    try {
      payload = JSON.parse(data.join("\n"));
    } catch {
      return null;
    }
    if (name === "delta") {
      if (payload.text) onDelta?.(String(payload.text));
      return null;
    }
    if (name === "error") throw new Error(payload.message || "\u6A21\u578B\u6CA1\u6709\u8FD4\u56DE\u7ED3\u679C");
    if (name === "done") {
      return {
        content: String(payload.content ?? ""),
        toolCalls: Array.isArray(payload.toolCalls) ? payload.toolCalls : [],
        finishReason: payload.finishReason,
        model: payload.model
      };
    }
    return null;
  };
  try {
    for (; ; ) {
      const { done, value } = await reader.read();
      if (value) buf += decoder.decode(value, { stream: true });
      let cut = buf.indexOf("\n\n");
      while (cut >= 0) {
        const frame2 = buf.slice(0, cut);
        buf = buf.slice(cut + 2);
        cut = buf.indexOf("\n\n");
        const r2 = handle(frame2);
        if (r2) return r2;
      }
      if (done) break;
    }
    const r = handle(buf.trim());
    if (r) return r;
    throw new Error("\u6A21\u578B\u8FDE\u63A5\u4E2D\u65AD\uFF08\u6CA1\u6709\u6536\u5230\u7ED3\u675F\u5E27\uFF09");
  } finally {
    reader.releaseLock();
  }
}

// src/app/editor/agent/loop.ts
var DEFAULT_MAX_STEPS = 40;
var abortError = () => new DOMException("Agent run aborted", "AbortError");
function toolResultText(result) {
  let text;
  try {
    text = JSON.stringify(result);
  } catch {
    text = String(result.message ?? "");
  }
  return text.length > 12e3 ? `${text.slice(0, 12e3)}\u2026\uFF08\u7ED3\u679C\u8FC7\u957F\uFF0C\u5DF2\u622A\u65AD\uFF09` : text;
}
async function runAgentLoop(deps, input) {
  const maxSteps = Math.max(1, Math.floor(input.maxSteps ?? DEFAULT_MAX_STEPS));
  const messages = input.messages.slice();
  let content = "";
  let toolCalls = 0;
  for (let stepNo = 0; stepNo < maxSteps; stepNo += 1) {
    if (input.signal?.aborted) throw abortError();
    let streamed = "";
    const onDelta = input.onText ? (t) => {
      streamed += t;
      input.onText(stepNo, streamed);
    } : void 0;
    const res = await deps.step({ system: input.system, messages, tools: input.tools }, input.signal, onDelta);
    if (input.signal?.aborted) throw abortError();
    content = res.content || content;
    if (!res.toolCalls.length) return { content, toolCalls, reason: "done", messages };
    messages.push({
      role: "assistant",
      content: res.content || "",
      tool_calls: res.toolCalls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: c.arguments } }))
    });
    for (const call of res.toolCalls) {
      if (input.signal?.aborted) throw abortError();
      let result;
      try {
        result = await deps.executeTool(call, input.signal);
      } catch (error) {
        if (error?.name === "AbortError") throw error;
        result = { ok: false, message: String(error?.message ?? error) };
      }
      toolCalls += 1;
      messages.push({ role: "tool", tool_call_id: call.id, content: toolResultText(result) });
    }
    if (input.shouldPause?.()) return { content, toolCalls, reason: "paused", messages };
  }
  return { content, toolCalls, reason: "max-steps", messages };
}

// scripts/assert-agent-stream.ts
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) pass += 1;
  else {
    fail += 1;
    console.log(`  \u2717 ${n}${extra !== void 0 ? "  " + JSON.stringify(extra) : ""}`);
  }
};
var run = async (name, fn) => {
  try {
    await fn();
  } catch (e) {
    fail += 1;
    console.log(`  \u2717 ${name} \u629B\u9519\uFF1A${e.message}`);
  }
};
var streamOf = (chunks) => {
  const enc = new TextEncoder();
  return new ReadableStream({
    start(c) {
      for (const s of chunks) c.enqueue(enc.encode(s));
      c.close();
    }
  });
};
var frame = (event, data) => `event: ${event}
data: ${JSON.stringify(data)}

`;
await (async () => {
  await run("A", async () => {
    const deltas = [];
    const whole = [
      ": ping\n\n",
      frame("delta", { text: "\u4F60\u597D" }),
      frame("delta", { text: "\uFF0C\u753B\u5E03" }),
      frame("done", { success: true, content: "\u4F60\u597D\uFF0C\u753B\u5E03", toolCalls: [{ id: "c1", name: "canvas_find_nodes", arguments: '{"query":"\u6838\u5BF9\u8868"}' }], finishReason: "tool_calls", model: "m" })
    ].join("");
    const bytes = new TextEncoder().encode(whole);
    const parts = [bytes.slice(0, 7), bytes.slice(7, 40), bytes.slice(40, 41), bytes.slice(41)];
    const s = new ReadableStream({ start(c) {
      parts.forEach((p) => c.enqueue(p));
      c.close();
    } });
    const r = await readStepStream(s, (t) => deltas.push(t));
    ok("A1 delta \u9010\u6BB5\u56DE\u8C03\uFF08\u8DE8\u5305 / \u591A\u5B57\u8282\u5207\u5F00\u4E5F\u5BF9\uFF09", deltas.join("|") === "\u4F60\u597D|\uFF0C\u753B\u5E03", deltas);
    ok("A2 \u7EC8\u5E27\u5185\u5BB9", r.content === "\u4F60\u597D\uFF0C\u753B\u5E03" && r.finishReason === "tool_calls");
    ok("A3 \u5DE5\u5177\u8C03\u7528\u4E0E\u975E\u6D41\u5F0F\u540C\u5F62", r.toolCalls.length === 1 && r.toolCalls[0].name === "canvas_find_nodes" && r.toolCalls[0].arguments === '{"query":"\u6838\u5BF9\u8868"}');
    let msg = "";
    try {
      await readStepStream(streamOf([frame("delta", { text: "\u534A" }), frame("error", { message: "\u6A21\u578B\u8FD4\u56DE HTTP 429" })]));
    } catch (e) {
      msg = e.message;
    }
    ok("A4 error \u5E27\u629B\u4E0A\u6E38\u539F\u6587", msg === "\u6A21\u578B\u8FD4\u56DE HTTP 429", msg);
    msg = "";
    try {
      await readStepStream(streamOf([frame("delta", { text: "\u534A\u53E5" })]));
    } catch (e) {
      msg = e.message;
    }
    ok("A5 \u6CA1\u6709\u7EC8\u5E27 \u2192 \u8FDE\u63A5\u4E2D\u65AD", /没有收到结束帧/.test(msg), msg);
    const r2 = await readStepStream(streamOf([`event: done
data: ${JSON.stringify({ success: true, content: "\u672B\u5E27\u65E0\u7A7A\u884C", toolCalls: [] })}`]));
    ok("A6 \u6700\u540E\u4E00\u5E27\u6CA1\u6709\u7A7A\u884C\u4E5F\u80FD\u6536", r2.content === "\u672B\u5E27\u65E0\u7A7A\u884C");
    const r3 = await readStepStream(streamOf(["data: not-json\n\n", frame("done", { success: true, content: "x", toolCalls: [] })]));
    ok("A7 \u975E\u6CD5\u5E27\u8DF3\u8FC7\u4E0D\u731C", r3.content === "x");
  });
  await run("B", async () => {
    const seen = [];
    let n = 0;
    const out = await runAgentLoop(
      {
        step: async (_req, _sig, onDelta) => {
          n += 1;
          if (n === 1) {
            onDelta?.("\u5148\u67E5");
            onDelta?.("\u4E00\u4E0B");
            return { content: "\u5148\u67E5\u4E00\u4E0B", toolCalls: [{ id: "t1", name: "x", arguments: "{}" }] };
          }
          onDelta?.("\u627E\u5230 2 \u5F20");
          return { content: "\u627E\u5230 2 \u5F20\u6838\u5BF9\u8868", toolCalls: [] };
        },
        executeTool: async () => ({ ok: true, message: "ok" })
      },
      { system: "s", messages: [{ role: "user", content: "q" }], tools: [], onText: (i, t) => seen.push([i, t]) }
    );
    ok("B1 \u672C\u6B65\u7D2F\u8BA1", JSON.stringify(seen.slice(0, 2)) === JSON.stringify([[0, "\u5148\u67E5"], [0, "\u5148\u67E5\u4E00\u4E0B"]]), seen);
    ok("B2 \u4E0B\u4E00\u6B65\u91CD\u65B0\u5F00\u59CB", JSON.stringify(seen[2]) === JSON.stringify([1, "\u627E\u5230 2 \u5F20"]), seen);
    ok("B3 \u6700\u7EC8\u7ED3\u679C\u53D6 step \u8FD4\u56DE\u503C\uFF08\u4E0D\u53D6\u6D41\u5F0F\u62FC\u7684\uFF09", out.content === "\u627E\u5230 2 \u5F20\u6838\u5BF9\u8868" && out.toolCalls === 1);
    const out2 = await runAgentLoop(
      { step: async () => ({ content: "\u975E\u6D41\u5F0F", toolCalls: [] }), executeTool: async () => ({ ok: true }) },
      { system: "s", messages: [{ role: "user", content: "q" }], tools: [] }
    );
    ok("B4 \u4E0D\u7ED9 onText \u7167\u65E7\u5DE5\u4F5C", out2.content === "\u975E\u6D41\u5F0F");
  });
  await run("C", () => {
    const be = readFileSync("../CostPro-Backend-V2/src/controllers/agentController.js", "utf8");
    ok("C1 \u6D41\u5F0F\u4E0E\u975E\u6D41\u5F0F\u5171\u7528 prepareStep", (be.match(/await prepareStep\(req\)/g) || []).length === 2);
    ok("C2 \u4E0A\u6E38\u5F00 stream", /\{ \.\.\.payload, stream: true \}/.test(be));
    ok("C3 tool_calls \u6309 index \u62FC arguments", /cur\.arguments \+= String\(tc\.function\.arguments\)/.test(be) && /sort\(\(a, b\) => a\[0\] - b\[0\]\)/.test(be));
    ok("C4 \u6D4F\u89C8\u5668\u65AD\u5F00\u9500\u6BC1\u4E0A\u6E38", /res\.on\('close'/.test(be) && /upReq\.destroy\(\)/.test(be));
    ok("C5 \u4E0A\u6E38\u4E0D\u8BA4 stream \u2192 \u6574\u4F53\u89E3\u6790\u7167\u53D1 done", /if \(!isSse\)/.test(be) && /finish\('done', r\)/.test(be));
    ok("C6 \u5FC3\u8DF3", /: ping/.test(be));
    const api = readFileSync("../CostPro-Backend-V2/src/routes/api.js", "utf8");
    ok("C7 \u8DEF\u7531\u9274\u6743", /router\.post\('\/agent\/step\/stream', requireAuth, agentStepStream\)/.test(api));
    const cl = readFileSync("src/app/editor/agent/client.ts", "utf8");
    ok("C8 \u524D\u7AEF 404 \u9000\u56DE\u975E\u6D41\u5F0F", /res\.status === 404/.test(cl) && /streamUnsupported = true/.test(cl));
    const panel = readFileSync("src/app/editor/AgentPanel.tsx", "utf8");
    ok("C9 \u9762\u677F\u7528\u6D41\u5F0F + onText", /runAgentTurn\(agentStepStream/.test(panel) && /onText: \(t\) => patchMessage\(asstId/.test(panel));
    const orch = readFileSync("src/app/editor/agent/orchestrator.ts", "utf8");
    ok("C10 \u7F16\u6392\u5C42\u900F\u4F20 onText", /onText: \(_stepNo: number, text: string\) => input\.onText!\(text\)/.test(orch));
  });
})();
console.log(`
[\u753B\u5E03 Agent \u6D41\u5F0F] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
