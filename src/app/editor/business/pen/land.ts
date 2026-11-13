/**
 * land.ts —— 落库（层 L3）
 *
 * ⚠ 本层不写数据库/节点：它只把「锚点/命令流」整理成一份**完整的几何快照**，
 *    真正的写回由上层 commitContour.ts（S8）交给我们的节点系统。
 *
 * 来源：board.js
 *   fyt  绘制落库（导出的 e5 = penPointsToBrushLayer）  L211288
 *   J0   编辑落库总线（平移→锚点→重算变换）            L99703
 *   Wc   命令流包围盒                                  L20887
 *   cd   命令流 → 平滑标记                              L22398
 *   Pg   锚点包围盒                                    L62217
 *
 * ★两条落库路径（源码实证，都要实现）：
 *   · buildBrushSnapshot —— **首次绘制**完成时。求包围盒、转局部、闭合判定、产快照。
 *   · patchPathSnapshot  —— **编辑已有路径**时。命令流平移、反推锚点、重算变换。
 */

import {
    type Anchor,
    type PathCommand,
    type Vec2,
    anchorsToCommands,
    bboxOfAnchors,
    bboxOfCommands,
    commandsToAnchors,
    commandsToPathD,
    endpointOf,
    hasHandle,
    translateCommands,
} from "./geometry";
import { type TransformBox, recomputeBox } from "./transform";

/**
 * 闭合判定阈值（像素）。
 * 源码：L211307 `const f = s?.forceClosed || Math.hypot(h.x - d.x, h.y - d.y) < 10`
 *
 * ⚠ 这是**绘制时**的判定：首尾距离 < 10 像素就自动闭合成环。
 *    编辑态用的是 1e-6 的精确判定（L99739），两者不能混。
 */
export const AUTO_CLOSE_PX = 10;

/** 平滑判定：两柄反向的容差（源码 L211339 `|cpOut.x+cpIn.x|<0.5 && |cpOut.y+cpIn.y|<0.5`）*/
export const SMOOTH_SUM_EPS = 0.5;

/**
 * 结束路径时要不要闭合（"自动闭合路径"对勾的判定）。
 *
 * ★这个开关**源码里没有** —— 已确认：三个反编译文件全搜 `自动闭合` / `闭合` /
 *   `autoClose` 都是零命中。源码只有两条相关行为，且都已实现：
 *     · 绘制时点回首点 ±10px 自动闭合（L211307，见 AUTO_CLOSE_PX / shouldAutoClose）
 *     · 端点高亮（L94416）
 *   所以本函数是**按用户要求新增**的（用户 2026-11-13："自动闭合路径对勾没有做"）。
 *
 * 语义：开着对勾时，用「双击 / 回车」结束路径会**把末点连回首点**（形成闭合轮廓）；
 *       关掉则结束为开放路径。
 *
 * 为什么放在纯函数层：这是一条规则，不是界面细节；能被断言覆盖就不该散在组件里。
 *
 * @param autoClose 对勾是否打开
 * @param pointCount 当前锚点数
 */
export function shouldCloseOnFinish(autoClose: boolean, pointCount: number): boolean {
    /* 少于 2 点连线段都构不成，闭合没有意义 */
    return autoClose === true && pointCount >= 2;
}

/** 落库快照：字段名与研森 brush 图层一一对应（便于对照验收）*/
export type BrushSnapshot = {
    /** 局部坐标锚点（= 研森 `_penPoints`）*/
    penPoints: Anchor[];
    /** 世界坐标锚点（= 研森 `_brushPoints`，与 penPoints 并存）*/
    brushPoints: Vec2[];
    /** 命令流（= 研森 `_pathContent`，局部坐标）*/
    pathContent: PathCommand[];
    /** path d 字符串（= 研森 `brushPath`）*/
    brushPath: string;
    /** 平滑标记（= 研森 `_penSmoothPoints`）*/
    smoothPoints: boolean[];
    /** 局部原点在画布上的位置 */
    x: number;
    y: number;
    width: number;
    height: number;
    /** 原始尺寸（缩放前）*/
    originalWidth: number;
    originalHeight: number;
    /** 是否闭合 */
    closed: boolean;
};

/**
 * 判断一组锚点是否应自动闭合。
 * 源码：L211307
 */
export function shouldAutoClose(points: Anchor[], forceClosed = false): boolean {
    if (forceClosed) return true;
    if (points.length < 2) return false;
    const first = points[0];
    const last = points[points.length - 1];
    return Math.hypot(last.x - first.x, last.y - first.y) < AUTO_CLOSE_PX;
}

