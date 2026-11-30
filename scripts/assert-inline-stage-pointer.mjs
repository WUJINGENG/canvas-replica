// scripts/assert-inline-stage-pointer.ts
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// src/app/editor/interaction/eventBoundary.ts
var POINTER_OWNERS = [
  /**
   * 端口（源码 mx L61372 / Hf L61411 的绑定带 ["stop"]）。
   * 注意：扫描器会漏掉它们，因为 class 由 `X(["node-port", …])` 动态拼接。
   */
  ".node-port",
  ".table-cell-port",
  ".conn-hit",
  ".conn-delete",
  ".multi-selection-resize",
  ".asset-card-meta",
  ".asset-card-meta.generated-card-meta",
  ".asset-card-meta.prompt-card-meta",
  ".card-quick-menu",
  ".card-quick-settings",
  ".node-port.port-in.table-channel-add",
  ".active-plugin-parameters",
  ".llm-execution-switch.llm-mode-switch",
  ".llm-engine-row",
  ".llm-mode-switch",
  ".llm-agent-settings",
  ".llm-inputs",
  ".llm-chat-history",
  ".llm-chat-resize",
  ".llm-capability-row",
  ".llm-skill-details-toggle",
  ".llm-skill-fresh-run",
  ".asset-mention-popover.llm-asset-popover",
  ".asset-mention-relation",
  ".table-height-settings",
  /**
   * 表格的格子/表头（2026-11-07 修「卡片内无法编辑、全屏被画布抢」）：
   *   舞台对 [data-card-id] 内任何按下都 preventDefault（拖卡分支 L266）→
   *   浏览器不再聚焦、React 层收不到手 → 卡片内点不进格子、拖不出选区。
   *   标的源码里格子自带 stop（Vue 元素级监听），复刻漏登记这一族；登记即恢复。
   *   覆盖：.table-node-grid td/th 同时吃到核对表内核与多维表格 textarea；
   *   .table-fullscreen 是模态层（在 stage 子树内，L1145 亲验），画布手势全让位。
   *   卡片空白（div/留白）不在 td/th → 抓手拖卡不受影响。
   */
  ".table-node-grid td",
  ".table-node-grid th",
  ".table-fullscreen",
  ".table-column-resize",
  ".table-delete-column",
  ".table-row-resize",
  ".table-add-column-floating",
  ".table-add-row",
  ".image-node-empty",
  ".asset-mention-popover",
  ".prompt-font-controls",
  ".video-frame-menu",
  ".media-controls.video-controls",
  ".media-controls.audio-controls",
  ".np-table-batch-inline",
  ".generation-public-panel.on",
  ".generation-public-panel",
  ".np-pop.np-compact-pop.generation-public-service-pop",
  ".generation-public-manual",
  ".generation-card-actions",
  /**
   * 排版预览画布（business/layout/LayoutStage.tsx）。
   * 这块画布要独占指针：在它上面拖动 = 拖动零件/框选，**不能**把整张卡片拖走。
   * 内部按钮/输入框仍由 INTERACTIVE_POINTER_SELECTOR 按标签自动豁免（本项目既有机制）。
   */
  ".layout-stage",
  /**
   * 卡片下方下拉面板外壳（panel/DropPanel.tsx）。
   * 覆盖排版/BOM 面板、放大键、展开态遮罩。
   * 不能在面板根上对 pointerdown/move/up 做原生 stopPropagation：
   * React 17+ 把指针事件委托在根节点，中途截停后 LayoutStage 的
   * onPointerDown（点选 / 框选 / 拖零件）永远收不到，表现就是
   * 「只有滚轮缩放生效」（滚轮绑在 SVG 上的原生监听，截停之前就处理了）。
   * 舞台在本表让位即可，不必截停冒泡。
   */
  ".generation-params-anchor",
  /**
   * 轮廓预览画布（business/contour/ContourPreview.tsx:163 `.contour-preview-svg`）。
   *
   * 【为什么登记（2026-11-13，接钢笔 S10-1 时发现）】
   *   这块 SVG 要独占指针：在它上面按下/拖动 = 在**图像像素坐标系**里操作轮廓
   *   （viewBox 就是 `0 0 imageWidth imageHeight`，L164；换算走它自己的
   *   getScreenCTM().inverse()，L172-177）。
   *   不登记的话舞台会同时启动框选/拖卡 —— 这是**登记之前就存在的毛病**：
   *   既有的"手动拉直·点预览某条边"（contourNode.tsx:283 onPickEdge）
   *   每次点击都会顺带触发一次画布框选，只是过去没人注意。
   *
   *   与上面 `.layout-stage` 同一条路：画布独占指针，内部按钮/输入框
   *   仍由 INTERACTIVE_POINTER_SELECTOR 按标签自动豁免。
   */
  ".contour-preview-svg",
  /**
   * 标签图标 / 标签下拉面板（对标小云雀 CanvasNodeLabelAction：nodrag nopan + stopPropagation）。
   * 不登记的话：在面板空白处按下会拖动卡片或开始框选。
   */
  ".node-label-action",
  ".node-label-panel"
];
var INTERACTIVE_POINTER_SELECTOR = "button, input, textarea, select, [contenteditable='true'], .media-controls, .video-frame-menu";
function isInteractivePointerTarget(target) {
  return !!target?.closest?.(INTERACTIVE_POINTER_SELECTOR);
}
function isPointerOwnedTarget(target) {
  const el2 = target;
  if (!el2?.closest) return false;
  return isInteractivePointerTarget(el2) || POINTER_OWNERS.some((sel) => !!el2.closest(sel));
}
var WHEEL_OWNERS = [
  /** 全屏面板是模态层：滚表格滚内容，不缩放画布（同 POINTER_OWNERS 注） */
  ".table-fullscreen",
  ".asset-mention-popover.llm-asset-popover",
  ".simple-node",
  ".generation-input-summary",
  ".generation-table-batch-list",
  ".generation-input-card-media",
  /**
   * 排版预览画布：画布内滚轮 = 缩放预览图（用户口径 2026-11-09）。
   * 不登记的话会落到外层画布 → 越滚越远，预览图完全不受控。
   */
  ".layout-stage",
  /** 与 POINTER_OWNERS 同一外壳：面板内滚轮不缩放外层画布 */
  ".generation-params-anchor",
  /** 标签面板：列表多了要能滚，不能滚成画布缩放 */
  ".node-label-action",
  ".node-label-panel"
];

