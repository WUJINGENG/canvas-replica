/**
 * layout/freshness.ts —— 排版结果的**输入指纹**与**新鲜度判定**（唯一实现，纯函数）。
 *
 * ★ GB-16 P4（用户 D1：过期结果保留、标「已过期」并写明原因，不再反写利用率，给重排入口）。
 *
 * 指纹 = 排版那一刻送进引擎的全部输入（落库时存在 BusinessLayoutResult.inputFingerprint）：
 *   · params      本桶有效参数快照（引擎 / 容器形态 / 板长宽或门幅 / 间隙 / 边距 / 旋转 / 时限 / 套数）
 *   · containers  皮张几何（只有皮料桶有；按归零后的点集算 hash）
 *   · parts       每个送排零件的几何（GB-16 P1 的真实 mm 形状，归零后算 hash）+ 冲突时选用的那份（P2）
 *   · 行内容     不另存：用量账本本来就按 rid 存了排版时的行 hash（usageLedger.changedRowsOf，同一个函数）
 *
 * 判定只在这里：排版卡（桶条徽标 / 状态 / 重排按钮）、producer（过期 = 产出原因、不反写）都调 resultFreshnessOf。
 * 以前的 paramsHash / partsHash 写了没人读，且不含容器形态与容器几何、partsHash 的 pieceKey 永远为空 —— 已删。
 */
import type { BusinessLayoutContainer, BusinessLayoutParams, BusinessLayoutResult } from "../types";
import type { LayoutGroup, LayoutPart } from "./model";
import { hash32, layoutTimeLimitSec } from "./params";
import { changedRowsOf } from "./usageLedger";
import { normalizePolygonToOrigin } from "./virtualStrip";
import { prepareEngineRing } from "./engineGeometry";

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

export type NestInputFingerprint = {
    v: 1;
    params: FingerprintParams;
    /** 皮张几何 hash（没有容器 = 空串）*/
    containers: string;
    /** 送排零件：rid → 几何 hash（含冲突选用项；按**镜像前**的形状算，镜像归 orient）*/
    parts: Record<string, string>;
    /**
     * ★ GB-16 P6 D6 送排零件里**改过朝向**的：rid → 「旋转档|镜像」。没有键 = 跟卡片走。
     *   P6 之前的结果没有这个字段 = 那时还不能改朝向，全部视同跟卡片走（判定照常成立）。
     */
    orient?: Record<string, string>;
};

export type Freshness = { state: "fresh" } | { state: "stale"; reasons: string[] };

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

/** 点集 hash：归零（平移不算变化）+ 保留 0.01mm */
function pointsHash(points: ReadonlyArray<readonly [number, number]>): string {
    return hash32(normalizePolygonToOrigin(points).map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(";"));
}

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

function partHashOf(part: LayoutPart): string {
    /* 镜像件的 points 是翻过的（model 层翻）→ 翻回去再算形状，镜像只记在 orient（过期原因分得清） */
    const pts = part.points && part.orientation?.mirror ? part.points.map(([x, y]) => [-x, y] as [number, number]) : part.points;
    return hash32(`${pts ? pointsHash(pts) : "-"}|${part.conflict?.picked ?? ""}`);
}

/** 单件朝向（跟卡片走 = 空串，不进指纹）*/
function orientOf(part: LayoutPart): string {
    const o = part.orientation;
    return o && (o.rotations || o.mirror) ? `${o.rotations ?? ""}|${o.mirror ? "mirror" : ""}` : "";
}

function containersHashOf(containers: readonly BusinessLayoutContainer[]): string {
    return containers.length ? hash32(containers.map((c) => pointsHash(c.points)).join("|")) : "";
}

/**
 * 排版那一刻的输入指纹（EditorStage.startNesting 用送排前的同一份参数 / 容器 / 零件算，随结果落库）。
 * @param sentRids 本次实际送排的行（buildNestingRequest 的 ridByIndex 去重）
 */
