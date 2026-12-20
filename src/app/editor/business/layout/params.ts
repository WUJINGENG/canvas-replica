/**
 * 排版运行层 · 参数构造与校验（**纯函数，可被脚本断言**）
 *
 * 职责边界（单一 owner）：
 *   · 把「卡片参数 + 派生的零件组」翻译成后端能吃的请求体
 *   · 拦掉后端会报错的输入（A1-A10），错误文案给中文
 *   · 结果是否过期不在这里判：输入指纹与判定见 layout/freshness.ts（GB-16 P4）
 *     ★ 2026-11-27 但**每个零件进签名的样子**在这里（partSignatureOf）：送排与签名取同一份几何、同一个函数
 *   · 产出 `ridByIndex`（入参下标 ↔ 行身份），供结果反查（后端返回的是下标）
 *
 * 不做什么：不发请求（client.ts）、不存状态（service.ts）、不画（LayoutStage.tsx）
 */
import type { BusinessLayout, BusinessLayoutParams, BusinessLayoutContainer } from "../types";
import type { LayoutGroup, LayoutPart } from "./model";
import { normalizePolygonToOrigin } from "./virtualStrip";
import { isCurrentDigest, prepareEngineRing, shapeDigestOf } from "./engineGeometry";
import { defaultRotationOf, type BucketSpec } from "./materialRules";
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

/* ══════════════ 构造请求 ══════════════ */

export type BuildNestingInput = {
    params: BusinessLayoutParams;
    /** 待排的这一组（一次只排一组，用户口径）*/
    group: LayoutGroup | null;
    /** 不规则容器（containerKind==='outline' 时才用）*/
    containers?: BusinessLayoutContainer[];
};

/** 轮廓引擎收不了、自动修复也修不了 → 这次没送排的零件（engineGeometry.prepareEngineRing 给原因）*/
export type SkippedPart = { rid: string; name: string; reason: string };

/* ══════════════ 零件签名（★ 2026-11-27：排版结果新不新鲜只比它）══════════════ */

/**
 * 一个零件在排版签名里的样子（随结果落库、刷新后重算比对）。
 *   g 形状指纹（engineGeometry.shapeDigestOf：引擎实际收到的几何、规范化；跳过件带跳过前缀）
 *   q 件数（行「数量」）  s 行「尺寸」原样（去首尾空白）  o 单件朝向（跟卡片走 = 不写）
 * 不进签名：显示名 / 卡标题 / 行顺序 / 时间戳 / 来源 id / 冲突选项 id（只看选中那份的形状）。
 */
export type PartSignature = { g: string; q: number; s: string; o?: string };

/** 单件朝向（跟卡片走 = 空串）*/
export function orientOf(part: Pick<LayoutPart, "orientation">): string {
    const o = part.orientation;
    return o && (o.rotations || o.mirror) ? `${o.rotations ?? ""}|${o.mirror ? "mirror" : ""}` : "";
}

/**
 * ★ 2026-12-19 孔按外轮廓自己的 min 平移（与 normalizePolygonToOrigin 对 outer 用的是同一个偏移量）。
 *   outer 用来算偏移，不对孔自己另求 min——否则孔相对外轮廓的位置会错。
 */
function holesShiftedLike(outer: ReadonlyArray<readonly [number, number]>, holes: ReadonlyArray<ReadonlyArray<readonly [number, number]>>): Array<Array<[number, number]>> {
    let minX = Infinity;
    let minY = Infinity;
    for (const [x, y] of outer) {
        if (Number.isFinite(x) && x < minX) minX = x;
        if (Number.isFinite(y) && y < minY) minY = y;
    }
    if (!Number.isFinite(minX) || !Number.isFinite(minY)) return [];
    return holes.map((h) => h.map(([x, y]) => [x - minX, y - minY] as [number, number]));
}

/** 镜像件的 points 是 model 层翻过的 → 翻回原形取形状指纹（镜像只记在 o）。按点串身份缓存，翻一次 */
const unmirroredCache = new WeakMap<ReadonlyArray<readonly [number, number]>, Array<[number, number]>>();
function shapePointsOf(part: Pick<LayoutPart, "points" | "orientation">): ReadonlyArray<readonly [number, number]> {
    const pts = part.points!;
    if (!part.orientation?.mirror) return pts;
    let back = unmirroredCache.get(pts);
    if (!back) {
        back = pts.map(([x, y]) => [-x, y] as [number, number]);
        unmirroredCache.set(pts, back);
    }
    return back;
}

