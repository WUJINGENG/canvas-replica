/**
 * geometry.ts —— 钢笔几何原语（纯函数层 L1）
 *
 * ⚠ 本文件是**纯函数层**：不许 import React / 不许碰 DOM / 不许读 store。
 *    原因：这一层必须能被 node 断言覆盖（见 scripts/assert-pen.mjs --layer=geometry）。
 *
 * 来源：研森智能画布构建产物 `board.js`（反编译，215,383 行）
 *   board.js: C:\Users\17833\Desktop\0001\design-spec\_decompiled\board.js
 *   原始产物: _raw\js\infinite-board-tools-DjEmqG8m.js（4.57MB / 1879 行）
 *
 * 搬迁原则：**行为等价**。变量名按我们项目命名习惯重写（源码是压缩名 t/e/n/r），
 *          数学与阈值一字不改，每条断言带源码行号。
 *
 * 与研森的对应（字符串字段名反编译后完好，是可靠的契约）：
 *   我们的 PathCommand  ≡  研森 `_pathContent` 的元素
 *   我们的 Anchor       ≡  研森 `_penPoints` 的元素
 */

/** 点坐标 */
export type Vec2 = { x: number; y: number };

/** 路径命令：与研森 `_pathContent` 完全同构 */
export type PathCommand =
    | { command: "move-to"; params: { x: number; y: number } }
    | { command: "line-to"; params: { x: number; y: number } }
    | { command: "curve-to"; params: { x: number; y: number; c1x: number; c1y: number; c2x: number; c2y: number } };

/** 锚点：位置 + 两侧控制柄（柄是**相对锚点**的偏移量）*/
export type Anchor = {
    x: number;
    y: number;
    cpIn?: Vec2;
    cpOut?: Vec2;
    /**
     * 拖手柄时不写 cpOut（转锐角用）。
     * 源码：L180004 `const $e = Vt._breakCpOut === true`
     */
    _breakCpOut?: boolean;
    /**
     * 拖手柄时不写 cpIn（断开联动用）。
     * 源码：L180005 `const xn = Vt._skipCpIn === true`
     */
    _skipCpIn?: boolean;
};

/** 零判定默认容差（源码 L20560 `Q5(t, e = 1e-8)`）*/
export const EPS = 1e-8;

/** 柄"有内容"的容差（源码 L26560 `m1` 用 `du = 1e-6`）*/
export const HANDLE_EPS = 1e-6;

/* ══════════════ 一、基础判定 ══════════════ */

/**
 * 两点是否重合。
 * 源码：L20557 `function zc(t, e, n = 1e-8)`
 */
export function isCoincident(a: Vec2, b: Vec2, eps: number = EPS): boolean {
    return Math.abs(a.x - b.x) < eps && Math.abs(a.y - b.y) < eps;
}

/**
 * 向量是否为零（|x|<eps 且 |y|<eps）。
 * 源码：L20560 `function Q5(t, e = 1e-8)`
 *
 * ⚠ 注意：这是"零向量"，空值传入会崩（源码同样会崩，调用方保证有值）。
 *    判「柄是否存在」应该用 hasHandle / isZeroHandle（它们容忍空值）。
 */
export function isZeroVector(v: Vec2, eps: number = EPS): boolean {
    return Math.abs(v.x) < eps && Math.abs(v.y) < eps;
}

/**
 * 柄是否有实际内容（长度 > 1e-6）。
 * 源码：L26560 `const m1 = (t) => !!t && Math.hypot(t.x, t.y) > du`（du = 1e-6，L26559）
 *
 * 用于：圆角判定、平滑判定。**容忍 null/undefined**。
 */
export function hasHandle(v: Vec2 | null | undefined): boolean {
    return !!v && Math.hypot(v.x, v.y) > HANDLE_EPS;
}

/**
 * 柄是否"归零"（两轴都 < 1e-8）。
 * 源码：L93809 `const N0 = (t) => { if (t) { return |x|<1e-8 && |y|<1e-8 } return true }`
 *
 * ⚠ 空值返回 **true**（源码 L93813 的兜底）—— 这一点很关键：
 *    渲染时用 `P.cpIn && !N0(P.cpIn)` 判"要不要画柄"，
 *    若空值返回 false 就会画出零长度柄。
 */
export function isZeroHandle(v: Vec2 | null | undefined): boolean {
    if (v) return Math.abs(v.x) < EPS && Math.abs(v.y) < EPS;
    return true;
}

/**
 * path d 字符串是否闭合（结尾是 Z）。
 * 源码：L26561 `const Qz = (brushPath) => /z\s*$/i.test((brushPath||"").trim())`
 */
