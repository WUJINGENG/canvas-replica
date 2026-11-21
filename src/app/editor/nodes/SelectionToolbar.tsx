/**
 * SelectionToolbar.tsx —— 选中组后浮出的工具条
 *
 * ══════════ 来源 ══════════
 *   等价小云雀的 `selectionToolbar`（模块 739517），但**样式对齐我们项目**（用户决策）：
 *     · 容器用项目令牌：--canvas-card-face / --line / --r-lg / --canvas-card-shadow
 *     · 与 .node-params（参数弹窗）同一套视觉语言
 *   小云雀的实测样式（圆角 18/22、rgba(15,23,42,.18) 阴影）不照搬 —— 那是它的设计语言。
 *
 * ══════════ 小云雀的交互（照搬）══════════
 *   · 选中组 → 工具条浮在组上方
 *   · 背景色按钮 → 弹窗（8 色 + 选中打勾 + 点外部关 + 选完关 + 组切换关）
 *   · 排列按钮 → 下拉（5 项 + 各自图标 + 选完关）
 *   · 折叠按钮 → 文案随状态切换（折叠 / 展开）
 *   · 同一时间只开一个菜单（菜单协调器）
 *
 * ══════════ 架构 ══════════
 *   本组件只负责**摆位置 + 转发点击**：
 *     · 数据从 props 来（group 节点 + 当前 display）
 *     · 动作全部回调出去（onToggleCollapse / onSetBackground / onArrange ...）
 *   不在这里改节点、不在这里算几何 —— 那些是 EditorStage / groupRules 的职责。
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
    ARRANGE_LAYOUTS,
    ARRANGE_LABEL,
    ALIGN_LABEL,
    type ArrangeLayout,
    type AlignDirection,
} from "../business/groupArrange";
import {
    GROUP_BACKGROUND_PALETTE,
    groupBackgroundOptionOf,
    groupDisplayOf,
    isGroupCollapsed,
    type GroupDisplay,
} from "../business/groupRules";
import type { NodeModel } from "./nodeModel";

/** 工具条出现在组上方的间距（像素）*/
const TOOLBAR_OFFSET = 12;

/** 同一时间只允许一个菜单打开（等价小云雀的 menu coordinator）*/
type MenuId = "background" | "arrange" | null;

export type SelectionToolbarProps = {
    /** 当前选中的组（只有组才显示工具条）*/
    group: NodeModel;
    /** 组在屏幕上的位置（由 EditorStage 换算，组件不自己算视口）*/
    screenX: number;
    screenY: number;
    /** 是否有编辑权限 */
    canEdit: boolean;
    /** 折叠 / 展开（文案由内部按状态切换）*/
    onToggleCollapse: () => void;
    /** 选背景色；传空字符串 = 清除 */
    onSetBackground: (color: string) => void;
    /** 排列 */
    onArrange: (layout: ArrangeLayout) => void;
    /** 对齐（可选；组内成员对齐）*/
    onAlign?: (direction: AlignDirection) => void;
    /** 解组 */
    onUngroup: () => void;
};

