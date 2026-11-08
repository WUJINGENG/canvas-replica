/**
 * d3-contour-lite.ts — d3-contour 的 `contours()` **自包含版本**（无外部依赖）
 *
 * ── 为什么内联而不是 npm 安装（2026-11-03 决策）──────────────────────────
 * 本项目 package.json 里 `antd@6` 与 `@ant-design/pro-components@3.0.0-beta.3`
 * （peer 要求 antd@^5）本来就有 ERESOLVE 冲突 —— 装任何新包都会撞，与 d3-contour 无关。
 * 用 --force / --legacy-peer-deps 装会污染整棵依赖树（跳过 peer 校验，隐患不可控），
 * 所以采用**内联源码**：contours() 是 marching-squares 算法、约 200 行、不常变，
 * 内联后零依赖零冲突。等 antd 冲突修好后可随时换回 npm 包（导出接口一致）。
 *
 * ── 许可证（ISC，允许商用与修改，保留声明即可）────────────────────────────
 *   Copyright 2012-2023 Mike Bostock
 *
 *   Permission to use, copy, modify, and/or distribute this software for any purpose
 *   with or without fee is hereby granted, provided that the above copyright notice
 *   and this permission notice appear in all copies.
 *
 *   THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
 *   REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
 *   FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
 *   INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
 *   OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
 *   TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
 *   THIS SOFTWARE.
 *
 * ── 与原版的对应关系（便于将来换回 npm 包时对照）────────────────────────────
 *   本文件第 1 节 ← d3-array: count / extent / thresholdSturges / ticks / nice
 *   本文件第 2 节 ← d3-contour: cases 表 / isorings / stitch / index / smoothLinear
 *   本文件第 3 节 ← d3-contour: contours() 工厂（size / thresholds / smooth / contour）
 *   算法逻辑逐行照搬，只做 TypeScript 类型标注与依赖内联。
 */

// ═══════════════════════════════════════════════════════════════════
// 第 1 节：d3-array 的 5 个工具（原样搬，只加类型）
// ═══════════════════════════════════════════════════════════════════

/** 有效数字个数（d3-array: count） */
function countValues(values: ArrayLike<number>): number {
    let total = 0;
    // 用下标遍历而非 for...of：ArrayLike 不一定有 Symbol.iterator（Float64Array 有，纯对象没有）
    for (let i = 0; i < values.length; i += 1) {
        const raw = values[i];
        if (raw != null && +raw >= +raw) ++total;
    }
    return total;
}

/** 只接受有限数（d3-array 内部用的过滤器，extent(values, finite) 依赖它） */
const finite = (value: number): boolean => isFinite(value);

/** [最小值, 最大值]（d3-array: extent，带 valueof 过滤） */
function extentValues(values: ArrayLike<number>, valueof: (v: number) => number): [number, number] {
    let min: number | undefined;
    let max: number | undefined;
    // 用下标遍历而非 for...of：ArrayLike 不一定有 Symbol.iterator
    for (let i = 0; i < values.length; i += 1) {
        let value = valueof(values[i]);
        if (value != null && (value = +value) >= value) {
            if (min === undefined) {
                min = value;
                max = value;
            } else {
                if (value < min) min = value;
                if (value > (max as number)) max = value;
            }
        }
    }
    return [min ?? 0, max ?? 0];
}

/** Sturges 分箱数（d3-array: thresholdSturges） */
function thresholdSturges(values: ArrayLike<number>): number {
    return Math.max(1, Math.ceil(Math.log(countValues(values)) / Math.LN2) + 1);
}

// ticks 的倍率常量（d3-array: ticks / tickIncrement 共用内核）
const e10 = Math.sqrt(50);
const e5 = Math.sqrt(10);
const e2 = Math.sqrt(2);