/**
 * 计算平滑标记的**初值**（首次绘制时用）。
 * 源码：L211339
 *   `!!(cpOut && cpIn && |cpOut.x+cpIn.x| < 0.5 && |cpOut.y+cpIn.y| < 0.5)`
 *
 * 语义：两柄方向相反、长度相当（和向量接近零）→ 该点是"平滑点"（手柄联动）。
 *      否则是尖角（两侧手柄独立）。
 */
export function initialSmoothFlags(points: Anchor[]): boolean[] {
    return points.map((p) => {
        if (!hasHandle(p.cpOut) || !hasHandle(p.cpIn)) return false;
        const sumX = Math.abs((p.cpOut?.x ?? 0) + (p.cpIn?.x ?? 0));
        const sumY = Math.abs((p.cpOut?.y ?? 0) + (p.cpIn?.y ?? 0));
        return sumX < SMOOTH_SUM_EPS && sumY < SMOOTH_SUM_EPS;
    });
}

/**
 * 从**命令流**反推平滑标记（编辑后重算用）。
 * 源码：L22398 `function cd(t, e)` —— 核心判定在 L22466-22467：
 *   `const m = (f.x*g.x + f.y*g.y) / (p*x); c.push(m <= -1 + 0.015)`
 *   即两柄方向余弦 <= -0.985（夹角 ≈ 180°）才算平滑。
 *
 * ⚠ 与 `initialSmoothFlags` 是**同一件事的两种写法**：
 *    初值用"和向量接近零"（快），重算用"点积余弦"（准，不依赖长度相等）。
 *    两者都要有，因为落库路径不同。
 *
 * 本实现只覆盖**单子路径**（第一期范围）。多子路径的下标映射（源码 Ij/Pz/zQ）
 * 留待布尔/拆分时再补。
 */
export function smoothFlagsFromCommands(commands: PathCommand[], points: Anchor[]): boolean[] {
    if (points.length === 0 || commands.length === 0) return points.map(() => false);

    /* 反推：每条 curve-to 的 c1 属于前一个锚点的 cpOut、c2 属于当前锚点的 cpIn */
    const cpIns: (Vec2 | undefined)[] = points.map(() => undefined);
    const cpOuts: (Vec2 | undefined)[] = points.map(() => undefined);

    let prevEnd: Vec2 | null = null;
    let index = 0;
    for (const cmd of commands) {
        const end = endpointOf(cmd);
        if (cmd.command === "move-to") {
            prevEnd = end;
            index += 1;
            continue;
        }
        if (cmd.command === "curve-to" && prevEnd) {
            const c1 = { x: cmd.params.c1x - prevEnd.x, y: cmd.params.c1y - prevEnd.y };
            const c2 = { x: cmd.params.c2x - end.x, y: cmd.params.c2y - end.y };
            if (index > 0 && index <= points.length) cpOuts[index - 1] = c1;
            if (index < points.length) cpIns[index] = c2;
            else if (index === points.length) cpIns[0] = c2; /* 闭合段回到首点 */
        }
        prevEnd = end;
        index += 1;
    }

    return points.map((_, i) => {
        const a = cpOuts[i];
        const b = cpIns[i];
        if (!a || !b) return false;
        const lenA = Math.hypot(a.x, a.y);
        const lenB = Math.hypot(b.x, b.y);
        if (lenA < 1e-8 || lenB < 1e-8) return false;
        const cos = (a.x * b.x + a.y * b.y) / (lenA * lenB);
        return cos <= -1 + 0.015; /* 源码 L22467 */
    });
}

/**
 * 首次绘制的落库快照。
 * 源码：L211288 `const fyt = (t, e, n, r, s)`
 *
 * 步骤（照源码）：
 *   ① 点数 < 2 → null
 *   ② 求包围盒（Pg，贝塞尔采样）
 *   ③ 锚点平移到局部（减 minX/minY），cpIn/cpOut 原样保留
 *   ④ 闭合判定：forceClosed || 首尾距离 < 10（L211307）
 *   ⑤ 局部点 → 命令流（ko）→ path d（cs）
 *   ⑥ 世界点另存一份（_brushPoints，源码 L211329）
 */
