/**
 * layout/freshness.ts —— 排版结果的**输入签名**与**新鲜度判定**（唯一实现，纯函数）。
 *
 * ★ GB-16 P4（用户 D1：过期结果保留、标「已过期」并写明原因，不再反写利用率，给重排入口）。
 * ★ 2026-11-27 v2（用户：结果必须持久，打开页面就是新鲜的；只有真改了影响排版的东西才算过期）：
 *   · 签名 = 参数快照 + 皮张指纹 + 每个零件 { 形状指纹, 件数, 尺寸, 朝向 }（params.partSignatureOf，与送排同一个函数）
 *       形状指纹取引擎实际收到的几何、规范化后 hash（engineGeometry.shapeDigestOf）：
 *       刷新 / 重新解析 / 绕两圈 / 换起点 / 换方向 / 平移都不变；显示名、卡标题、行顺序、时间戳、来源 id 都不进。
 *   · 跳过件（引擎收不了也修不了）同样进签名 —— 它们是这次排版的输入，不再被当成「过期原因」。
 *   · 三态：fresh / stale / **checking**（几何还在加载、又没有存档几何指纹可比 → 先不判，几何到了再核对）。
 *   · v1（2026-11-27 前的结果）只读兼容：照旧规则比，不迁移、不改写。
 *
 * 判定只在这里：排版卡（桶条徽标 / 状态 / 重排按钮）、producer（过期 = 产出原因、不反写）都调 resultFreshnessOf。
 */
import type { BusinessLayoutContainer, BusinessLayoutParams, BusinessLayoutResult } from "../types";
import type { LayoutGroup, LayoutPart } from "./model";
import { hash32, layoutTimeLimitSec, orientOf, partSignatureOf, partsSignatureOf, type PartSignature } from "./params";
import { changedRowsOf } from "./usageLedger";
import { normalizePolygonToOrigin } from "./virtualStrip";
import { containerDigestOf, isSkippedDigest } from "./engineGeometry";

/** 当前签名版本（结构或规范化口径变了就 +1；老版本走各自的只读比较）*/
export const FINGERPRINT_VERSION = 2;

/** 参与求解的参数快照（存明文，不存 hash：过期原因要能说出「间隙 1 → 3」）*/
export type FingerprintParams = {
    engine: string;
    containerKind: string;
    binWidth: number;
    binLength: number;
    spacing: number;
    margin: number;
    rotations: string;
    timeLimitSec: number;
    sets: number;
};

/** v1（2026-11-27 前落库的结果）：零件 = 原点串归零 toFixed(2) 的 hash；行内容走用量账本 */
export type NestInputFingerprintV1 = {
    v: 1;
    params: FingerprintParams;
    containers: string;
    parts: Record<string, string>;
    orient?: Record<string, string>;
};

/** v2：零件签名（含跳过件）*/
export type NestInputFingerprintV2 = {
    v: 2;
    params: FingerprintParams;
    /** 皮张指纹（没有容器 = 空串）*/
    containers: string;
    /** rid → 零件签名 */
    parts: Record<string, PartSignature>;
};

export type NestInputFingerprint = NestInputFingerprintV1 | NestInputFingerprintV2;

export type Freshness =
    | { state: "fresh" }
    | { state: "stale"; reasons: string[] }
    /** 几何还在加载、暂时核对不了（不是过期：不报过期、不反写，几何到了自动重判）*/
    | { state: "checking"; reason: string };

const PARAM_LABELS: Record<keyof FingerprintParams, string> = {
    engine: "引擎",
    containerKind: "容器形态",
    binWidth: "宽 / 门幅",
    binLength: "长",
    spacing: "间隙",
    margin: "边距",
    rotations: "旋转",
    timeLimitSec: "时限",
    sets: "数量",
};
const VALUE_TEXT: Record<string, string> = {
    sheet: "板材", strip: "卷材", outline: "不规则",
    free: "自由", quarter: "90°", half: "半圈", none: "固定",
    sparrow: "sparrow", nestfab: "NestFab",
};
const valueText = (v: unknown) => VALUE_TEXT[String(v)] ?? String(v);

function paramsSnapshotOf(params: BusinessLayoutParams, containers: readonly BusinessLayoutContainer[]): FingerprintParams {
    /* 有皮张 = 不规则（与 buildNestingRequest 同一判据）；不规则时板长宽不参与求解，不记 */
    const containerKind = containers.length ? "outline" : params.containerKind;
    const outline = containerKind === "outline";
    return {
        engine: params.engine,
        containerKind,
        binWidth: outline ? 0 : Number(params.binWidth) || 0,
        binLength: outline || containerKind === "strip" ? 0 : Number(params.binLength) || 0,
        spacing: Number(params.spacing) || 0,
        margin: Number(params.margin) || 0,
        rotations: params.rotations,
        timeLimitSec: layoutTimeLimitSec(params),
        sets: Number(params.sets) || 1,
    };
}