export function pathDIsClosed(d: string | null | undefined): boolean {
    return /z\s*$/i.test((d || "").trim());
}

/* ══════════════ 二、命令构造 / 解读 ══════════════ */

/** 源码：L20563 `function bo(t)` */
export function moveTo(p: Vec2): PathCommand {
    return { command: "move-to", params: { x: p.x, y: p.y } };
}

/** 源码：L20572 `function fs(t)` */
export function lineTo(p: Vec2): PathCommand {
    return { command: "line-to", params: { x: p.x, y: p.y } };
}

/**
 * 源码：L20581 `function Os(t, e, n)`
 * 参数顺序：终点 t、第一控制点 e(c1)、第二控制点 n(c2)
 */
export function curveTo(p: Vec2, c1: Vec2, c2: Vec2): PathCommand {
    return { command: "curve-to", params: { x: p.x, y: p.y, c1x: c1.x, c1y: c1.y, c2x: c2.x, c2y: c2.y } };
}

/**
 * 取命令的终点坐标。
 * 源码：L20594 `function Kr({ params }) { return { x: params.x, y: params.y } }`
 */
export function endpointOf(cmd: PathCommand): Vec2 {
    return { x: cmd.params.x, y: cmd.params.y };
}

/* ══════════════ 三、点 ⇄ 命令流 ══════════════ */

/**
 * 锚点数组 → 命令流。
 * 源码：L21127 `function ko(t, e = false)`（逐行对照）
 *
 * 规则（比"双柄=曲线、无柄=直线"复杂，源码有 4 种分支 + 闭合单独 4 种）：
 *   第一点 → move-to
 *   相邻 A→B：
 *     A.cpOut 有 且 B.cpIn 有 → curve-to(B, A+cpOut, B+cpIn)
 *     A.cpOut 有 且 B.cpIn 无 → curve-to(B, A+cpOut, B)
 *     A.cpOut 无 且 B.cpIn 有 → curve-to(B, A,      B+cpIn)
 *     都没有              → line-to(B)
 *   若 closed 且点数≥2，最后补一段回到首点（同样 4 分支）
 */
export function anchorsToCommands(points: Anchor[], closed = false): PathCommand[] {
    if (points.length === 0) return [];

    const out: PathCommand[] = [];
    const first = points[0];
    out.push(moveTo({ x: first.x, y: first.y }));

    for (let i = 1; i < points.length; i += 1) {
        const prev = points[i - 1];
        const cur = points[i];
        const prevHasOut = !!prev.cpOut && !isZeroVector(prev.cpOut);
        const curHasIn = !!cur.cpIn && !isZeroVector(cur.cpIn);

        if (prevHasOut && curHasIn) {
            out.push(
                curveTo(
                    { x: cur.x, y: cur.y },
                    { x: prev.x + (prev.cpOut?.x || 0), y: prev.y + (prev.cpOut?.y || 0) },
                    { x: cur.x + (cur.cpIn?.x || 0), y: cur.y + (cur.cpIn?.y || 0) },
                ),
            );
        } else if (prevHasOut) {
            /* 只有前点有柄：第二控制点退化为终点本身 */
            out.push(
                curveTo(
                    { x: cur.x, y: cur.y },
                    { x: prev.x + (prev.cpOut?.x || 0), y: prev.y + (prev.cpOut?.y || 0) },
                    { x: cur.x, y: cur.y },
                ),
            );
        } else if (curHasIn) {
            /* 只有后点有柄：第一控制点退化为前点本身 */
            out.push(
                curveTo(
                    { x: cur.x, y: cur.y },
                    { x: prev.x, y: prev.y },
                    { x: cur.x + (cur.cpIn?.x || 0), y: cur.y + (cur.cpIn?.y || 0) },
                ),
            );
        } else {
            out.push(lineTo({ x: cur.x, y: cur.y }));
        }
    }

    /* 闭合段（源码 L21190-21241）：从末点回到首点 */
    if (closed && points.length >= 2) {
        const last = points[points.length - 1];
        const lastHasOut = !!last.cpOut && !isZeroVector(last.cpOut);
        const firstHasIn = !!first.cpIn && !isZeroVector(first.cpIn);

        if (lastHasOut && firstHasIn) {
            out.push(
                curveTo(
                    { x: first.x, y: first.y },
                    { x: last.x + (last.cpOut?.x || 0), y: last.y + (last.cpOut?.y || 0) },
                    { x: first.x + (first.cpIn?.x || 0), y: first.y + (first.cpIn?.y || 0) },
                ),
            );
        } else if (lastHasOut) {
            out.push(
                curveTo(
                    { x: first.x, y: first.y },
                    { x: last.x + (last.cpOut?.x || 0), y: last.y + (last.cpOut?.y || 0) },
                    { x: first.x, y: first.y },
                ),
            );
        } else if (firstHasIn) {
            out.push(
                curveTo(
                    { x: first.x, y: first.y },
                    { x: last.x, y: last.y },
                    { x: first.x + (first.cpIn?.x || 0), y: first.y + (first.cpIn?.y || 0) },
                ),
            );
        } else {
            out.push(lineTo({ x: first.x, y: first.y }));
        }
    }

    return out;
}