/** 刻度步长的内部规格（d3-array: tickSpec） */
function tickSpec(start: number, stop: number, count: number): [number, number, number] {
    const step = (stop - start) / Math.max(0, count);
    const power = Math.floor(Math.log10(step));
    const error = step / Math.pow(10, power);
    const factor = error >= e10 ? 10 : error >= e5 ? 5 : error >= e2 ? 2 : 1;
    let i1: number;
    let i2: number;
    let inc: number;
    if (power < 0) {
        inc = Math.pow(10, -power) / factor;
        i1 = Math.round(start * inc);
        i2 = Math.round(stop * inc);
        if (i1 / inc < start) ++i1;
        if (i2 / inc > stop) --i2;
        inc = -inc;
    } else {
        inc = Math.pow(10, power) * factor;
        i1 = Math.round(start / inc);
        i2 = Math.round(stop / inc);
        if (i1 * inc < start) ++i1;
        if (i2 * inc > stop) --i2;
    }
    if (i2 < i1 && 0.5 <= count && count < 2) return tickSpec(start, stop, count * 2);
    return [i1, i2, inc];
}

/** 刻度步长（d3-array: tickIncrement） */
function tickIncrement(start: number, stop: number, count: number): number {
    return tickSpec(+start, +stop, +count)[2];
}

/** 刻度数组（d3-array: ticks，支持反向区间） */
function ticks(start: number, stop: number, count: number): number[] {
    stop = +stop;
    start = +start;
    count = +count;
    if (!(count > 0)) return [];
    if (start === stop) return [start];
    const reverse = stop < start;
    const [i1, i2, inc] = reverse ? tickSpec(stop, start, count) : tickSpec(start, stop, count);
    if (!(i2 >= i1)) return [];
    const n = i2 - i1 + 1;
    const result = new Array<number>(n);
    if (reverse) {
        if (inc < 0) for (let i = 0; i < n; ++i) result[i] = (i2 - i) / -inc;
        else for (let i = 0; i < n; ++i) result[i] = (i2 - i) * inc;
    } else {
        if (inc < 0) for (let i = 0; i < n; ++i) result[i] = (i1 + i) / -inc;
        else for (let i = 0; i < n; ++i) result[i] = (i1 + i) * inc;
    }
    return result;
}

/** 把区间扩到"好看"的刻度边界（d3-array: nice） */
function niceRange(start: number, stop: number, count: number): [number, number] {
    let prestep: number | undefined;
    while (true) {
        const step = tickIncrement(start, stop, count);
        if (step === prestep) return [start, stop];
        if (step > 0) {
            start = Math.floor(start / step) * step;
            stop = Math.ceil(stop / step) * step;
        } else if (step < 0) {
            start = Math.ceil(start * step) / step;
            stop = Math.floor(stop * step) / step;
        } else {
            return [start, stop];
        }
        prestep = step;
    }
}

// d3-contour 本地小工具（原样搬）
const ascending = (a: number, b: number) => a - b;
const constant = <T>(value: T) => () => value;
const noop = () => {};

/** 环的面积（d3-contour: area）—— 正负号用来判断外环 / 孔 */
function ringArea(ring: number[][]): number {
    let i = -1;
    const n = ring.length;
    let a: number[];
    let b = ring[n - 1];
    let area = 0;
    while (++i < n) {
        a = b;
        b = ring[i];
        area += a[1] * b[0] - a[0] * b[1];
    }
    return area / 2;
}

/** 点是否在环内（d3-contour: contains，返回 -1 表示不在） */
function ringContains(ring: number[][], hole: number[]): number {
    let i = -1;
    const n = ring.length;
    let a: number[];
    let b = ring[n - 1];
    const x = hole[0];
    const y = hole[1];
    let inside = false;
    while (++i < n) {
        a = b;
        b = ring[i];
        if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) {
            inside = !inside;
        }
    }
    return inside ? 1 : -1;
}

// ═══════════════════════════════════════════════════════════════════
// 第 2 节：marching squares 的 cases 表（原文照抄，坐标是格子内的相对值）
// ═══════════════════════════════════════════════════════════════════

type Segment = [[number, number], [number, number]];