export function SelectionToolbar({
    group,
    screenX,
    screenY,
    canEdit,
    onToggleCollapse,
    onSetBackground,
    onArrange,
    onAlign,
    onUngroup,
}: SelectionToolbarProps) {
    const [openMenu, setOpenMenu] = useState<MenuId>(null);
    const rootRef = useRef<HTMLDivElement>(null);

    const display: GroupDisplay = groupDisplayOf(group);
    const collapsed = isGroupCollapsed(group);
    const currentOption = groupBackgroundOptionOf(display.background);

    /**
     * 点外部关菜单（等价小云雀的 Fh）。
     *
     * 用 capture 阶段：否则点组卡时事件先被组卡吞掉，菜单关不掉。
     */
    useEffect(() => {
        if (!openMenu) return;
        const onDown = (e: PointerEvent) => {
            const t = e.target;
            if (!(t instanceof Node)) return;
            if (rootRef.current?.contains(t)) return;
            setOpenMenu(null);
        };
        document.addEventListener("pointerdown", onDown, true);
        return () => document.removeEventListener("pointerdown", onDown, true);
    }, [openMenu]);

    /**
     * ★ 组切换或颜色变化时自动关菜单（等价小云雀 `useEffect(() => close(), [key])`）。
     *   为什么需要：用户在菜单开着时点了别的组，旧菜单会浮在一个已不是当前组的卡上。
     */
    const menuKey = `${group.id}:${display.background ?? "default"}:${collapsed ? 1 : 0}`;
    useEffect(() => {
        setOpenMenu(null);
    }, [menuKey]);

    const toggleMenu = useCallback((id: MenuId) => {
        setOpenMenu((cur) => (cur === id ? null : id));
    }, []);

    const pickBackground = (color: string) => {
        if (!canEdit) return;
        onSetBackground(color);
        setOpenMenu(null); // 选完自动关（等价小云雀 onSelectComplete）
    };

    const pickArrange = (layout: ArrangeLayout) => {
        if (!canEdit) return;
        onArrange(layout);
        setOpenMenu(null);
    };

    return (
        <div
            ref={rootRef}
            className="selection-toolbar"
            /* 位置由调用方给（组件不算视口），translate 让它在组上方居中 */
            style={{ left: screenX, top: screenY - TOOLBAR_OFFSET }}
            onPointerDown={(e) => e.stopPropagation()}
            data-v-11564ed9=""
        >
            {/* ── 背景色（弹窗）── */}
            <span className="selection-toolbar-item" data-v-11564ed9="">
                <button
                    type="button"
                    className="selection-toolbar-btn"
                    aria-expanded={openMenu === "background"}
                    aria-haspopup="menu"
                    aria-label="背景色"
                    title="背景色"
                    disabled={!canEdit}
                    onClick={() => toggleMenu("background")}
                    data-v-11564ed9=""
                >
                    <i
                        className="selection-toolbar-swatch"
                        style={{ background: currentOption.swatchColor ?? "#E8E8E8" }}
                        aria-hidden="true"
                        data-v-11564ed9=""
                    />
                    <span data-v-11564ed9="">背景色</span>
                </button>
                {openMenu === "background" ? (
                    <div className="selection-toolbar-menu selection-toolbar-menu-row" role="menu" aria-label="背景色" data-v-11564ed9="">
                        {GROUP_BACKGROUND_PALETTE.map((c) => {
                            const active = currentOption.id === c.id;
                            return (
                                <button
                                    key={c.id}
                                    type="button"
                                    role="menuitem"
                                    className="selection-toolbar-swatch-btn"
                                    data-option-id={c.id}
                                    data-selected={active ? "true" : undefined}
                                    title={c.label}
                                    aria-label={c.label}
                                    aria-pressed={active}
                                    onClick={() => pickBackground("color" in c ? c.color : "")}
                                    data-v-11564ed9=""
                                >
                                    <span style={{ background: c.swatchColor }} aria-hidden="true" data-v-11564ed9="" />
                                    {active ? (
                                        <svg width="12" height="12" viewBox="0 0 18 18" fill="none" aria-hidden="true" data-v-11564ed9="">
                                            <path
                                                d="M3.75 9.25L7.25 12.75L14.25 5.25"
                                                stroke="currentColor"
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                strokeWidth="2.4"
                                            />
                                        </svg>
                                    ) : null}
                                </button>
                            );
                        })}
                    </div>
                ) : null}
            </span>

            {/* ── 排列（下拉）── */}
            <span className="selection-toolbar-item" data-v-11564ed9="">
                <button
                    type="button"
                    className="selection-toolbar-btn"
                    aria-expanded={openMenu === "arrange"}
                    aria-haspopup="menu"
                    aria-label="排列"
                    title="排列"
                    disabled={!canEdit}
                    onClick={() => toggleMenu("arrange")}
                    data-v-11564ed9=""
                >
                    <span data-v-11564ed9="">排列</span>
                </button>
                {openMenu === "arrange" ? (
                    <div className="selection-toolbar-menu" role="menu" aria-label="排列" data-v-11564ed9="">
                        {ARRANGE_LAYOUTS.map((layout) => (
                            <button
                                key={layout}
                                type="button"
                                role="menuitem"
                                className="selection-toolbar-menu-item"
                                data-arrange-action={layout}
                                onClick={() => pickArrange(layout)}
                                data-v-11564ed9=""
                            >
                                <span data-v-11564ed9="">{ARRANGE_LABEL[layout]}</span>
                            </button>
                        ))}
                        {/* 对齐放同一下拉里（小云雀是独立菜单，我们合并以省一次点击）*/}
                        {onAlign
                            ? (["left", "center", "right", "top", "middle", "bottom"] as const).map((dir) => (
                                  <button
                                      key={dir}
                                      type="button"
                                      role="menuitem"
                                      className="selection-toolbar-menu-item"
                                      data-align-action={dir}
                                      onClick={() => {
                                          if (!canEdit) return;
                                          onAlign(dir);
                                          setOpenMenu(null);
                                      }}
                                      data-v-11564ed9=""
                                  >
                                      <span data-v-11564ed9="">{ALIGN_LABEL[dir]}</span>
                                  </button>
                              ))
                            : null}
                    </div>
                ) : null}
            </span>

            {/* ── 折叠 / 展开（文案随状态切换）── */}
            <button
                type="button"
                className="selection-toolbar-btn"
                aria-label={collapsed ? "展开" : "折叠"}
                title={collapsed ? "显示组内节点" : "隐藏组内节点"}
                disabled={!canEdit}
                onClick={onToggleCollapse}
                data-action="group-collapse"
                data-v-11564ed9=""
            >
                <span data-v-11564ed9="">{collapsed ? "展开" : "折叠"}</span>
            </button>

            {/* ── 解组 ── */}
            <button
                type="button"
                className="selection-toolbar-btn"
                aria-label="解组"
                title="解组"
                disabled={!canEdit}
                onClick={onUngroup}
                data-action="ungroup"
                data-v-11564ed9=""
            >
                <span data-v-11564ed9="">解组</span>
            </button>
        </div>
    );
}
