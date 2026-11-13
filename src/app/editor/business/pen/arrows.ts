/**
 * arrows.ts —— 钢笔路径的**方向箭头**（层 L1 级纯函数，零 React / 零 DOM）
 *
 * 【为什么要单独一个模块】
 *   方向箭头是"预览装饰"，与状态机（draft.ts）无关，也与几何内核（geometry.ts）无关：
 *   它只由「锚点 + 是否闭合 + 屏幕像素比例」决定，能被纯函数断言覆盖。
 *   放在渲染层会变成"规则住在组件里"，那是本项目禁止的。
 *
 * 【★2026-11-13 修正：位置算错了】
 *   第一版我把箭头画在**端点上**，结果箭头与锚点圆圈重合 —— 用户直接指出
 *   "我们路径中间箭头与锚点重合了，研森的是在路径中间的"。
 *
 *   读源码（board.js L94346-94382）后确认真实规则：
 *     · 箭头**不在端点**，而是沿线段离端点 `120 * H` 个图像单位处
 *       （H = 1 屏幕像素对应多少图像单位；H=1 时就是 120 个图像单位），
 *       且**最多只到线段中点**（源码 `Math.min(...,0.5)` / `Math.max(...,0.5)`）。
 *     · 位置按**三次贝塞尔**取样（不是直线插值），方向用该点的**切向量**。
 *     · 两个箭头：
 *         ① 首段：从首点往后 120 单位处，朝前
 *         ② 开放路径：末段从末点往回 120 单位处，朝前；
 *            闭合路径（且 ≥3 点）：在"末点→首点"那段上离末点 120 单位处，朝首点。
 *     · 箭头三角形尺寸 `6.5 * H`，长 1.35×、半宽 0.85×（源码 zb L93868-93873）。
 *     · 整组 opacity 0.9（源码 L94375）。
 *
 * 【为什么不能自己用直线中点近似】
 *   控制柄存在时，线段中点的"曲线位置"与"直线中点"差得很远；
 *   切向也必须取曲线导数，否则箭头方向会偏 —— 两个都是用户能看出来的错。
 */
import { type Anchor, hasHandle } from "./geometry";

/** 箭头尺寸基准（源码 L94347 `const P = 6.5 * H`）*/
const ARROW_SIZE = 6.5;
/** 端点到箭头的距离预算，单位＝图像单位（源码 L94364 `const Et = 120 * H`）*/
const ARROW_OFFSET = 120;
/** 整组透明度（源码 L94375 `opacity={0.9}`）*/
export const ARROW_OPACITY = 0.9;

/** 采样点 + 切向量 */
export type Sample = { x: number; y: number; tx: number; ty: number };

/**
 * 三次贝塞尔在参数 t 处的位置与切向量。
 * 源码：L93876-93895 `_1(t, e, n)`
 *
 * ★控制点解析与源码一致：只有柄**有效**（|cp| ≥ 1e-6）才参与，
 *   否则退回锚点本身（等价于该侧是直线）。
 * ★返回值里 tx/ty 是**导数**（未归一化），除以模长才是方向。
 */
export function sampleSegmentAt(a: Anchor, b: Anchor, t: number): Sample {
    const r = 1 - t;
    const hasOut = hasHandle(a.cpOut);
    const hasIn = hasHandle(b.cpIn);
    const c1x = hasOut ? a.x + a.cpOut!.x : a.x;
    const c1y = hasOut ? a.y + a.cpOut!.y : a.y;
    const c2x = hasIn ? b.x + b.cpIn!.x : b.x;
    const c2y = hasIn ? b.y + b.cpIn!.y : b.y;

    const x = r * r * r * a.x + 3 * r * r * t * c1x + 3 * r * t * t * c2x + t * t * t * b.x;
    const y = r * r * r * a.y + 3 * r * r * t * c1y + 3 * r * t * t * c2y + t * t * t * b.y;
    /* 导数（源码 L93886-93887 同式）*/
    const tx = 3 * r * r * (c1x - a.x) + 6 * r * t * (c2x - c1x) + 3 * t * t * (b.x - c2x);
    const ty = 3 * r * r * (c1y - a.y) + 6 * r * t * (c2y - c1y) + 3 * t * t * (b.y - c2y);
    return { x, y, tx, ty };
}

/**
 * 箭头三角形 path。
 * 源码：L93859-93874 `zb(t, e, n, r, s)`
 *
 * 形状：尖端在 (x,y) 沿切向前方 1.35×size 处，底边两点在采样点两侧 ±0.85×size。
 * 切向长度为 0 时返回空串（源码 L93861-93863 同）。
 */
