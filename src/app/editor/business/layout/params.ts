/**
 * 排版运行层 · 参数构造与校验（**纯函数，可被脚本断言**）
 *
 * 职责边界（单一 owner）：
 *   · 把「卡片参数 + 派生的零件组」翻译成后端能吃的请求体
 *   · 拦掉后端会报错的输入（A1-A10），错误文案给中文
 *   · 产出两个指纹（参数/零件），供"结果是否失效"判断
 *   · 产出 `ridByIndex`（入参下标 ↔ 行身份），供结果反查（后端返回的是下标）
 *
 * 不做什么：不发请求（client.ts）、不存状态（runner.ts）、不画（LayoutStage.tsx）
 */
import type { BusinessLayoutParams, BusinessLayoutContainer } from "../types";
import type { LayoutGroup } from "../flow/queries";
import { normalizePolygonToOrigin } from "./virtualStrip";
import type { NestingPartInput, NestingRequest, NestingRotations } from "./types";

/* ══════════════ 旋转档 → 后端规则（照 sparrowNativeService.js:325-334 的形状）══════════════ */

/**
 * `free`/`quarter`/`half`/`none` → `{kind:'continuous'}` 或 `{kind:'discrete', degrees}`
 * 后端 `resolveOrientation` 只认这两种形状。
 */
export function rotationsOf(kind: BusinessLayoutParams["rotations"]): NestingRotations {
    switch (kind) {
        case "free":
            return { kind: "continuous" };
        case "quarter":
            return { kind: "discrete", degrees: [0, 90, 180, 270] };
        case "half":
            return { kind: "discrete", degrees: [0, 180] };
        case "none":
        default:
            return { kind: "discrete", degrees: [0] };
    }
}

/**
 * 容器形态 → 后端 `mode`。
 *
 * ⚠ 硬约束（nestingStreamController.js:59-60）：
 *   `useNestfab = engine==='nestfab' && body.mode==='sheets'`
 *   不传 'sheets' 时 NestFab 会**静默回退** sparrow，用户只会看到结果变差而不知道为什么。
 *   所以 nestfab + strip 在这里直接拒绝，不静默降级。
 */
export function modeOf(kind: BusinessLayoutParams["containerKind"]): "sheets" | "strip" {
    return kind === "strip" ? "strip" : "sheets";
}

/* ══════════════ 稳定 hash（不引依赖，纯函数）══════════════ */

/** FNV-1a 32 位，输出 8 位十六进制 —— 只用于"变了没有"的比较，不做安全用途 */
export function hash32(text: string): string {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i += 1) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, "0");
}

/* ══════════════ 指纹 ══════════════ */

/** 参数指纹：参与求解的字段（不含"看的角度"这类非数据项）*/
export function paramsHashOf(
    params: BusinessLayoutParams,
    mode: "sheets" | "strip",
    containerCount: number,
): string {
    return hash32(
        [
            params.engine,
            mode,
            params.binWidth,
            params.binLength,
            params.spacing,
            params.margin,
            params.rotations,
            params.timeLimitSec,
            params.sets,
            containerCount,
        ].join("|"),
    );
}

/** 零件指纹：rid + 几何身份 + 件数（顺序无关，排序后算）*/
export function partsHashOf(group: LayoutGroup | null): string {
    if (!group) return hash32("");
    const rows = group.parts
        .map((p) => `${p.rid}:${p.pieceKey ?? ""}:${p.qty}`)
        .slice()
        .sort();
    return hash32(rows.join("|"));
}

/* ══════════════ 构造请求 ══════════════ */

export type BuildNestingInput = {
    params: BusinessLayoutParams;
    /** 待排的这一组（一次只排一组，用户口径）*/
    group: LayoutGroup | null;
    /** 不规则容器（containerKind==='outline' 时才用）*/
    containers?: BusinessLayoutContainer[];
};

export type BuildNestingResult =
    | {
          ok: true;
          request: NestingRequest;
          /** 入参下标 → rid（后端结果里是下标，靠它反查身份）*/
          ridByIndex: string[];
          paramsHash: string;
          partsHash: string;
      }
    | { ok: false; error: string };

/** 生产套数上限（源项目口径：总副本数不超过 500）*/
const MAX_COPIES = 500;
/** 备板数上限（后端 sparrowNativeService.js:633 硬截断 500）*/
const MAX_SHEET_STOCK = 500;

