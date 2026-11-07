/**
 * 事件边界表 —— 由源码扫描生成（见 canvas-decompiled/63-事件边界表.md）。
 *
 * 语义（关键）：源码用 Vue，监听器挂在**元素自身**；这些元素的 handler 带 `stop`，
 * 因此舞台冒泡阶段的 fC 收不到 → 不平移、不框选、不拖卡，且**不会 preventDefault**（否则 click 被抑制）。
 * 复刻用 React：合成事件在原生冒泡之后才跑，舞台原生监听器会抢先。
 * 所以舞台 handler 必须先查本表：命中即让位（早退，不做任何 preventDefault / 手势启动）。
 */

/** pointerdown 由元素自己拥有（源码带 stop/prevent） */
export const POINTER_OWNERS = [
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
] as const;

/** wheel 由元素自己拥有 */
export const WHEEL_OWNERS = [
    /** 全屏面板是模态层：滚表格滚内容，不缩放画布（同 POINTER_OWNERS 注） */
    ".table-fullscreen",
    ".asset-mention-popover.llm-asset-popover",
    ".simple-node",
    ".generation-input-summary",
    ".generation-table-batch-list",
    ".generation-input-card-media",
] as const;

/** contextmenu 由元素自己拥有 */
export const CONTEXT_OWNERS = [
] as const;