export function arrowTrianglePath(x: number, y: number, tx: number, ty: number, size: number): string {
    const len = Math.hypot(tx, ty);
    if (len < 1e-9) return "";
    const ux = tx / len;
    const uy = ty / len;
    /* 法向（源码 l = -c, u = a）*/
    const px = -uy;
    const py = ux;
    const tipX = x + ux * size * 1.35;
    const tipY = y + uy * size * 1.35;
    const b1x = x - px * size * 0.85;
    const b1y = y - py * size * 0.85;
    const b2x = x + px * size * 0.85;
    const b2y = y + py * size * 0.85;
    return (
        `M ${tipX.toFixed(2)} ${tipY.toFixed(2)} ` +
        `L ${b1x.toFixed(2)} ${b1y.toFixed(2)} ` +
        `L ${b2x.toFixed(2)} ${b2y.toFixed(2)} Z`
    );
}

/**
 * 从锚点 a 指向 b 的线段上，距离 a 为 `min(ARROW_OFFSET*H, 半条弦长)` 处的取样。
 * 源码：L94365-94368
 *   const wt = _1(Tt, p1, 0.5)                       // 弦中点
 *   Rt = |wt - Tt|                                    // = 弦长/2
 *   Pt = Rt > 1e-9 ? min(0.5*Et/Rt, 0.5) : 0.5
 *   _t = _1(Tt, p1, Pt)
 * 化简后位置距离 = min(Et, 弦长/2)。
 */
function sampleNearStart(a: Anchor, b: Anchor, unitPerScreenPx: number): Sample {
    const offset = ARROW_OFFSET * unitPerScreenPx;
    const halfChord = Math.hypot(b.x - a.x, b.y - a.y) / 2;
    const t = halfChord > 1e-9 ? Math.min((0.5 * offset) / halfChord, 0.5) : 0.5;
    return sampleSegmentAt(a, b, t);
}

/**
 * 从 a 指向 b 的线段上，**距 b** 为 `min(ARROW_OFFSET*H, 半条弦长)` 处的取样。
 * 源码：L94377-94380
 *   const le = _1(p[n-2], p[n-1], 0.5)
 *   Kt = |le - p[n-1]|
 *   pe = Kt > 1e-9 ? max(1 - 0.5*Et/Kt, 0.5) : 0.5
 *   Le = _1(p[n-2], p[n-1], pe)
 */
function sampleNearEnd(a: Anchor, b: Anchor, unitPerScreenPx: number): Sample {
    const offset = ARROW_OFFSET * unitPerScreenPx;
    const halfChord = Math.hypot(b.x - a.x, b.y - a.y) / 2;
    const t = halfChord > 1e-9 ? Math.max(1 - (0.5 * offset) / halfChord, 0.5) : 0.5;
    return sampleSegmentAt(a, b, t);
}

/**
 * 方向箭头 path 列表（0~2 个）。
 * 源码：L94346-94382
 *
 * @param points 锚点（顺序即路径顺序）
 * @param closed 是否闭合
 * @param unitPerScreenPx 1 个屏幕像素 = 多少图像单位（H）
 */
export function directionArrowPaths(points: Anchor[], closed: boolean, unitPerScreenPx: number): string[] {
    if (points.length < 2) return [];
    const H = unitPerScreenPx;
    const size = ARROW_SIZE * H;
    const out: string[] = [];

    /* ① 首段：从首点往后 offset 处，朝前 */
    {
        const s = sampleNearStart(points[0], points[1], H);
        const d = arrowTrianglePath(s.x, s.y, s.tx, s.ty, size);
        if (d) out.push(d);
    }

    /* ② 闭合且 ≥3 点：在「末点→首点」那段上离末点 offset 处，朝首点
          （源码 L94369-94375）*/
    if (closed && points.length >= 3) {
        const last = points[points.length - 1];
        const first = points[0];
        const s = sampleNearStart(last, first, H);
        const d = arrowTrianglePath(s.x, s.y, s.tx, s.ty, size);
        if (d) out.push(d);
    } else if (points.length >= 2) {
        /* ③ 开放路径：末段上离末点 offset 处，朝前（源码 L94377-94381）*/
        const a = points[points.length - 2];
        const b = points[points.length - 1];
        const s = sampleNearEnd(a, b, H);
        const d = arrowTrianglePath(s.x, s.y, s.tx, s.ty, size);
        if (d) out.push(d);
    }

    return out;
}