function containersDigestOf(containers: readonly BusinessLayoutContainer[]): string {
    return containers.length ? hash32(containers.map((c) => containerDigestOf(c.points)).join("|")) : "";
}

/**
 * 排版那一刻的输入签名（随结果落库）。
 * @param signature 零件签名：service.prepareRun 直接给 buildNestingRequest 产出的那份（与送出的几何同一次取）；
 *   不给就按 group 现算（同一个 partSignatureOf）。
 * @param sentRids 本次实际送排的行。跳过件（形状指纹带跳过前缀）也收 —— 它们同样是这次排版的输入；不传 = 全收。
 */
export function nestFingerprintOf(input: {
    params: BusinessLayoutParams;
    containers: readonly BusinessLayoutContainer[];
    group?: Pick<LayoutGroup, "parts">;
    signature?: Record<string, PartSignature>;
    sentRids?: readonly string[];
}): NestInputFingerprintV2 {
    const all = input.signature ?? partsSignatureOf(input.group?.parts ?? []);
    const sent = input.sentRids ? new Set(input.sentRids) : null;
    const parts: Record<string, PartSignature> = {};
    for (const rid of Object.keys(all).sort()) {
        if (!sent || sent.has(rid) || isSkippedDigest(all[rid].g)) parts[rid] = all[rid];
    }
    return { v: 2, params: paramsSnapshotOf(input.params, input.containers), containers: containersDigestOf(input.containers), parts };
}

/** 几何还在加载、又没有可比的指纹 → 这件暂时核对不了 */
const waiting = (p: LayoutPart) => !!p.geoLoading && !partSignatureOf(p);

/**
 * 结果现在还算不算数（唯一判定）。
 *
 * @param result  落库的结果
 * @param current 这个桶现在的有效参数 / 容器（bucketParamsOf）与零件（layoutModel 的桶；null = 桶已不在）
 * @returns fresh；stale + 原因（中文短句，卡片、变换卡原样显示）；checking（几何加载中，等一下自动重判）
 */
export function resultFreshnessOf(
    result: Pick<BusinessLayoutResult, "inputFingerprint" | "usageLedger">,
    current: {
        params: BusinessLayoutParams;
        containers: readonly BusinessLayoutContainer[];
        group: Pick<LayoutGroup, "parts" | "rows"> | null;
    },
): Freshness {
    const fp = result.inputFingerprint;
    if (!fp || (fp.v !== 1 && fp.v !== 2)) return { state: "stale", reasons: ["这份结果是旧版本排的（没有输入记录），请重排"] };
    if (!current.group) return { state: "stale", reasons: ["这个桶现在没有零件了（行被删、改了类别 / 名称 / 规格，或被排除）"] };
    const reasons: string[] = [];

    /* ① 参数 */
    const now = paramsSnapshotOf(current.params, current.containers);
    const diffs = (Object.keys(PARAM_LABELS) as Array<keyof FingerprintParams>)
        .filter((k) => String(fp.params[k]) !== String(now[k]))
        .map((k) => `${PARAM_LABELS[k]} ${valueText(fp.params[k])} → ${valueText(now[k])}`);
    if (diffs.length) reasons.push(`参数改了：${diffs.join("、")}`);

    /* ② 皮张 */
    const containersNow = fp.v === 2 ? containersDigestOf(current.containers) : legacyContainersHashOf(current.containers);
    if (fp.containers !== containersNow) reasons.push("皮张（容器）换了");

    /* ③ 零件 */
    const pending = fp.v === 2 ? partReasonsV2(fp, current.group, reasons) : legacyPartReasons(fp, result, current.group, reasons);

    if (reasons.length) return { state: "stale", reasons };
    if (pending) return { state: "checking", reason: `${pending} 个零件的几何还在加载，加载完自动核对` };
    return { state: "fresh" };
}