/**
 * 把 UI 参数 + 零件组 翻译成后端请求体，顺手做全部前置校验。
 *
 * 校验依据（后端会 throw 的原文）：
 *   A1/A2 sparrowNativeService.js:373 `binWidth - 2*edge > 0` 否则「板边距过大…已无可用区域」
 *   A3    :371 `板材尺寸无效（宽与长都要大于 0）`
 *   A5    :437 `sparrow 未产出任何可行解`（零件比板大时必然触发）
 *   A6    :397 `没有可排样的零件（轮廓点不足或面积为 0）`
 *   A9    :633 `Math.min(500, requestedStock)`
 */
export function buildNestingRequest(input: BuildNestingInput): BuildNestingResult {
    const { params, group, containers } = input;

    /* ── A6：要有可排的零件 ── */
    if (!group || group.parts.length === 0) {
        return { ok: false, error: "这组还没有零件：先连核对表（数据）与 DXF/轮廓（几何）" };
    }
    if (group.missingGeo >= group.parts.length) {
        return { ok: false, error: "全部零件都缺几何：把 DXF 或轮廓连进来" };
    }

    /* ── 只保留有几何的零件（缺几何的排不了）── */
    const usable = group.parts.filter((p) => p.points && p.points.length >= 3);
    if (usable.length === 0) {
        return { ok: false, error: "没有可用轮廓：零件点不足 3 个，检查 DXF/轮廓是否解析成功" };
    }

    /*
     * ══════════ 容器决定模式（照 solver.worker.ts:363-364 原文）══════════
     * 源项目原文：「★ 有皮张轮廓时**强制走固定板材引擎**（皮张轮廓本来就不是条带）」
     *   `const useContainer = CONTAINER_POLYS.length > 0;`
     *   `const isSheets = NESTING_MODE === 'sheets' || useContainer;`
     *
     * 为什么必须"容器存在"就生效、而不是只看下拉：源项目 bridge.ts:106-111 记过这个坑 ——
     *   「轮廓只进了画面状态，没进配置 ⇒ 后端按矩形排，而画布上画着皮张轮廓
     *     —— 现象就是**零件不聚在容器里、飘在画布中**」
     * 我方必须让「画布画轮廓」与「后端用轮廓」由**同一个判据**决定，否则就是这个现象。
     */
    const hasContainers = (containers?.length ?? 0) > 0;
    const wantOutline = params.containerKind === "outline";
    const isOutline = wantOutline || hasContainers;
    const mode: "sheets" | "strip" = isOutline ? "sheets" : modeOf(params.containerKind);
    const outlineCount = isOutline ? (containers?.length ?? 0) : 0;
    const isSheets = mode === "sheets";

    /**
     * 板尺寸规则（照 solver.worker.ts:365-370 + 后端容器口径）：
     *   binWidth  = 材料宽度（= 一张板沿 y 的高）
     *   binLength = 板材模式 → 用户填的"长"（= 板沿 x 的宽）
     *               条带模式 → **等于 binWidth**（条带没有"板长"概念，原版拿材料宽度占位）
     *   板材模式若 binWidth > binLength 就**交换**（长边放 x 轴，否则板会变成竖条）
     *
     * ⚠ 不规则容器模式：**尺寸一律以容器外接框为准**，忽略用户填的板宽板长 ——
     *   后端 sparrowNativeService.js:568-575 原文：
     *     「有轮廓时尺寸一律以「轮廓外接框」为准（忽略传入的 binWidth/binLength）：
     *       口径唯一，避免"形状用多边形、打分却用另一套尺寸"的错配」
     *     `binLength = max(各容器 w)`、`binWidth = max(各容器 h)`
     *   前端必须同口径，否则画布按 2440×1220 画框、零件却在轮廓坐标里 → 整个画布错位。
     *   多张容器取**最大值**（与后端 :573-574 完全一致，用于画布与打分）。
     */
    let binW: number;
    let binL: number;
    if (isOutline) {
        const boxes = (containers ?? []).map((c) => boundsOf(c.points));
        binL = Math.max(1, ...boxes.map((b) => b.w));
        binW = Math.max(1, ...boxes.map((b) => b.h));
    } else {
        binW = Math.max(1, params.binWidth);
        binL = isSheets ? Math.max(1, params.binLength) : binW;
        if (isSheets && binW > binL) {
            const t = binW;
            binW = binL;
            binL = t;
        }
    }

    /* ── 引擎与容器形态的兼容性（不静默降级）── */
    if (params.engine === "nestfab" && mode === "strip") {
        return {
            ok: false,
            error: "NestFab 不支持连续卷材：请把容器改成「板材」，或把引擎切回 sparrow",
        };
    }
    if (isOutline && outlineCount === 0) {
        return { ok: false, error: "选了「不规则容器」但还没导入容器轮廓" };
    }
    if (isOutline && params.engine === "sparrow") {
        /* sparrow 能排，但**不吃边距**（后端不内缩多边形）。这里不拦，只由 UI 提示。*/
    }

    /* ── A3：板材尺寸（不规则容器模式由轮廓决定，跳过）── */
    if (!isOutline) {
        if (!(binW > 0) || !(binL > 0)) {
            return { ok: false, error: "板材尺寸无效：宽和长都要大于 0" };
        }
    }

    /* ── A1/A2：边距 + 间距 不能把可用区吃光 ── */
    if (!isOutline) {
        const edge = Math.max(0, params.margin);
        if (!(binW - 2 * edge > 0)) {
            return {
                ok: false,
                error: `边距过大（${edge}mm）：材料宽 ${binW}mm 减去两侧边距后已无可用区域`,
            };
        }
        if (!(binW - 2 * params.spacing > 0)) {
            return {
                ok: false,
                error: `间隙过大（${params.spacing}mm）：材料宽 ${binW}mm 减去两侧间隙后已无可用区域`,
            };
        }
    }

    /* ── A10：总副本数上限（超过 500 后端会很难受，且源项目 UI 也是这个上限）── */
    const sets = Math.max(1, Math.round(params.sets || 1));
    const totalCopies = usable.reduce((n, p) => n + Math.max(1, Math.round(p.qty)) * sets, 0);
    if (totalCopies > MAX_COPIES) {
        return {
            ok: false,
            error: `总件数 ${totalCopies} 超过上限 ${MAX_COPIES}：请减少生产套数（当前 ${sets} 套）`,
        };
    }

    /* ── A9：备板数上限 ── */
    const sheetStock = params.engine === "nestfab" ? Math.min(MAX_SHEET_STOCK, Math.max(1, totalCopies)) : undefined;

    /* ── A5：零件比容器还大（必然排不进，提前拦住省一次 30 秒求解）── */
    if (!isOutline) {
        const limitW = params.binWidth - 2 * Math.max(0, params.margin);
        const limitL = params.binLength - 2 * Math.max(0, params.margin);
        for (const part of usable) {
            const box = boundsOf(part.points!);
            const fits =
                (box.w <= limitW + 1e-6 && box.h <= limitL + 1e-6) ||
                (params.rotations !== "none" && box.h <= limitW + 1e-6 && box.w <= limitL + 1e-6);
            if (!fits) {
                return {
                    ok: false,
                    error: `零件「${part.name || part.rid}」尺寸 ${box.w.toFixed(1)}×${box.h.toFixed(1)}mm 超出可用板材 ${limitW.toFixed(0)}×${limitL.toFixed(0)}mm`,
                };
            }
        }
    }

    /* ── 拼 parts（**按 rid 稳定排序**：后端返回的是入参下标，顺序必须可复现）── */
    const ordered = usable.slice().sort((a, b) => (a.rid < b.rid ? -1 : a.rid > b.rid ? 1 : 0));
    const ridByIndex = ordered.map((p) => p.rid);
    /*
     * ⚠ 零件点必须**归零到 (0,0)**，与容器同一坐标框。
     * 依据 nestfabNfbService.js:51-54 原文：
     *   「几何**保留原始坐标**（与模板一致：零件在皮张坐标系内有真实位置，
     *     早期版本归一化到原点导致零件跑出皮张范围，CLI 加载后卡死无输出）」
     * 含义：NFB 里零件与皮**必须落在同一坐标框**。
     *   容器已被归零到 (0,0)（App.tsx:135 同口径），零件若保持 DXF 绝对坐标，
     *   两者就错开一个偏移 → NestFab 认为零件在皮外 → 返回 ±几千的垃圾坐标。
     *   sparrow 不受影响（后端 sparrowNativeService.js:384 自己会 normalizeToOrigin），
     *   所以这条只在 NestFab 上表现为「画布全乱」。
     */
    const parts: NestingPartInput[] = ordered.map((p) => ({
        name: p.rid, /* nestfab 会生成 `${rid}#${copyIndex}`，回来能 split('#') 反查 */
        points: normalizePolygonToOrigin(p.points ?? []),
        qty: Math.max(1, Math.round(p.qty)) * sets,
    }));

    const request: NestingRequest = {
        parts,
        binWidth: binW,
        binLength: binL,
        /** 用户填的"长"（材料长度）。条带模式画绿框用它（Workspace.tsx:396-399），
         *  但传给后端的 binLength 是 binWidth（solver.worker.ts:366）—— 两者必须分开存。 */
        materialLengthMm: Math.max(1, params.binLength),
        spacing: Math.max(0, params.spacing),
        /* ★ 边距字段名是 edgeSpacingMm（不是 margin）—— nestfabStreamService.js:87 / sparrowNativeService.js:372
           ★ 用户拍板（2026-11-09 选 A「跟源项目等价」）：
             源项目容器模式**照传用户边距**（solver.worker.ts:626 `edgeSpacingMm: EDGE_SPACING_MM`），
             后端 sparrowNativeService.js:589-592 会把它按 0 处理并在 buildVirtualStrip 里加回去。
             所以这里也照传原值 —— 与源项目行为逐位一致（含那个 edge 偏移）。 */
        edgeSpacingMm: Math.max(0, params.margin),
        rotations: rotationsOf(params.rotations),
        timeLimitSec: params.timeLimitSec,
        mode,
        engine: params.engine,
        ...(sheetStock !== undefined ? { sheetStock } : {}),
        ...(hasContainers
            ? {
                  /* ⚠ 发请求前**必须归零**（幂等）：后端 sparrowNativeService.js:238-242 会
                     把容器平移到左下角 (0,0) 再排；前端若发未归零的旧数据（中心坐标 -906..905），
                     零件的坐标系与画布画的轮廓就会整体错开一个偏移量。 */
                  containers: containers!.map((c) => normalizePolygonToOrigin(c.points)),
              }
            : {}),
    };

    return {
        ok: true,
        request,
        ridByIndex,
        paramsHash: paramsHashOf(params, mode, outlineCount),
        partsHash: partsHashOf(group),
    };
}