// scripts/assert-inline-stage-pointer.ts
var pass = 0;
var fail = 0;
function ok(name, cond, detail = "") {
  if (cond) pass += 1;
  else {
    fail += 1;
    console.log(`  \u2717 ${name}${detail === "" ? "" : " \u2014\u2014 " + (typeof detail === "string" ? detail : JSON.stringify(detail))}`);
  }
}
function matchSimple(el2, simple) {
  const attr = /^\[([\w-]+)(?:='([^']*)')?\]$/.exec(simple);
  if (attr) return attr[2] === void 0 ? attr[1] in el2.attrs : el2.attrs[attr[1]] === attr[2];
  const m = /^([a-z][\w-]*)?((?:\.[\w-]+)*)(\[[^\]]+\])?$/i.exec(simple);
  if (!m) return false;
  if (m[1] && m[1].toLowerCase() !== el2.tag) return false;
  const need = (m[2] || "").split(".").filter(Boolean);
  if (!need.every((c) => el2.cls.includes(c))) return false;
  return m[3] ? matchSimple(el2, m[3]) : true;
}
function matches(el2, sel) {
  const parts = sel.trim().split(/\s+/);
  if (!matchSimple(el2, parts[parts.length - 1])) return false;
  let cur = el2.parent;
  for (let i = parts.length - 2; i >= 0; i--) {
    while (cur && !matchSimple(cur, parts[i])) cur = cur.parent;
    if (!cur) return false;
    cur = cur.parent;
  }
  return true;
}
function el(tag, cls, parent, attrs = {}) {
  const node = {
    tag,
    cls: cls.split(/\s+/).filter(Boolean),
    attrs,
    parent,
    closest(sel) {
      const alts = sel.split(",");
      for (let cur = node; cur; cur = cur.parent) if (alts.some((a) => matches(cur, a))) return cur;
      return null;
    }
  };
  return node;
}
var stage = el("div", "stage", null);
var card = el("div", "node", stage, { "data-card-id": "n1" });
var cardBody = el("div", "node-body", card);
var anchor = el("div", "generation-params-anchor", card);
var panel = el("section", "node-params", anchor);
var panelPad = el("div", "layout-params", panel);
var layoutStage = el("div", "layout-stage", panel);
var svg = el("svg", "layout-stage-svg", layoutStage);
var part = el("path", "", el("g", "", svg, { "data-placement-key": "r1-0-0", "data-rid": "r1" }));
var anchorX = el("div", "generation-params-anchor expanded", stage);
var backdrop = el("div", "fullscreen-composer-backdrop", anchorX);
var svgX = el("svg", "layout-stage-svg", el("div", "layout-stage", el("section", "node-params expanded", anchorX)));
ok("A1 \u5185\u5D4C\u753B\u5E03\u7684\u96F6\u4EF6\u4E0A\u6309\u4E0B \u2192 \u821E\u53F0\u8BA9\u4F4D\uFF08\u4E0D\u62D6\u5361\uFF09", isPointerOwnedTarget(part));
ok("A2 \u5185\u5D4C\u753B\u5E03\u7A7A\u767D\u5904\u6309\u4E0B \u2192 \u821E\u53F0\u8BA9\u4F4D\uFF08\u6846\u9009\u5F52\u753B\u5E03\uFF09", isPointerOwnedTarget(svg));
ok("A3 \u9762\u677F\u975E\u753B\u5E03\u533A\u57DF\u6309\u4E0B \u2192 \u821E\u53F0\u8BA9\u4F4D\uFF08\u4E0D\u628A\u5361\u7247\u62D6\u8D70\uFF09", isPointerOwnedTarget(panelPad));
ok("A4 \u5C55\u5F00\u6001\u753B\u5E03 \u2192 \u821E\u53F0\u8BA9\u4F4D", isPointerOwnedTarget(svgX));
ok("A5 \u5C55\u5F00\u6001\u906E\u7F69 \u2192 \u821E\u53F0\u8BA9\u4F4D\uFF08\u5426\u5219 preventDefault \u541E\u6389\u5173\u95ED click\uFF09", isPointerOwnedTarget(backdrop));
ok("A6 \u5361\u7247\u6B63\u6587\u4ECD\u5F52\u821E\u53F0\uFF08\u53EF\u62D6\u5361\uFF09", !isPointerOwnedTarget(cardBody));
ok("A7 \u7A7A\u76EE\u6807\u4E0D\u8BA9\u4F4D", !isPointerOwnedTarget(null));
ok("A8 \u9762\u677F\u5916\u58F3\u5728\u6EDA\u8F6E\u540D\u5355\u91CC\uFF08\u9762\u677F\u5185\u6EDA\u8F6E\u4E0D\u7F29\u653E\u5916\u5C42\u753B\u5E03\uFF09", WHEEL_OWNERS.includes(".generation-params-anchor"));
ok("A9 \u9762\u677F\u5916\u58F3\u4E0E\u6392\u7248\u753B\u5E03\u90FD\u5728\u6307\u9488\u540D\u5355\u91CC", [".generation-params-anchor", ".layout-stage"].every((s) => POINTER_OWNERS.includes(s)));
function walk(dir, out) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}
var offenders = [];
for (const file of walk("src", [])) {
  const text = readFileSync(file, "utf8");
  const re = /([\w.]+)\.addEventListener\(\s*["'](pointerdown|pointermove|pointerup)["']\s*,\s*([\w.]+)/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const [, receiver, type, handler] = m;
    if (/^(window|document)$/.test(receiver)) continue;
    const def = new RegExp(`(?:const|let|function)\\s+${handler.split(".").pop()}\\b[^\\n]*\\n?[^\\n]*stopPropagation\\(`).exec(text);
    if (def) offenders.push(`${file}: ${receiver}.addEventListener("${type}", ${handler})`);
  }
}
ok("B1 \u6CA1\u6709\u5143\u7D20\u7EA7\u539F\u751F pointer \u76D1\u542C\u505A stopPropagation", offenders.length === 0, offenders);
console.log(`assert-inline-stage-pointer: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
