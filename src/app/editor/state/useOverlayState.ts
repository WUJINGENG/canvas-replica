/**
 * 浮层状态（Overlay）—— 源码 `Qn / wo / ji / Xc / minimap` 一类"临时 UI 状态"的归属模块。
 *
 * 为什么独立成一个模块（结构规矩：先定结构再写代码）：
 *   这一层只服务"菜单 / 设置面板 / 小地图"这些浮层，和画布数据、手势、主题无关；
 *   将来加面板只改这里，不再往 EditorStage 塞 useState。
 *
 * 对应源码：
 *   · `Qn`（创建菜单开合，L40422）—— createOpen
 *   · `wo`（右键菜单在舞台内的位置，L40428）—— menuPos
 *   · `ji`（右键模式 / selection-arrange-menu，L40428 附近）—— menuArrange
 *   · `Xc`（图片设置展开的卡片 id，L40888；OT 切换、Yy 关闭）—— settingsCardId
 *   · 小地图折叠（复刻自己的 UI 状态，源码在模板里）—— minimapCollapsed
 *
 * 唯一写入口：
 *   · 菜单只能通过 `closeMenu()` 关闭（对应源码 `jt(Qn, t => { if (!t) … })` 清 wo/ji）
 */
import { useState } from "react";

export function useOverlayState() {
    /** 创建菜单是否打开（源码 Qn） */
    const [createOpen, setCreateOpen] = useState(false);
    /** 右键菜单在舞台内的位置（源码 wo；null = 走工具栏锚定） */
    const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null);
    /** 右键模式（源码 ji） */
    const [menuArrange, setMenuArrange] = useState(false);
    /**
     * 拉线到空白时记住的**连线来源**（源码 k4 里的 `ks` 方向 + `Dc` = {cardId, portId}）。
     * 用途：面板里选中节点建卡后，自动把新卡接到这个来源上。
     * 方向含义：
     *   · "output" = 从某卡的输出口拖出来 → 新卡接在该卡**之后**（from=源, to=新卡）
     *   · "input"  = 从某卡的输入口往回拖 → 新卡接在该卡**之前**（from=新卡, to=源）
     */
    const [pendingLink, setPendingLink] = useState<{ dir: "input" | "output"; cardId: string; portId?: string } | null>(null);
    /** 图片设置面板展开的卡片 id（源码 Xc） */
    const [settingsCardId, setSettingsCardId] = useState<string | null>(null);
    /**
     * 标签下拉面板打开的卡片 id（对标小云雀 CanvasNodeLabelAction 的 open 单例）。
     * 画布级单例：同一时刻只开一张卡的面板；点空白 / Esc / 右键 / 放大卡片时关闭。
     */
    const [labelPanelCardId, setLabelPanelCardId] = useState<string | null>(null);
    /** 全屏表格 id（源码 fn.value）；null = 关闭 */
    const [tableFullscreenId, setTableFullscreenId] = useState<string | null>(null);
    const openTableFullscreen = (id: string) => setTableFullscreenId(id);
    const closeTableFullscreen = () => setTableFullscreenId(null);
    /**
     * 「卡片下方面板被放大」的那张卡的 id（源码 `Yo`，L5899）。
     *
     * ══════ 为什么必须放这一层（不是放卡片组件里）══════
     * 标的 `Yo = S(null)` 是**画布组件级单例**，三个写点：
     *   L14499 J8(t) → Yo = t.id      开
     *   L14492 qr()  → Yo = null      关
     *   L14506 MA(t) → Yo = null      切到另一种浮层
     * 而且它**派生**出 `ri = _e(() => Yo.value || ho.value)`（L5899），
     * 再驱动舞台类名 `"composer-expanded": !!ri.value`（L16660）——
     * 也就是**视图层必须能读到"当前有没有卡在放大"**，否则舞台无法降级工具栏/小地图
     * （CSS `.stage.composer-expanded .canvas-tools{opacity:.48;pointer-events:none}` 永远不生效）。
     *
     * 若把状态放在卡片组件的 useState 里（我们之前就是这样）：
     *   · 视图层拿不到 → composer-expanded 接不上
     *   · 不互斥 → 可以同时放大好几张（标的单例只允许一张）
     *   · 卡片卸载/取消选中后状态残留 → 再点卡片直接进全屏（用户实测 bug）
     */
    const [expandedCardId, setExpandedCardId] = useState<string | null>(null);
    /** 唯一写入口：开（同时把别的浮层关掉，照 `J8` 里清 Ze/Et/As 的语义）*/
    const openExpanded = (id: string) => {
        setTableFullscreenId(null);
        setSettingsCardId(null);
        setLabelPanelCardId(null);
        setExpandedCardId(id);
    };
    /** 唯一写入口：关（照 `qr()`）*/
    const closeExpanded = () => setExpandedCardId(null);
    /** 小地图折叠 */
    const [minimapCollapsed, setMinimapCollapsed] = useState(false);

    /**
     * 关闭创建菜单的唯一入口 —— 源码 `jt(Qn, t => { if (!t) { ... } })`：
     * 关闭时同时清 wo（位置）与 ji（右键模式），否则下次从工具栏打开会继承旧位置。
     */
    const closeMenu = () => {
        setCreateOpen(false);
        setMenuPos(null);
        setMenuArrange(false);
        // 连线来源也要清 —— 否则下次从工具栏打开面板，点节点会莫名其妙连到上一次的卡上
        setPendingLink(null);
    };

    return {
        createOpen,
        setCreateOpen,
        menuPos,
        setMenuPos,
        menuArrange,
        setMenuArrange,
        pendingLink,
        setPendingLink,
        settingsCardId,
        setSettingsCardId,
        labelPanelCardId,
        setLabelPanelCardId,
        tableFullscreenId,
        openTableFullscreen,
        closeTableFullscreen,
        expandedCardId,
        openExpanded,
        closeExpanded,
        minimapCollapsed,
        setMinimapCollapsed,
        closeMenu,
    };
}