// prettier-ignore
const cases: Segment[][] = [
    [],
    [[[1.0, 1.5], [0.5, 1.0]]],
    [[[1.5, 1.0], [1.0, 1.5]]],
    [[[1.5, 1.0], [0.5, 1.0]]],
    [[[1.0, 0.5], [1.5, 1.0]]],
    [[[1.0, 1.5], [0.5, 1.0]], [[1.0, 0.5], [1.5, 1.0]]],
    [[[1.0, 0.5], [1.0, 1.5]]],
    [[[1.0, 0.5], [0.5, 1.0]]],
    [[[0.5, 1.0], [1.0, 0.5]]],
    [[[1.0, 1.5], [1.0, 0.5]]],
    [[[0.5, 1.0], [1.0, 0.5]], [[1.5, 1.0], [1.0, 1.5]]],
    [[[1.5, 1.0], [1.0, 0.5]]],
    [[[0.5, 1.0], [1.5, 1.0]]],
    [[[1.0, 1.5], [1.5, 1.0]]],
    [[[0.5, 1.0], [1.0, 1.5]]],
    [],
];

// ═══════════════════════════════════════════════════════════════════
// 第 3 节：contours() 工厂（照搬 d3-contour：size / thresholds / smooth / contour）
// ═══════════════════════════════════════════════════════════════════

/** 轮廓输出（d3 的 GeoJSON MultiPolygon 形状） */
export type ContourMultiPolygon = {
    type: "MultiPolygon";
    value: number;
    /** [多边形][环][点][x|y] */
    coordinates: number[][][][];
};

/** 阈值：数字 = 期望分箱数；数组 = 指定阈值；函数 = 自定义 */
export type ContourThresholdInput = number | number[] | ((values: ArrayLike<number>) => number | number[]);

/** 一个可调用的轮廓生成器（与 d3-contour 的返回值同形状） */
export type ContourGenerator = {
    (values: ArrayLike<number>): ContourMultiPolygon[];
    /** 设置/读取网格尺寸 [dx, dy] */
    size(): [number, number];
    size(next: [number, number]): ContourGenerator;
    /** 设置/读取阈值 */
    thresholds(): ContourThresholdInput;
    thresholds(next: ContourThresholdInput): ContourGenerator;
    /** 设置/读取平滑开关 */
    smooth(): boolean;
    smooth(next: boolean): ContourGenerator;
    /** 只算某个阈值上的轮廓（d3 原版同名的 contour 方法） */
    contour(values: ArrayLike<number>, value: number): ContourMultiPolygon;
};

/**
 * 创建轮廓生成器（与 d3-contour 的 `contours()` 同签名、同用法）。
 *
 * @example
 *   const gen = contours().size([w, h]).thresholds(1);
 *   const polygons = gen(floatValues);   // → MultiPolygon[]
 */