/**
 * 零件签名（唯一实现；buildNestingRequest 与 freshness 都调它）。
 *   有几何 → 现算形状指纹；几何还在加载 → 用存档里的几何指纹（DXF 解析时存的，同一个 shapeDigestOf）；
 *   都没有 → null（缺几何，或加载中且老存档没有指纹 → 由调用方判「核对中」）。
 */
export function partSignatureOf(part: LayoutPart): PartSignature | null {
    let g: string | undefined;
    if (part.points && part.points.length >= 3) g = shapeDigestOf(shapePointsOf(part));
    else if (part.geoLoading && isCurrentDigest(part.geoDigest)) g = part.geoDigest;
    if (!g) return null;
    /*
     * ★ 2026-12-19 孔变了也要让签名跟着变——否则只改孔、外轮廓不动时，旧结果会被误判仍然新鲜。
     *   持持编码成 g 本身的后缀（不改 PartSignature 的字段形状，老数据/无孔零件的签名逻辑一字不动）。
     */
    if (part.holes?.length) g += `|h:${part.holes.map((h) => shapeDigestOf(h)).join(",")}`;
    const o = orientOf(part);
    return { g, q: Math.max(1, Math.round(Number(part.qty) || 1)), s: String(part.size ?? "").trim(), ...(o ? { o } : {}) };
}

/** 一组零件的签名（rid → 签名；没签名的不收）。按 rid 存，与数组顺序无关 */
export function partsSignatureOf(parts: readonly LayoutPart[]): Record<string, PartSignature> {
    const out: Record<string, PartSignature> = {};
    for (const p of parts) {
        const sig = partSignatureOf(p);
        if (sig && !(p.rid in out)) out[p.rid] = sig;
    }
    return out;
}

export type BuildNestingResult =
    | {
          ok: true;
          request: NestingRequest;
          /** 入参下标 → rid（后端结果里是下标，靠它反查身份）*/
          ridByIndex: string[];
          /** 没送排的零件（空 = 全送了）；其余零件照排，不整单失败 */
          skipped: SkippedPart[];
          /** ★ 2026-11-27 本次排版的零件签名（含跳过件）—— 与送出的几何同一个函数取（partSignatureOf）*/
          signature: Record<string, PartSignature>;
      }
    | { ok: false; error: string };

