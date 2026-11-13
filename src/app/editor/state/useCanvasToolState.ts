/**
 * 工具状态（ToolState）—— 源码 `Oa / fd / bl / Ui / aa` 这一层。
 *
 * 职责边界（结构规矩：一层只管一件事）：
 *   · 当前工具、上次导航工具、导航工具持久化（源码 `Oa`/`fd`/`Vv`，L40398-40416）
 *   · 空格临时抓手（源码 `bl`；`ss` 是计算属性 `bl ? "hand" : Oa`，所以这里只存 spaceHeld）
 *   · 放置点（源码 `Ui/aa`；我们只用一个舞台局部点，世界点按需换算）
 *
 * 唯一写入口：`changeTool()`（导航工具才落盘），与源码 `jt(Oa, …)` 一致。
 */
import { useRef, useState } from "react";
import { readStore, writeStore } from "../../platform/storage";

/** 导航工具持久化键（源码 L40398：`ccs-os:canvas:navigation-tool:${user||local}`） */
const NAV_TOOL_KEY = "ccs-os:canvas:navigation-tool:local";

export type ToolId =
    | "select"
    | "hand"
    | "prompt"
    | "image"
    | "image-compare"
    | "mosaic"
    | "group"
    | "junction"
    | "sticky"
    | "generator"
    | "llm"
    | "table"
    /**
     * 钢笔（S10-1 接入）。
     *
     * ⚠ 它**不是**放置工具：不进 `TOOL_KIND`，所以 `isPlacementTool("pen")` 为 false，
     *    不会走"点击落点建卡"那条路（placement.ts:52-54 只认 TOOL_KIND 里有的）。
     * 绘制面是**轮廓预览的 SVG**（那里 viewBox 就是图像像素空间，换算已有唯一实现），
     * 所以钢笔不接在全局舞台上 —— 手势层不需要知道"pen"这个概念。
     */
    | "pen";

/** 导航工具（只有这两个会落盘/被 Esc 恢复） */
export type NavToolId = "select" | "hand";

export function useCanvasToolState() {
    /** 源码 `Oa`：初值读 localStorage，只认 hand，其它回落 select */
    const [tool, setTool] = useState<ToolId>(() => {
        try {
            return readStore(NAV_TOOL_KEY) === "hand" ? "hand" : "select";
        } catch {
            return "select";
        }
    });
    /** 源码 `fd`：上次导航工具；Esc / 落卡后用它恢复（源码 `xi()`） */
    const lastNavToolRef = useRef<ToolId>(tool);
    /** 源码 `bl`：空格按住 = 临时抓手（`ss = bl ? "hand" : Oa`） */
    const [spaceHeld, setSpaceHeld] = useState(false);
    /** 源码 `Ui/aa`：放置点（舞台局部坐标；null = 还没移动 / 已清） */
    const [placementPoint, setPlacementPoint] = useState<{ x: number; y: number } | null>(null);

    /** 切工具唯一入口：写状态 + 导航工具落盘（源码 `jt` 监听） */
    const changeTool = (next: ToolId) => {
        setTool(next);
        if (next === "select" || next === "hand") {
            lastNavToolRef.current = next;
            writeStore(NAV_TOOL_KEY, next);
        }
    };

    return {
        tool,
        changeTool,
        lastNavToolRef,
        spaceHeld,
        setSpaceHeld,
        placementPoint,
        setPlacementPoint,
    };
}
