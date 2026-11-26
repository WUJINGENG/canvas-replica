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
    ".node-label-panel",
] as const;

/**
 * 可交互控件 —— **按标签豁免**，命中即让位（不 preventDefault、不拖卡、不框选）。
 *
 * 【为什么需要这一条（2026-11-08 实测）】
 *   上面那张类名白名单是"每加一张卡就要登记一次"的口径，漏登记就出现
 *   「卡里的输入框点不进、打不了字」。表格那次（2026-11-07）栽过一次，
 *   轮廓卡的参数输入框又栽第二次 —— 说明**按类名豁免这条路本身不对**。
 *
 * 【标的的设计（亲读反编译原文）】
 *   卡片捕获 VT：
 *     `if (!t_target.closest(".image-node, …") || t_target.closest("button, input, textarea, .media-controls, .video-frame-menu")) return;`
 *   拖卡入口 Ai：
 *     `if (e.kind === "sticky" || e.kind === "prompt") t.preventDefault();`  ← **普通卡根本不 preventDefault**
 *   也就是：标的把"控件"当成天生的 let-through 区域，任何卡片都自动受益。
 *
 * 【本项目的落地】把同样的标签级豁免放进"事件边界"这一个单点，
 *   舞台 handler 先查它 → 命中即让位。这样以后**任何新卡片的控件都自动可点**，
 *   不需要再往类名白名单里补一行。
 */
export const INTERACTIVE_POINTER_SELECTOR =
    "button, input, textarea, select, [contenteditable='true'], .media-controls, .video-frame-menu";

/** 这次按下的目标是不是"控件"（控件自己处理，舞台让位） */
export function isInteractivePointerTarget(target: EventTarget | null): boolean {
    return !!(target as Element | null)?.closest?.(INTERACTIVE_POINTER_SELECTOR);
}

/**
 * 指针是否归元素自己（舞台必须让位）——**唯一判据**。
 *   ① 控件标签豁免（INTERACTIVE_POINTER_SELECTOR）
 *   ② 类名名单（POINTER_OWNERS）
 * 舞台的 pointerdown（不启动手势）与 hover 端口磁吸都走这里。
 * 元素一侧**不要**在原生层 stopPropagation 来"挡舞台"：那会连 React 委托一起掐断（见 DropPanel.tsx）。
 */
export function isPointerOwnedTarget(target: EventTarget | null): boolean {
    const el = target as Element | null;
    if (!el?.closest) return false;
    return isInteractivePointerTarget(el) || POINTER_OWNERS.some((sel: string) => !!el.closest(sel));
}

/** wheel 由元素自己拥有 */
export const WHEEL_OWNERS = [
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
    ".node-label-panel",
] as const;

/** contextmenu 由元素自己拥有 */
export const CONTEXT_OWNERS = [
    /** 标签图标/面板上右键不弹画布菜单 */
    ".node-label-action",
    ".node-label-panel",
] as const;
