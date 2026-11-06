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
    /** 全屏表格 id（源码 fn.value）；null = 关闭 */
    const [tableFullscreenId, setTableFullscreenId] = useState<string | null>(null);
    const openTableFullscreen = (id: string) => setTableFullscreenId(id);
    const closeTableFullscreen = () => setTableFullscreenId(null);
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
        tableFullscreenId,
        openTableFullscreen,
        closeTableFullscreen,
        minimapCollapsed,
        setMinimapCollapsed,
        closeMenu,
    };
}