/**
 * 命令流 → 锚点数组。
 * 源码：L20985 `function aX(t)`
 *
 * 单子路径（L21059-21125）：
 *   · 先取每条的终点
 *   · 若首尾重合（且 ≥3 条）→ **弹掉末尾重复点**（L21071-21074）
 *   · 再回扫命令：curve-to 的 c1 反推前一锚点 cpOut、c2 反推当前锚点 cpIn
 *   · 闭合段的最后一条 curve-to 特殊处理（回卷到首点）
 * 多子路径（L20995-21058）：递归拆分后合并同位置锚点（`Pz`）
 *
 * ⚠ 本实现只覆盖**单子路径**（第一期只画单条路径；多子路径是布尔/拆分时才需要）。
 *    多子路径留到需要时再补，并同步补断言。
 */
export function commandsToAnchors(commands: PathCommand[]): Anchor[] {
    if (commands.length === 0) return [];

    const pts: Vec2[] = commands.map((c) => ({ x: c.params.x, y: c.params.y }));
    if (pts.length === 0) return [];

    const firstPt = pts[0];
    const lastPt = pts[pts.length - 1];
    const isClosedLoop = pts.length >= 3 && isCoincident(lastPt, firstPt, 0.000001);
    if (isClosedLoop) pts.pop(); /* 源码 L21073 */

    const anchors: Anchor[] = pts.map((p) => ({ x: p.x, y: p.y }));

    let prevEnd: Vec2 | null = null;
    let index = 0;
    for (const cmd of commands) {
        const end = endpointOf(cmd);
        if (cmd.command === "move-to") {
            prevEnd = end;
            index += 1;
            continue;
        }
        /* 闭合段：最后一条命令回到首点 → cpIn 写到 anchors[0]，cpOut 写到末锚点 */
        const isClosingSegment = isClosedLoop && index === anchors.length;

        if (cmd.command === "curve-to" && prevEnd) {
            const c1 = { x: cmd.params.c1x, y: cmd.params.c1y };
            const c2 = { x: cmd.params.c2x, y: cmd.params.c2y };
            if (isClosingSegment) {
                if (anchors.length > 0) {
                    anchors[anchors.length - 1].cpOut = { x: c1.x - prevEnd.x, y: c1.y - prevEnd.y };
                }
                anchors[0].cpIn = { x: c2.x - end.x, y: c2.y - end.y };
            } else {
                if (index > 0) {
                    anchors[index - 1].cpOut = { x: c1.x - prevEnd.x, y: c1.y - prevEnd.y };
                }
                if (index < anchors.length) {
                    anchors[index].cpIn = { x: c2.x - end.x, y: c2.y - end.y };
                }
            }
        }
        prevEnd = end;
        if (!isClosingSegment) index += 1;
    }

    return anchors;
}

/**
 * 命令流 → path d 字符串。
 * 源码：L21548 `function cs(t, e = false)`
 *
 * ⚠ 精度固定 `toFixed(2)`（源码 L21556-21562），这是判等与导出的口径，不许改。
 */
export function commandsToPathD(commands: PathCommand[], closed = false): string {
    if (commands.length === 0) return "";
    const parts: string[] = [];
    for (const cmd of commands) {
        switch (cmd.command) {
            case "move-to":
                parts.push(`M ${cmd.params.x.toFixed(2)} ${cmd.params.y.toFixed(2)}`);
                break;
            case "line-to":
                parts.push(`L ${cmd.params.x.toFixed(2)} ${cmd.params.y.toFixed(2)}`);
                break;
            case "curve-to":
                parts.push(
                    `C ${cmd.params.c1x.toFixed(2)} ${cmd.params.c1y.toFixed(2)}, ` +
                        `${cmd.params.c2x.toFixed(2)} ${cmd.params.c2y.toFixed(2)}, ` +
                        `${cmd.params.x.toFixed(2)} ${cmd.params.y.toFixed(2)}`,
                );
                break;
        }
    }
    if (closed && parts.length > 1) parts.push("Z");
    return parts.join(" ");
}