/* ══════════════ 小工具 ══════════════ */

/** 轮廓包围盒（纯显示/校验用，不改数据）*/
export function boundsOf(points: ReadonlyArray<readonly [number, number]>): { w: number; h: number } {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of points) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
    }
    if (!Number.isFinite(minX)) return { w: 0, h: 0 };
    return { w: maxX - minX, h: maxY - minY };
}

/* ══════════════ 默认值与选项（原本定义在卡片组件里，下沉到此以满足单向依赖）══════════════ */

/**
 * 排版默认参数。
 * 字段口径来自源项目 `studio/src/model.ts` 的 Settings：
 *   materialWidthMm → binWidth · clearanceMm → spacing · timeLimitSeconds → timeLimitSec
 */
export const DEFAULT_LAYOUT_PARAMS: BusinessLayoutParams = {
    engine: "sparrow",
    containerKind: "sheet",
    binWidth: 1000,
    binLength: 2000,
    rotations: "free",
    spacing: 0,
    margin: 10,
    timeLimitSec: 30,
    sets: 1,
};

/** 常用板材规格（下拉；value 用于回显匹配） */
export const BOARD_PRESETS: ReadonlyArray<readonly [string, string]> = [
    ["1220x2440", "1220 × 2440"],
    ["2440x1220", "2440 × 1220"],
    ["1000x2000", "1000 × 2000"],
    ["1500x3000", "1500 × 3000"],
    ["custom", "自定义"],
];

/** 时间档 → 秒（照源项目 solverPreset 的三档语义） */
export const TIME_PRESETS: ReadonlyArray<readonly [string, string, number]> = [
    ["fast", "快速", 10],
    ["standard", "标准", 30],
    ["deep", "深度", 60],
];