/** v2 零件比较；返回「暂时核对不了」的件数 */
function partReasonsV2(fp: NestInputFingerprintV2, group: Pick<LayoutGroup, "parts">, reasons: string[]): number {
    const partByRid = new Map(group.parts.map((p) => [p.rid, p]));
    let shape = 0;
    let qty = 0;
    let size = 0;
    let orient = 0;
    let gone = 0;
    let noGeo = 0;
    let pending = 0;
    for (const [rid, was] of Object.entries(fp.parts)) {
        const p = partByRid.get(rid);
        if (!p) {
            gone += 1;
            continue;
        }
        const sig = partSignatureOf(p);
        if (!sig) {
            if (p.geoLoading) pending += 1;
            else noGeo += 1;
            continue;
        }
        if (sig.g !== was.g) shape += 1;
        if (sig.q !== was.q) qty += 1;
        if (sig.s !== was.s) size += 1;
        if ((sig.o ?? "") !== (was.o ?? "")) orient += 1;
    }
    let added = 0;
    for (const p of group.parts) {
        if (p.rid in fp.parts) continue;
        if (partSignatureOf(p)) added += 1;
        else if (p.geoLoading) pending += 1;
    }
    if (shape) reasons.push(`零件形状改了 ${shape} 个`);
    if (qty) reasons.push(`零件数量改了 ${qty} 个`);
    if (size) reasons.push(`零件尺寸改了 ${size} 个`);
    if (orient) reasons.push(`零件朝向（旋转 / 镜像）改了 ${orient} 个`);
    if (noGeo) reasons.push(`${noGeo} 个零件现在缺几何`);
    if (gone) reasons.push(`${gone} 个零件已不在本桶`);
    if (added) reasons.push(`新增 ${added} 个零件没排`);
    return pending;
}

/* ══════════════ v1 只读兼容（2026-11-27 前落库的结果；照当时的规则比，不迁移）══════════════ */

/** v1 点集 hash：归零（平移不算变化）+ 保留 0.01mm */
function legacyPointsHash(points: ReadonlyArray<readonly [number, number]>): string {
    return hash32(normalizePolygonToOrigin(points).map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(";"));
}

function legacyContainersHashOf(containers: readonly BusinessLayoutContainer[]): string {
    return containers.length ? hash32(containers.map((c) => legacyPointsHash(c.points)).join("|")) : "";
}

function legacyPartHashOf(part: LayoutPart): string {
    const pts = part.points && part.orientation?.mirror ? part.points.map(([x, y]) => [-x, y] as [number, number]) : part.points;
    return hash32(`${pts ? legacyPointsHash(pts) : "-"}|${part.conflict?.picked ?? ""}`);
}

/** v1 零件 + 行内容比较；返回「暂时核对不了」的件数（v1 没有可比的存档指纹，加载中只能等）*/
function legacyPartReasons(
    fp: NestInputFingerprintV1,
    result: Pick<BusinessLayoutResult, "usageLedger">,
    group: Pick<LayoutGroup, "parts" | "rows">,
    reasons: string[],
): number {
    const partByRid = new Map(group.parts.map((p) => [p.rid, p]));
    let shapeChanged = 0;
    let gone = 0;
    let noGeo = 0;
    let orientChanged = 0;
    let pending = 0;
    for (const [rid, h] of Object.entries(fp.parts)) {
        const p = partByRid.get(rid);
        if (!p) gone += 1;
        else if (!p.points) {
            if (p.geoLoading) pending += 1;
            else noGeo += 1;
        } else {
            if (legacyPartHashOf(p) !== h) shapeChanged += 1;
            if (orientOf(p) !== (fp.orient?.[rid] ?? "")) orientChanged += 1;
        }
    }
    const added = group.parts.filter((p) => p.points && !(p.rid in fp.parts)).length;
    pending += group.parts.filter((p) => waiting(p) && !(p.rid in fp.parts)).length;
    if (shapeChanged) reasons.push(`零件形状改了 ${shapeChanged} 个`);
    if (orientChanged) reasons.push(`零件朝向（旋转 / 镜像）改了 ${orientChanged} 个`);
    if (noGeo) reasons.push(`${noGeo} 个零件现在缺几何`);
    if (gone) reasons.push(`${gone} 个零件已不在本桶`);
    if (added) reasons.push(`新增 ${added} 个零件没排`);
    const changed = changedRowsOf(result.usageLedger, group.rows);
    if (changed.length) reasons.push(`核对表改了 ${changed.length} 行（尺寸 / 数量 / 备注等）`);
    return pending;
}

/** 卡片 / 变换卡一句话（新鲜 = 空串）*/
export function staleText(f: Freshness): string {
    return f.state === "stale" ? `结果已过期：${f.reasons.join("；")}` : f.state === "checking" ? `正在核对：${f.reason}` : "";
}