/**
 * 命令流整体平移（c1/c2 一起偏移）。
 * 源码：L20945 `function k0(t, e)` —— e 是 {i: {x,y,c1x,c1y,c2x,c2y}} 偏移表
 *
 * 我们简化成"统一偏移量"，因为源码里那张表所有分量都是同一个值
 * （用在 J0：把命令流平移到包围盒原点）。
 */
export function translateCommands(commands: PathCommand[], dx: number, dy: number): PathCommand[] {
    return commands.map((cmd) => {
        if (cmd.command === "curve-to") {
            return {
                command: "curve-to" as const,
                params: {
                    x: cmd.params.x + dx,
                    y: cmd.params.y + dy,
                    c1x: cmd.params.c1x + dx,
                    c1y: cmd.params.c1y + dy,
                    c2x: cmd.params.c2x + dx,
                    c2y: cmd.params.c2y + dy,
                },
            };
        }
        return { command: cmd.command, params: { x: cmd.params.x + dx, y: cmd.params.y + dy } } as PathCommand;
    });
}

/* ══════════════ 四、包围盒 ══════════════ */

/** 贝塞尔采样份数（源码 L62236：`for (let p = 1; p < 20; p++)` → 19 个内点）*/
const BEZIER_SAMPLES = 20;

/** 三次贝塞尔在 t 处的点（源码 L62239-62240 的内联公式）*/
function cubicAt(p0: number, c1: number, c2: number, p3: number, t: number): number {
    const m = 1 - t;
    return m * m * m * p0 + 3 * m * m * t * c1 + 3 * m * t * t * c2 + t * t * t * p3;
}

/**
 * 锚点数组的真实包围盒。
 * 源码：L62217 `const Pg = (t) => {...}`
 *
 * ⚠ **必须按贝塞尔采样求，不能只取控制点**：
 *    控制点在外侧，直接取会让包围盒偏大（源码就是这么做的，L62236-62248）。
 */
export function bboxOfAnchors(points: Anchor[]): { minX: number; minY: number; maxX: number; maxY: number } {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (let i = 0; i < points.length; i += 1) {
        const p = points[i];
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);

        /* 只有"相邻两点构成一段曲线"时才采样（源码 L62228-62231） */
        if (i < points.length - 1) {
            const a = points[i];
            const b = points[i + 1];
            if (a.cpOut && b.cpIn) {
                const c1x = a.x + a.cpOut.x;
                const c1y = a.y + a.cpOut.y;
                const c2x = b.x + b.cpIn.x;
                const c2y = b.y + b.cpIn.y;
                for (let s = 1; s < BEZIER_SAMPLES; s += 1) {
                    const t = s / BEZIER_SAMPLES;
                    const x = cubicAt(a.x, c1x, c2x, b.x, t);
                    const y = cubicAt(a.y, c1y, c2y, b.y, t);
                    if (x < minX) minX = x;
                    if (x > maxX) maxX = x;
                    if (y < minY) minY = y;
                    if (y > maxY) maxY = y;
                }
            }
        }
    }

    return { minX, minY, maxX, maxY };
}

/**
 * 命令流的真实包围盒（同样按曲线采样）。
 * 源码：L20887 `function Wc(t)`（用 `ZN` 求线段盒、贝塞尔采样处理 curve-to）
 *
 * ⚠ 与 `bboxOfAnchors` 的差别：这里输入是**命令流**（曲线控制点已在 c1/c2 里），
 *    不是锚点。两者公式等价，但数据来源不同，都要有。
 */
export function bboxOfCommands(commands: PathCommand[]): { minX: number; minY: number; maxX: number; maxY: number } | null {
    if (commands.length === 0) return null;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let prev: Vec2 | null = null;

    const include = (x: number, y: number) => {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
    };

    for (const cmd of commands) {
        const end = endpointOf(cmd);
        switch (cmd.command) {
            case "move-to":
                include(end.x, end.y);
                prev = end;
                break;
            case "line-to":
                include(end.x, end.y);
                prev = end;
                break;
            case "curve-to": {
                if (prev) {
                    const { c1x, c1y, c2x, c2y, x, y } = cmd.params;
                    for (let s = 0; s <= BEZIER_SAMPLES; s += 1) {
                        const t = s / BEZIER_SAMPLES;
                        include(cubicAt(prev.x, c1x, c2x, x, t), cubicAt(prev.y, c1y, c2y, y, t));
                    }
                } else {
                    include(end.x, end.y);
                }
                prev = end;
                break;
            }
        }
    }

    return { minX, minY, maxX, maxY };
}