export function buildBrushSnapshot(
    worldPoints: Anchor[],
    opts: { forceClosed?: boolean; strokeWidth?: number } = {},
): BrushSnapshot | null {
    if (worldPoints.length < 2) return null;

    const box = bboxOfAnchors(worldPoints);
    const minX = box.minX;
    const minY = box.minY;

    /* ③ 平移到局部：位置减偏移，柄是相对量所以原样 */
    const localPoints: Anchor[] = worldPoints.map((p) => ({
        x: p.x - minX,
        y: p.y - minY,
        cpIn: p.cpIn ? { x: p.cpIn.x, y: p.cpIn.y } : undefined,
        cpOut: p.cpOut ? { x: p.cpOut.x, y: p.cpOut.y } : undefined,
    }));

    /* ④ 闭合判定（用**世界坐标**的首尾距离）*/
    const closed = shouldAutoClose(worldPoints, opts.forceClosed);

    /* ⑤ 命令流与 path d */
    const pathContent = anchorsToCommands(localPoints, closed);
    const brushPath = commandsToPathD(pathContent, closed);

    const width = Math.max(1, box.maxX - box.minX);
    const height = Math.max(1, box.maxY - box.minY);

    return {
        penPoints: localPoints,
        /* ⑥ 世界坐标另存（源码 L211329 `_brushPoints`）*/
        brushPoints: worldPoints.map((p) => ({ x: p.x, y: p.y })),
        pathContent,
        brushPath,
        smoothPoints: initialSmoothFlags(localPoints),
        x: minX,
        y: minY,
        width,
        height,
        originalWidth: width,
        originalHeight: height,
        closed,
    };
}

/** 编辑后的快照（落库总线返回的形状）*/
export type PatchedSnapshot = BrushSnapshot & {
    rotation?: number;
    flipX?: boolean;
    flipY?: boolean;
};

/**
 * 编辑已有路径后的快照重算。
 * 源码：L99703 `const J0 = r_1.useCallback((zt, ve, Be) => {...})`
 *
 * 步骤（照源码）：
 *   ① 命令流求包围盒（Wc）；无包围盒 → null
 *   ② 命令流整体平移到原点（minX/minY → 0）
 *   ③ 平移后命令流 → 锚点（aX）
 *   ④ 判闭合：命令流首 move-to 点 与 最后一条命令终点 重合（1e-6）
 *   ⑤ 调 recomputeBox（X0t）重算 x/y/width/height 与原始尺寸
 */
export function patchPathSnapshot(
    box: TransformBox,
    worldCommands: PathCommand[],
): PatchedSnapshot | null {
    if (worldCommands.length < 2) return null;

    /* ① 包围盒 */
    const b = bboxOfCommands(worldCommands);
    if (!b) return null;

    const width = b.maxX - b.minX;
    const height = b.maxY - b.minY;
    /* 源码 L99710-99713：包围盒退化成点时，用原尺寸兜底并把原点放中心 */
    const origW = box.originalWidth || box.width;
    const origH = box.originalHeight || box.height;
    const boxW = width > 0.000001 ? width : Math.max(0.000001, origW);
    const boxH = height > 0.000001 ? height : Math.max(0.000001, origH);
    const minX = width > 0.000001 ? b.minX : b.minX - boxW / 2;
    const minY = height > 0.000001 ? b.minY : b.minY - boxH / 2;

    /* ② 平移到原点 */
    const localCommands = translateCommands(worldCommands, -minX, -minY);

    /* ③ 转回锚点 */
    const anchors = commandsToAnchors(localCommands);
    if (anchors.length < 2) return null;

    /* ④ 闭合判定：命令流首尾点重合（1e-6）*/
    let firstMove: Vec2 | null = null;
    for (const cmd of localCommands) {
        if (cmd.command === "move-to") firstMove = endpointOf(cmd);
    }
    const lastEnd = endpointOf(localCommands[localCommands.length - 1]);
    const closed =
        !!firstMove &&
        Math.abs(firstMove.x - lastEnd.x) < 0.000001 &&
        Math.abs(firstMove.y - lastEnd.y) < 0.000001;

    /* ⑤ 重算变换 */
    const recomputed = recomputeBox({ minX, minY, maxX: minX + boxW, maxY: minY + boxH }, box);

    return {
        penPoints: anchors,
        brushPoints: [],
        pathContent: localCommands,
        brushPath: commandsToPathD(localCommands, closed),
        smoothPoints: smoothFlagsFromCommands(localCommands, anchors),
        x: recomputed.x,
        y: recomputed.y,
        width: recomputed.width,
        height: recomputed.height,
        originalWidth: recomputed.originalWidth,
        originalHeight: recomputed.originalHeight,
        closed,
        rotation: recomputed.rotation,
        flipX: recomputed.flipX,
        flipY: recomputed.flipY,
    };
}