export function contours(): ContourGenerator {
    let dx = 1;
    let dy = 1;
    let threshold: ContourThresholdInput | ((values: ArrayLike<number>) => number | number[]) = thresholdSturges;
    let smoothEnabled = false;

    /** 网格索引：把 (x, y) 映射成 fragmentByStart/End 的数组下标 */
    function index(point: number[]): number {
        return point[0] * 2 + point[1] * (dx + 1) * 4;
    }

    /** 判定某格点是否在等值线上方（返回 0/1） */
    function above(a: number, value: number): number {
        return a - value > 0 ? 1 : 0;
    }

    /** 线性平滑（只在 smooth 开启时被调用） */
    function smoothLinear(ring: number[][], values: ArrayLike<number>, value: number): void {
        ring.forEach((point) => {
            const x = point[0];
            const y = point[1];
            const xt = x | 0;
            const yt = y | 0;
            const v1 = values[yt * dx + xt];
            if (x > 0 && x < dx && xt === x) {
                point[0] = smooth1(x, values[yt * dx + xt - 1], v1, value);
            }
            if (y > 0 && y < dy && yt === y) {
                point[1] = smooth1(y, values[(yt - 1) * dx + xt], v1, value);
            }
        });
    }

    /** 单点线性插值（d3-contour: smooth1） */
    function smooth1(x: number, v0: number, v1: number, value: number): number {
        const a = value - v0;
        const b = v1 - v0;
        return isNaN(b) ? x : x + a / b;
    }

    /** marching squares：追踪所有等值环（d3-contour: isorings） */
    function isorings(values: ArrayLike<number>, value: number, callback: (ring: number[][]) => void): void {
        // fragment = 一段未闭合的折线 { start, end, ring }
        type Fragment = { start: number; end: number; ring: number[][] };
        const fragmentByStart: Record<number, Fragment> = {};
        const fragmentByEnd: Record<number, Fragment> = {};
        let x: number;
        let y: number;
        let t0: number;
        let t1: number;
        let t2: number;
        let t3: number;

        function stitch(line: Segment): void {
            const start: number[] = [line[0][0] + x, line[0][1] + y];
            const end: number[] = [line[1][0] + x, line[1][1] + y];
            const startIndex = index(start);
            const endIndex = index(end);
            // 注意：这里不用 d3 原文的 `if ((f = ...))` 写法 —— TS 会把 f 收窄成 never，
            // 拆成"先取再判断"语义完全相同（fragmentByEnd/Start 都用数字键存 Fragment）
            const fragAtEndStart: Fragment | undefined = fragmentByEnd[startIndex];
            if (fragAtEndStart) {
                const f = fragAtEndStart;
                const fragAtStartEnd: Fragment | undefined = fragmentByStart[endIndex];
                if (fragAtStartEnd) {
                    const g = fragAtStartEnd;
                    delete fragmentByEnd[f.end];
                    delete fragmentByStart[g.start];
                    if (f === g) {
                        f.ring.push(end);
                        callback(f.ring);
                    } else {
                        const merged: Fragment = { start: f.start, end: g.end, ring: f.ring.concat(g.ring) };
                        fragmentByStart[f.start] = merged;
                        fragmentByEnd[g.end] = merged;
                    }
                } else {
                    delete fragmentByEnd[f.end];
                    f.ring.push(end);
                    f.end = endIndex;
                    fragmentByEnd[f.end] = f;
                }
                return;
            }
            const fragAtStartEnd: Fragment | undefined = fragmentByStart[endIndex];
            if (fragAtStartEnd) {
                const f = fragAtStartEnd;
                const fragAtEndStart2: Fragment | undefined = fragmentByEnd[startIndex];
                if (fragAtEndStart2) {
                    const g = fragAtEndStart2;
                    delete fragmentByStart[f.start];
                    delete fragmentByEnd[g.end];
                    if (f === g) {
                        f.ring.push(end);
                        callback(f.ring);
                    } else {
                        const merged: Fragment = { start: g.start, end: f.end, ring: g.ring.concat(f.ring) };
                        fragmentByStart[g.start] = merged;
                        fragmentByEnd[f.end] = merged;
                    }
                } else {
                    delete fragmentByStart[f.start];
                    f.ring.unshift(start);
                    f.start = startIndex;
                    fragmentByStart[f.start] = f;
                }
                return;
            }
            {
                const fragment: Fragment = { start: startIndex, end: endIndex, ring: [start, end] };
                fragmentByStart[startIndex] = fragment;
                fragmentByEnd[endIndex] = fragment;
            }
        }

        // 首行特殊处理（y = -1，t2 = t3 = 0）
        x = y = -1;
        t1 = above(values[0], value);
        cases[t1 << 1].forEach(stitch);
        while (++x < dx - 1) {
            t0 = t1;
            t1 = above(values[x + 1], value);
            cases[t0 | (t1 << 1)].forEach(stitch);
        }
        cases[t1 << 0].forEach(stitch);

        // 中间行通用处理
        while (++y < dy - 1) {
            x = -1;
            t1 = above(values[y * dx + dx], value);
            t2 = above(values[y * dx], value);
            cases[(t1 << 1) | (t2 << 2)].forEach(stitch);
            while (++x < dx - 1) {
                t0 = t1;
                t1 = above(values[y * dx + dx + x + 1], value);
                t3 = t2;
                t2 = above(values[y * dx + x + 1], value);
                cases[t0 | (t1 << 1) | (t2 << 2) | (t3 << 3)].forEach(stitch);
            }
            cases[t1 | (t2 << 3)].forEach(stitch);
        }

        // 末行特殊处理（y = dy - 1，t0 = t1 = 0）
        x = -1;
        t2 = values[y * dx] >= value ? 1 : 0;
        cases[t2 << 2].forEach(stitch);
        while (++x < dx - 1) {
            t3 = t2;
            t2 = above(values[y * dx + x + 1], value);
            cases[(t2 << 2) | (t3 << 3)].forEach(stitch);
        }
        cases[t2 << 3].forEach(stitch);
    }

    /** 在某个阈值上算一条轮廓（d3-contour: contour） */
    function contourAt(values: ArrayLike<number>, value: number): ContourMultiPolygon {
        const v = value == null ? NaN : +value;
        if (isNaN(v)) throw new Error(`invalid value: ${value}`);

        const polygons: number[][][][] = [];
        const holes: number[][][] = [];

        isorings(values, v, (ring: number[][]) => {
            if (smoothEnabled) smoothLinear(ring, values, v);
            if (ringArea(ring) > 0) polygons.push([ring]);
            else holes.push(ring);
        });

        holes.forEach((hole) => {
            for (let i = 0, n = polygons.length, polygon; i < n; ++i) {
                if (ringContains((polygon = polygons[i])[0], hole[0]) !== -1) {
                    polygon.push(hole);
                    return;
                }
            }
        });

        return { type: "MultiPolygon", value, coordinates: polygons };
    }

    /** 主函数：按阈值列表生成全部轮廓 */
    const generator = ((values: ArrayLike<number>): ContourMultiPolygon[] => {
        const thresholdInput = typeof threshold === "function" ? threshold(values) : threshold;
        let tz: number[];
        if (!Array.isArray(thresholdInput)) {
            // 数字 = 期望分箱数 → 换算成均匀阈值
            const e = extentValues(values, finite as unknown as (v: number) => number);
            tz = ticks(...niceRange(e[0], e[1], thresholdInput as number), thresholdInput as number);
            while (tz[tz.length - 1] >= e[1]) tz.pop();
            while (tz[1] < e[0]) tz.shift();
        } else {
            tz = thresholdInput.slice().sort(ascending);
        }
        return tz.map((value) => contourAt(values, value));
    }) as ContourGenerator;

    generator.contour = contourAt;

    // 下面三个方法都照 d3 原版的"无参=读取、有参=设置并返回自身"约定
    generator.size = function (next?: [number, number]): [number, number] | ContourGenerator {
        if (next === undefined) return [dx, dy];
        const nextDx = Math.floor(next[0]);
        const nextDy = Math.floor(next[1]);
        if (!(nextDx >= 0 && nextDy >= 0)) throw new Error("invalid size");
        dx = nextDx;
        dy = nextDy;
        return generator;
    } as ContourGenerator["size"];

    generator.thresholds = function (next?: ContourThresholdInput): ContourThresholdInput | ContourGenerator {
        if (next === undefined) return threshold as ContourThresholdInput;
        threshold = Array.isArray(next) ? (constant(next.slice()) as unknown as ContourThresholdInput) : next;
        return generator;
    } as ContourGenerator["thresholds"];

    generator.smooth = function (next?: boolean): boolean | ContourGenerator {
        if (next === undefined) return smoothEnabled;
        smoothEnabled = Boolean(next);
        return generator;
    } as ContourGenerator["smooth"];

    return generator;
}

// noop 保留：与 d3 原版一致（smooth=false 时 d3 内部会赋 noop，本文件用 smoothEnabled 布尔代替，
// 这里显式声明一下，避免 lint 报未使用）
void noop;