/** 「零件名」（原因）；「零件名」（原因）—— 卡片提示 / 报错共用一种写法 */
export function skippedPartsText(skipped: readonly SkippedPart[]): string {
    return skipped.map((s) => `「${s.name}」（${s.reason}）`).join("；");
}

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
    /* ★ 2026-11-27 几何还在加载（刷新后 DXF 重新解析中）：不能拿半份零件去排 */
    const loading = group.parts.filter((p) => p.geoLoading).length;
    if (loading) return { ok: false, error: `还有 ${loading} 个零件的几何在加载（DXF 解析中），稍等几秒再排` };
    if (group.missingGeo >= group.parts.length) {
        return { ok: false, error: "全部零件都缺几何：把 DXF 或轮廓连进来" };
    }

    /* ── 只保留有几何的零件（缺几何的排不了）── */
    const withGeo = group.parts.filter((p) => p.points && p.points.length >= 3);
    if (withGeo.length === 0) {
        return { ok: false, error: "没有可用轮廓：零件点不足 3 个，检查 DXF/轮廓是否解析成功" };
    }

    /*
     * ── 送引擎前的几何关口（唯一一处，见 engineGeometry.ts）──
     *   引擎收的原样放行；不收的（如 DXF 同一条轮廓描两遍 → 点串绕两圈）合并成外圈再送，面积 / 外框不变；
     *   修不了的单独跳过、写明零件和原因，其余照排 —— 不能让一个坏零件拖垮整单。
     */
    const skipped: SkippedPart[] = [];
    const usable = withGeo.flatMap((p) => {
        const ring = prepareEngineRing(p.points!);
        if (ring.ok) return [{ ...p, points: ring.points }];
        skipped.push({ rid: p.rid, name: p.name || p.rid, reason: ring.reason });
        return [];
    });
    if (usable.length === 0) {
        return { ok: false, error: `${skipped.length} 个零件的轮廓都无法送排：${skippedPartsText(skipped)}` };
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
     *
     * ★ GB-16 P3：containers 只会是**皮料桶**的皮张（调用方一律从 bucketParamsOf 取，
     *   其余桶恒为空）—— 所以这里的"有容器即不规则"不会再把板材/海绵桶误排进皮张里。
     */
    const hasContainers = (containers?.length ?? 0) > 0;
    const wantOutline = params.containerKind === "outline";
    const isOutline = wantOutline || hasContainers;
    const mode: "sheets" | "strip" = isOutline ? "sheets" : modeOf(params.containerKind);
    const outlineCount = isOutline ? (containers?.length ?? 0) : 0;
    const isSheets = mode === "sheets";

    /**
     * 板尺寸规则（2026-11-14 语义掰正，对齐官方 GUI/CLI）。
     *
     * 【轴序 = 唯一真相，两引擎一致，不再交换】
     *   binLength = **X 方向（横向）** = 官方 CLI `-s` 第一格 = 官方 `width`
     *   binWidth  = **Y 方向（纵向）** = 官方 CLI `-s` 第二格 = 官方 `length`
     *
     * 证据链：
     *   · 官方 CLI 解析：`array[0] → XDim`（-.cs:1134-1140）、`array[1] → YDim`（-.cs:1111-1119）
     *   · 官方建板矩形：`ManagedRectangle(XDim, YDim)`（RibbonNestControl.cs:1664）
     *   · sparrow 板矩形：`width: binLength, height: binWidth`（sparrowNativeService.js:733-734/911-912）
     *   · nestfab 服务：`-s ${binLength}:${binWidth}`（nestfabStreamService.js:173）
     *   → 两个引擎都已经是「binLength=X、binWidth=Y」，彼此一致。
     *
     * 【用户界面对应（layoutNode.tsx）】
     *   「宽（mm）」→ binLength（X）
     *   「长（mm）」→ binWidth（Y）
     *   与官方 GUI 一致（用户手工实测：官方填宽1220/长2440 → 得到 X=1220 的板）。
     *
     * 【删掉的补丁：原来这里"若 binW > binL 就交换"】
     *   那是"用长短猜方向"的补丁：它只改 request、不改节点里存的 params，
     *   于是同一份数据出现两套值（materialLengthMm 取未交换原值、画板读原始 params），
     *   画布与引擎各说一套 —— 这就是"规格不起作用 / 长度差 10 公分 / 左上角对不上"的总根源。
     *   语义掰正后，这个补丁没有存在理由。
     *
     * ⚠ 条带模式（strip）例外：它没有"板长"概念，binLength 用 binWidth 占位
     *   （sparrow 的 strip_height = binWidth − 2*edge，幅宽在 Y 方向）。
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
                ((part.orientation?.rotations ?? params.rotations) !== "none" && box.h <= limitW + 1e-6 && box.w <= limitL + 1e-6);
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
        /**
         * ★ 2026-12-19 孔跟着外轮廓用**同一个**平移量归零（holesShiftedLike 取外轮廓自己的 min 并应用到每个孔上），
         *   不能各自调 normalizePolygonToOrigin—— 那样每个孔会被按自己的 min 归零，跟外轮廓的相对位置就错了。
         *   只对 NestFab 有意义（sparrow 协议没有孔的位置，不带）。
         */
        ...(p.holes?.length ? { holes: holesShiftedLike(p.points ?? [], p.holes) } : {}),
        qty: Math.max(1, Math.round(p.qty)) * sets,
        /* ★ GB-16 P6 D6 单件旋转覆盖（跟卡片走就不带，请求与以前逐字节相同）*/
        ...(p.orientation?.rotations ? { rotations: rotationsOf(p.orientation.rotations) } : {}),
    }));

    const request: NestingRequest = {
        parts,
        binWidth: binW,
        binLength: binL,
        /** 用户填的"长"（材料长度）。条带模式画绿框用它（Workspace.tsx:396-399），
         *  但传给后端的 binLength 是 binWidth（solver.worker.ts:366）—— 两者必须分开存。 */
        materialLengthMm: Math.max(1, params.binLength),
        spacing: Math.max(0, params.spacing),
        /* ★ 套数显式发给后端（件数已乘过它，后端无法反推），并要求结果回显 ——
           producer 算反写要用它把"排版用量(N套)"换算到与净用量(单套)同单位。 */
        sets: Math.max(1, Math.round(params.sets) || 1),
        /* ★ 边距字段名是 edgeSpacingMm（不是 margin）—— nestfabStreamService.js:87 / sparrowNativeService.js:372
           ★ 用户拍板（2026-11-09 选 A「跟源项目等价」）：
             源项目容器模式**照传用户边距**（solver.worker.ts:626 `edgeSpacingMm: EDGE_SPACING_MM`），
             后端 sparrowNativeService.js:589-592 会把它按 0 处理并在 buildVirtualStrip 里加回去。
             所以这里也照传原值 —— 与源项目行为逐位一致（含那个 edge 偏移）。 */
        edgeSpacingMm: Math.max(0, params.margin),
        rotations: rotationsOf(params.rotations),
        /* ★ 时限唯一出口：按当前引擎取它自己那份挡位（老数据带错值也在这里被纠正）*/
        timeLimitSec: layoutTimeLimitSec(params),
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
        skipped,
        signature: partsSignatureOf(withGeo),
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
    /**
     * 板尺寸默认值（2026-11-14 语义掰正后）：
     *   binLength = X（界面「长」）→ 2440
     *   binWidth  = Y（界面「宽」）→ 1220
     *   → 界面默认显示「宽 1220 / 长 2440」，与用户惯用板型、以及他在官方 GUI 里
     *     手工新建板材容器时填的（宽 1220、长 2440）完全一致。
     * ⚠ 这不是"官方默认值"（官方默认板规格未确认，反编译里由工程文件带），
     *   是用户惯用值 —— 已按用户 2026-11-14 明确更正。
     */
    binWidth: 1220,
    binLength: 2440,
    rotations: "free",
    /**
     * 间隙默认 **10** —— 官方 GUI 实测默认值（用户截图：Part Spacing 10.000）。
     * 按用户要求：默认值必须**显示在控件里**（初始输入），不是藏在代码里当隐含默认。
     */
    spacing: 10,
    margin: 10,
    /*
     * ★ 2026-11-15 定稿：**两个引擎各自一份时档**，互不换算、可分别设置。
     *   默认都是"标准"，但含义不同：sparrow 标准 = 300 秒，NestFab 标准 = 60 秒。
     *   timeLimitSec 只是兼容字段/诊断显示，发请求不读它（读 layoutTimeLimitSec）。
     */
    timePresetByEngine: { sparrow: "standard", nestfab: "standard" },
    timeLimitSec: 300,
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
/**
 * ★ 2026-11-15：**每个引擎一套时档表**（用户口径："不同模式所用时间不一样，调 CLI 就用之前标准"）。
 *
 * 为什么必须分开：两个引擎的速度差一个数量级
 *   · NestFab（调 CLI）= **一次性求解**，跑完才写 CSV → 快，30 秒就出好结果
 *   · sparrow = **多轮越算越好**，实测要几百秒才收敛 → 慢，需要 150/300/600
 * 同一个挡位名（标准）在两边对应不同秒数；用户选的是"愿意花多少代价"这个**意图**，
 * 不是某个裸秒数 —— 所以档位存 `timePreset`，秒数由引擎查表派生。
 *
 * ⚠ 后端白名单必须收得下这些值（sparrowNativeService.js:369/581 的
 *   [10,30,60,120,150,300,600]）；漏一个会被打成默认值（150 就曾被静默降级成 30）。
 */
/** 时档挡位（用户意图）。秒数是它在各引擎表里的派生值。*/
export type TimePresetKey = "fast" | "standard" | "deep";

export const TIME_PRESETS_BY_ENGINE: Record<
    "sparrow" | "nestfab",
    ReadonlyArray<readonly [key: TimePresetKey, label: string, sec: number]>
> = {
    sparrow: [
        ["fast", "快速", 150],
        ["standard", "标准", 300],
        ["deep", "深度", 600],
    ],
    nestfab: [
        ["fast", "快速", 30],
        ["standard", "标准", 60],
        ["deep", "深度", 90],
    ],
};

/** 兼容旧引用：默认表 = sparrow（新代码请走 TIME_PRESETS_BY_ENGINE）*/
export const TIME_PRESETS: ReadonlyArray<readonly [TimePresetKey, string, number]> = TIME_PRESETS_BY_ENGINE.sparrow;

/** 当前引擎的时档表 */
export function timePresetsOf(engine: "sparrow" | "nestfab"): ReadonlyArray<readonly [TimePresetKey, string, number]> {
    return TIME_PRESETS_BY_ENGINE[engine] ?? TIME_PRESETS_BY_ENGINE.sparrow;
}

/** 档位 → 该引擎的秒数（唯一换算出口）*/
export function timeLimitSecOf(engine: "sparrow" | "nestfab", preset: TimePresetKey): number {
    const table = timePresetsOf(engine);
    return table.find(([k]) => k === preset)?.[2] ?? table[1][2];
}

/**
 * 裸秒数 → 该引擎最近的档位。
 * 用处：老数据只存了 timeLimitSec、没有 timePreset，切引擎时要先归位成档位，
 *       否则会带着另一套引擎的秒数跑（300 秒进 CLI = 白等 5 分钟）。
 */
export function timePresetOf(engine: "sparrow" | "nestfab", sec: number): TimePresetKey {
    const table = timePresetsOf(engine);
    const target = Math.max(1, Number(sec) || 0);
    let key: TimePresetKey = table[1][0];
    let best = Infinity;
    for (const [k, , v] of table) {
        /* 用比例差而不是绝对差：10/30/60 与 150/300/600 量级不同，绝对差会偏向大挡 */
        const d = Math.abs(Math.log(target / v));
        if (d < best) {
            best = d;
            key = k;
        }
    }
    return key;
}

/**
 * ★★ 2026-11-15 定稿：**排版时限的唯一出口**。
 *
 * 发请求、UI 显示、结果输入指纹（layout/freshness）三处**都必须走这里**，不许各自读 params.timeLimitSec ——
 * 否则就是"同一件事三处判"，迟早漂移（实测已经漂过一次：画布 KS1075 存着
 * `engine=nestfab + timeLimitSec=150`，150 是 sparrow 的挡位值，CLI 被喂 150 秒
 * 后一直排不退出、不写 result.csv，前端永远等不到结果）。
 *
 * 规则：
 *   · 每个引擎有自己那份挡位（timePresetByEngine[engine]），**互不换算、可分别设置**
 *   · 老数据没有该字段 → 用 timePresetOf(engine, timeLimitSec) 归位一次
 *   · 秒数由引擎查表得出（sparrow 150/300/600，NestFab 30/60/90）
 */
export function timePresetForKey(params: BusinessLayoutParams): TimePresetKey {
    const engine = params.engine === "nestfab" ? "nestfab" : "sparrow";
    return params.timePresetByEngine?.[engine] ?? timePresetOf(engine, params.timeLimitSec);
}

/** 当前引擎实际要发给后端的时限（秒）*/
export function layoutTimeLimitSec(params: BusinessLayoutParams): number {
    const engine = params.engine === "nestfab" ? "nestfab" : "sparrow";
    return timeLimitSecOf(engine, timePresetForKey(params));
}

/* ══════════════ ★ GB-16 P3 按桶参数（唯一读口）══════════════ */

/** 参数每一项的来源（参数区标注用）*/
export type ParamSource = "default" | "card" | "remark" | "manual";

/**
 * 规格类字段：按料种 / 备注给默认，卡片级老参数**不**参与（它曾经一套管全部桶，板规格对皮料、卷材都是错的）。
 * 旋转不算规格：老卡上存的旋转是用户的选择（如 KS1271 的「固定」），照旧作为全卡的底；
 *   没存过的（P3 之后新建的卡）才用料种默认（板/海绵 90°、革布 半圈、牛皮 自由）。
 */
const SPEC_FIELDS = ["containerKind", "binWidth", "binLength"] as const;

export type BucketParams = {
    params: BusinessLayoutParams;
    sources: Record<keyof BusinessLayoutParams, ParamSource>;
    /** 这个桶能用的容器轮廓：**只有皮张桶**（method = hide）用卡上导入的皮张，其余桶一律空 */
    containers: BusinessLayoutContainer[];
    /** 手改的门幅 / 板规格与备注不一致（BOM 按备注算，会偏 bomRatio 倍；只提示，不改数）*/
    specMismatch?: { remark: string; now: string; bomRatio: number };
};

/**
 * 一个桶的有效参数：默认 → 卡片级老参数（通用字段 + 旋转）→ 料种 / 备注默认（规格字段；旋转仅卡上没存时）→ 用户按桶手改。
 *   门幅、板规格只有一个来源：默认取备注（bucket.spec）；手改后标「与备注不一致」。
 *   容器（皮张）只挂到皮料桶 —— 以前容器一存在就把所有桶强制成不规则（KS1315 的板材桶被排进皮里）。
 */
export function bucketParamsOf(
    layout: BusinessLayout | undefined,
    group: Pick<LayoutGroup, "key" | "kind" | "method" | "spec"> | null,
): BucketParams {
    const sources = {} as Record<keyof BusinessLayoutParams, ParamSource>;
    const params = { ...DEFAULT_LAYOUT_PARAMS } as BusinessLayoutParams;
    const set = <K extends keyof BusinessLayoutParams>(k: K, v: BusinessLayoutParams[K] | undefined, src: ParamSource) => {
        if (v === undefined) return;
        params[k] = v;
        sources[k] = src;
    };
    for (const k of Object.keys(DEFAULT_LAYOUT_PARAMS) as Array<keyof BusinessLayoutParams>) sources[k] = "default";
    const card = layout?.params ?? ({} as Partial<BusinessLayoutParams>);
    for (const k of Object.keys(card) as Array<keyof BusinessLayoutParams>) {
        if ((SPEC_FIELDS as readonly string[]).includes(k)) continue;
        set(k, card[k] as never, "card");
    }
    if (group) {
        const sp = group.spec;
        const fromRemark: ParamSource = "fromDefault" in sp && sp.fromDefault ? "default" : "remark";
        if (sp.method === "sheet") {
            set("containerKind", "sheet", "default");
            set("binWidth", sp.widthMm, fromRemark);
            set("binLength", sp.lengthMm, fromRemark);
        } else if (sp.method === "roll") {
            set("containerKind", "strip", "default");
            set("binWidth", sp.widthMm, fromRemark);
        } else if (sp.method === "hide") {
            set("containerKind", "outline", "default");
        }
        if (card.rotations === undefined) set("rotations", defaultRotationOf(group.kind), "default");
        const manual = layout?.paramsByBucket?.[group.key] ?? {};
        for (const k of Object.keys(manual) as Array<keyof BusinessLayoutParams>) set(k, manual[k] as never, "manual");
    }
    const containers = group?.method === "hide" ? layout?.containers ?? [] : [];
    const specMismatch = group ? specMismatchOf(group.spec, params) : undefined;
    return { params, sources, containers, ...(specMismatch ? { specMismatch } : {}) };
}

/** 手改规格 vs 备注规格（不分长宽顺序；门幅比宽度）*/
function specMismatchOf(spec: BucketSpec, p: BusinessLayoutParams): BucketParams["specMismatch"] {
    if (spec.method === "sheet" && p.containerKind === "sheet") {
        const a = [spec.widthMm, spec.lengthMm].sort((x, y) => x - y);
        const b = [p.binWidth, p.binLength].sort((x, y) => x - y);
        if (!(a[0] > 0 && a[1] > 0) || (Math.abs(a[0] - b[0]) <= 0.5 && Math.abs(a[1] - b[1]) <= 0.5)) return undefined;
        return { remark: `${spec.lengthMm}×${spec.widthMm}`, now: `${p.binLength}×${p.binWidth}`, bomRatio: (b[0] * b[1]) / (a[0] * a[1]) };
    }
    if (spec.method === "roll" && p.containerKind === "strip") {
        if (!(spec.widthMm > 0) || Math.abs(spec.widthMm - p.binWidth) <= 0.5) return undefined;
        /* 卷材用量 = 排版长度；门幅宽了长度就短 → BOM（按备注门幅）与排版用量差 门幅比 */
        return { remark: `门幅 ${spec.widthMm}`, now: `门幅 ${p.binWidth}`, bomRatio: p.binWidth / spec.widthMm };
    }
    return undefined;
}

/** 参数来源的中文（参数区小字）*/
export function paramSourceText(src: ParamSource): string {
    return src === "manual" ? "手改" : src === "remark" ? "备注" : src === "card" ? "卡片" : "默认";
}