export function nestFingerprintOf(input: {
    params: BusinessLayoutParams;
    containers: readonly BusinessLayoutContainer[];
    group: Pick<LayoutGroup, "parts">;
    sentRids: readonly string[];
}): NestInputFingerprint {
    const sent = new Set(input.sentRids);
    const parts: Record<string, string> = {};
    const orient: Record<string, string> = {};
    for (const p of input.group.parts) {
        if (!sent.has(p.rid)) continue;
        parts[p.rid] = partHashOf(p);
        const o = orientOf(p);
        if (o) orient[p.rid] = o;
    }
    return {
        v: 1,
        params: paramsSnapshotOf(input.params, input.containers),
        containers: containersHashOf(input.containers),
        parts,
        ...(Object.keys(orient).length ? { orient } : {}),
    };
}

/**
 * 结果现在还算不算数（唯一判定）。
 *
 * @param result  落库的结果
 * @param current 这个桶现在的有效参数 / 容器（bucketParamsOf）与零件（layoutModel 的桶；null = 桶已不在）
 * @returns fresh；或 stale + 原因（中文短句，卡片、变换卡原样显示）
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
    if (!fp || fp.v !== 1) return { state: "stale", reasons: ["这份结果是旧版本排的（没有输入记录），请重排"] };
    if (!current.group) return { state: "stale", reasons: ["这个桶现在没有零件了（行被删、改了类别 / 名称 / 规格，或被排除）"] };
    const reasons: string[] = [];

    /* ① 参数 */
    const now = paramsSnapshotOf(current.params, current.containers);
    const diffs = (Object.keys(PARAM_LABELS) as Array<keyof FingerprintParams>)
        .filter((k) => String(fp.params[k]) !== String(now[k]))
        .map((k) => `${PARAM_LABELS[k]} ${valueText(fp.params[k])} → ${valueText(now[k])}`);
    if (diffs.length) reasons.push(`参数改了：${diffs.join("、")}`);

    /* ② 皮张 */
    if (fp.containers !== containersHashOf(current.containers)) reasons.push("皮张（容器）换了");

    /* ③ 零件几何（形状 / 选用哪份几何）*/
    const partByRid = new Map(current.group.parts.map((p) => [p.rid, p]));
    let shapeChanged = 0;
    let gone = 0;
    let noGeo = 0;
    let orientChanged = 0;
    for (const [rid, h] of Object.entries(fp.parts)) {
        const p = partByRid.get(rid);
        if (!p) gone += 1;
        else if (!p.points) noGeo += 1;
        else {
            if (partHashOf(p) !== h) shapeChanged += 1;
            if (orientOf(p) !== (fp.orient?.[rid] ?? "")) orientChanged += 1;
        }
    }
    /* 没进上次指纹的有几何零件：轮廓引擎收不了、也修不了的（buildNestingRequest 会跳过）不算「新增」，单独说清是哪几个 */
    const notSent = current.group.parts.filter((p) => p.points && !(p.rid in fp.parts));
    const unsendable = notSent.filter((p) => !prepareEngineRing(p.points!).ok);
    const added = notSent.length - unsendable.length;
    if (shapeChanged) reasons.push(`零件形状改了 ${shapeChanged} 个`);
    if (orientChanged) reasons.push(`零件朝向（旋转 / 镜像）改了 ${orientChanged} 个`);
    if (noGeo) reasons.push(`${noGeo} 个零件现在缺几何`);
    if (gone) reasons.push(`${gone} 个零件已不在本桶`);
    if (added) reasons.push(`新增 ${added} 个零件没排`);
    if (unsendable.length) reasons.push(`${unsendable.length} 个零件轮廓无法送排：${unsendable.map((p) => `「${p.name || p.rid}」`).join("、")}`);

    /* ④ 行内容（尺寸 / 数量 / 备注…；利用率列不算 —— 采用反写不会让结果过期）。
     *   账本只记了送排的行（按 rid），所以直接拿桶里现在的行比：不在账本里的行不参与 */
    const changed = changedRowsOf(result.usageLedger, current.group.rows);
    if (changed.length) reasons.push(`核对表改了 ${changed.length} 行（尺寸 / 数量 / 备注等）`);

    return reasons.length ? { state: "stale", reasons } : { state: "fresh" };
}

/** 卡片 / 变换卡一句话 */
export function staleText(f: Freshness): string {
    return f.state === "fresh" ? "" : `结果已过期：${f.reasons.join("；")}`;
}
