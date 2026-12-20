/**
 * LayoutStage —— 排版画布的**呈现层**（只画，不改数据）。
 *
 * ══════════ 三层坐标契约（与源项目一致，逐条有出处）══════════
 *   ① 后端原始坐标 = 缩圈坐标系（可用区 = 板 − 2×edge），角度是**度**
 *   ② 数据层 = 虚拟条带 mm，y **向上为正**（落在节点文档里，导出/校验复用）
 *   ③ 画布世界坐标 = `x = xMm, y = −yMm`
 *      每个零件自己带 `translate(x, −y) rotate(−θ) scale(1, −1)`（Workspace.tsx:205），
 *      **不做外层整组翻转**（外层翻 + 内层 translate/rotate 数学上不等价）。
 *
 * ══════════ 三种容器形态的画法（全部照 Workspace.tsx:327-522 逐行）══════════
 *   不规则轮廓：中性描边 = **轮廓本身**（`<path>`，y 取负）；
 *                **不画余料、不画"已排长度"虚线**（两者语义是"用到条带哪个位置"，
 *                对不规则皮张没意义，虚线还会画到轮廓外 —— Workspace.tsx:362-364 原文）
 *   固定板材：  余料灰区 + 实线板框 + 已排长度虚线（:370-393）
 *   条带：      实线框（宽=用户填的材料长度）+ 已排长度虚线（:396-399）
 *
 * ══════════ 文字（:417-520）══════════
 *   不规则：① 总览行（所有轮廓最上方）：`N outlines · 已排/需求 · ⚠未排 · ⚠越界 · 面积 m² · 利用率%`
 *           ② 逐张标注（各张轮廓正上方）：`Nest N (x1): '皮 i' (利用率%, 长度mm)`
 *              字号按**该张轮廓宽度**收缩，防两行叠字（:483-488）
 *   板材：  ① 单板尺寸 + used 串 ② 逐张 Nest 标注
 *   条带：  已排长度 × 材料宽
 */
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { StageToolbar, zoomHandlersFromCamera } from "../stageChrome/StageToolbar";
import { useStageSelection } from "../stageChrome/useStageSelection";
import { normalizeRect, rectContainsRect } from "../stageChrome/stageSelection";
import { StageContextBar } from "../stageChrome/StageContextBar";
import { useLiveOverlaps } from "./useLiveOverlaps";
import { canvasAabbOf, overlapInputOf, rotatePlacementAngle } from "./stagePose";
import { toWorldRing } from "./overlaps";
import { useStageCamera } from "./stageCamera";
import { platesOfResult } from "./resultPlates";
import { V } from "@/shared/scopes";
import type { BusinessLayoutParams, BusinessLayoutResult, BusinessLayoutContainer, BusinessLayoutPartOverride, BusinessLayoutRotation } from "../types";
import type { LayoutGroup, LayoutPart } from "./model";
import type { NestingPlacementOut, NestingPlateBox, NestingPreview } from "./types";
import {
    SHEET_GAP_MM,
    normalizePolygonToOrigin,
    outlinePathOf,
    viewportOf,
} from "./virtualStrip";
import { markLastSheet, nestLabelOf, netAreaOf, plateHeaderOf } from "./metrics";

/** viewBox 内边距（mm）*/
const PAD_MM = 12;
/** 未排态零件铺开间距（mm）*/
const LOOSE_GAP_MM = 30;

type LocalShape = {
    d: string;
    /** ★ 2026-12-19 不带孔的路径（只有外轮廓）—— 按引擎判要不要画洞时用它换掉 d */
    outerD: string;
    w: number;
    h: number;
    points: [number, number][];
    /**
     * ★ 2026-12-19（二）归零后的孔点集，与 points 同一个 minX/minY 偏移。
     *   给重叠判定用（overlaps.ts）：孔洞区域不是"这个零件占的地方"，
     *   NestFab 往孔里塞别的零件是正确排版，不该被当成撞车标红——
     *   没有这份点集，重叠计算只能拿 outer 当实心件，洞里塞了什么都会被误判重叠。
     *   不带孔时 undefined（老行为/无孔零件不变）。
     */
    holes?: [number, number][][];
};

/**
 * 一条轮廓 → 归零的 SVG 路径（后端排样时把轮廓归一化到原点，画的时候也要同口径）。
 * ★ 2026-12-19 holes 非空时把每个孔当成另一条环拼进同一个 d，配合 <path fillRule="evenodd"> 渲染成洞。
 *   孔的坐标跟外轮廓用同一个 minX/minY 归零（和 layout/params.ts 的 holesShiftedLike 同样规矩），不各自归零。
 */
function localShapeOf(points: ReadonlyArray<readonly [number, number]>, holes?: ReadonlyArray<ReadonlyArray<readonly [number, number]>>): LocalShape | null {
    if (points.length < 3) return null;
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
    if (!Number.isFinite(minX)) return null;
    const ringD = (ring: ReadonlyArray<readonly [number, number]>) => {
        let r = "";
        for (const [x, y] of ring) {
            if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
            r += (r ? "L" : "M") + (x - minX).toFixed(2) + "," + (y - minY).toFixed(2);
        }
        return r ? `${r}Z` : "";
    };
    const outerD = ringD(points);
    let d = outerD;
    for (const h of holes ?? []) {
        if (h.length < 3) continue;
        d += " " + ringD(h);
    }
    const local: [number, number][] = [];
    for (const [x, y] of points) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        local.push([x - minX, y - minY]);
    }
    /* 孔也按外轮廓同一个 minX/minY 归零（与 ringD 用的偏移一致），给重叠判定用 */
    const localHoles: [number, number][][] = [];
    for (const h of holes ?? []) {
        if (h.length < 3) continue;
        const ring: [number, number][] = [];
        for (const [x, y] of h) {
            if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
            ring.push([x - minX, y - minY]);
        }
        if (ring.length >= 3) localHoles.push(ring);
    }
    return { d, outerD, w: maxX - minX, h: maxY - minY, points: local, ...(localHoles.length ? { holes: localHoles } : {}) };
}

/**
 * 重叠区域 → 路径（照标的 Workspace.tsx 的 pathData：一个区域可能有多环，
 * 用 fillRule="evenodd" 让内环成为洞）。
 */
function ringsPathData(rings: ReadonlyArray<ReadonlyArray<readonly [number, number]>>): string {
    return rings
        .map((ring) => {
            let d = "";
            for (const [x, y] of ring) d += (d ? "L" : "M") + x.toFixed(2) + "," + y.toFixed(2);
            return d ? d + "Z" : "";
        })
        .filter(Boolean)
        .join(" ");
}

/** 一组点的外接框（画布算文字位置用；**直接从轮廓点算**，不看 result）*/
function bboxOf(points: ReadonlyArray<readonly [number, number]>): { w: number; h: number } {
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
    return Number.isFinite(minX) ? { w: Math.max(0, maxX - minX), h: Math.max(0, maxY - minY) } : { w: 0, h: 0 };
}

export type LayoutPartActions = {
    orientationOf: (rid: string) => ({ key: string } & BusinessLayoutPartOverride) | null;
    onSetOrientation: (key: string, patch: BusinessLayoutPartOverride) => void;
    onLocatePart: (rid: string) => void;
};

export function LayoutStage({
    group,
    params,
    result,
    preview,
    emptyText,
    containers,
    onMovePlacements,
    linkedRids,
    onPickPart,
    partActions,
    editable = true,
}: {
    group: LayoutGroup | null;
    params: BusinessLayoutParams;
    result?: BusinessLayoutResult;
    preview?: NestingPreview | null;
    emptyText: string;
    /**
     * 不规则容器轮廓（皮张/板）。导入时已规范化为「左下角 = (0,0)」
     * （与后端 normalizeToOrigin 同口径，sparrowNativeService.js:238-242）。
     */
    containers?: BusinessLayoutContainer[];
    /**
     * 拖拽微调 / 当前件旋转后的回写。
     * 坐标一直可以人工微调；角度是决定 6 批准后的当前件旋转（与列表「下次排版朝向」分开）。
     * 仍不改尺寸，也不做缩放手柄。
     */
    onMovePlacements?: (moves: { key: string; xMm: number; yMm: number; angleDeg?: number }[]) => void;
    /** 列表朝向 / 镜像 / 定位到列表（都走卡片现成 API） */
    partActions?: LayoutPartActions;
    editable?: boolean;
    /**
     * ★ GB-16 P6 联动高亮：此刻被画布高亮的零件（rid 集合，由卡片按 flow/commit.linkedRidsOf 算）。
     *   画布只负责画出来，不判断身份。
     */
    linkedRids?: ReadonlySet<string>;
    /** 单击零件（没拖动、没按 Shift）→ 交给卡片去设画布高亮身份 */
    onPickPart?: (rid: string) => void;
}) {
    /** 零件几何索引：rid → 归零轮廓 */
    const shapes = useMemo(() => {
        const map = new Map<string, LocalShape>();
        for (const p of group?.parts ?? []) {
            if (!p.points || p.points.length < 3) continue;
            const shape = localShapeOf(p.points, p.holes);
            if (shape) map.set(p.rid, shape);
        }
        return map;
    }, [group]);

    /** 零件净面积索引（总览行的"已排面积"用）*/
    const areaByRid = useMemo(() => {
        const map = new Map<string, number>();
        for (const p of group?.parts ?? []) {
            if (!p.points || p.points.length < 3) continue;
            map.set(p.rid, netAreaOf(p.points));
        }
        return map;
    }, [group]);

    /* 当前要画的摆放与板框（排样中优先）*/
    /* 重叠红区改在选中/拖动姿态算出来之后再喂给 Worker（见 overlapItems）*/
    const plan = useMemo(() => {
        const placements: ReadonlyArray<NestingPlacementOut> | null =
            preview && preview.placements.length
                ? preview.placements
                : result && result.placements.length
                  ? result.placements
                  : null;
        if (!placements) return null;

        const plates: NestingPlateBox[] =
            preview && preview.plates.length ? preview.plates : result ? platesOfResult(result, params) : [];

        /*
         * 统计源（**两种帧结构不同**，见 types.ts NestingPlateMeta 注释）：
         *   preview.stats —— candidate 帧才有（live 帧没有）
         *   result.costproPlates —— 最终结果的逐板统计
         * 都没有 → null → 呈现层不画 Nest 行（绝不显示 0.00%）
         * ★ 2026-11-14：挪到 `used` **前面**定义 —— 因为每板长度现在优先取官方
         *   nestLengthMm，必须先有 stats。
         */
        /*
         * ★ 2026-11-27 统计**只取与零件同一帧**的（用户实测：条带排样中虚线、上方长度不跟着零件变）。
         *   原来 `preview?.stats ?? result?.costproPlates`：live 帧没有官方统计（后端只在 candidate 帧给），
         *   就拿**上一次落库结果**的统计补 —— 零件画的是新帧，长度 / 利用率 / 虚线却是旧结果，直到下一个
         *   candidate 帧才跳。现在：有预览帧 → 只用它自己的 stats（没有就是 null，不画 Nest 行，
         *   用户定「利用率等官方值」）；没有预览帧才用落库结果。
         * isLast 统一按 lastSheetOf 判（与牛皮用量同一判据），标题只消费结论。
         */
        const stats = markLastSheet(preview ? preview.stats ?? null : result?.costproPlates ?? null);

        /*
         * 每板"已排长度"口径 —— **必须与反写利用率同源**（用户 2026-11-14 定）。
         *
         * 【最终结论（三次修正后）】
         *   正确值 = `plates[].usedMm` = **板内已排 + edge**（`place.ts:294-295` 原文
         *     「板内已排 + edge（画布可视口径，solver.worker.ts:563）」）。
         *   证据：反写利用率 `usage.ts:146-158` 的板材分支正是
         *     `(张数-1) × 板长 + 末张 usedMm`，界面上那句
         *     「…末张实排 1175 mm…」就是这个 lastUsed。
         *   → 所以画布显示的每板长度必须也用 usedMm，两边才会是同一个数。
         *
         * 【我前两版分别错在哪（记下来别再犯）】
         *   ① 2026-11-13 版用 `result.stripWidth` —— 板材模式下它恒等于**板长**（实测
         *      零件 1→8 件它不变），等于把没排满的板也说成排满。
         *   ② 2026-11-14 上午版改用官方 `nestLengthMm` —— 它是「零件最大 X」，**不含**
         *      那个 edge，于是画布 1165、反写 1175，差正好 10（用户实测指出）。
         *   两者都不是"排版长度"的正确口径；usedMm 才是，因为它与用量计算同源。
         *
         * 【取值顺序】
         *   ① `stats[i].usedMm`（= 反写同源，首选）
         *   ② 官方 `nestLengthMm`（后退，至少不拿板长冒充）
         *   ③ 前端自己量（最后退路）
         */
        /*
         * ★ 2026-11-27 **零件真实最右缘**（每板，板内坐标，= 画出来的零件的最右点）。
         *   原来的兜底 platesUsedMm 取的是摆放**原点** xMm（零件左下角平移量），不是右缘 ——
         *   live 帧没有官方统计时虚线就画在"最右那件的左边"，看起来错位。
         *   这里按画布同一套变换（toWorldRing：归零局部点 → 旋转 → 平移，与 <g transform> 一致）量真实顶点。
         */
        const partsRight = plates.map(() => 0);
        for (const p of placements) {
            const shape = shapes.get(p.rid);
            if (!shape) continue;
            const i = Math.min(Math.max(0, p.bin), plates.length - 1);
            let mx = -Infinity;
            for (const [x] of toWorldRing(shape.points, p.xMm, p.yMm, p.angleDeg)) if (x > mx) mx = x;
            if (Number.isFinite(mx) && mx - plates[i].x > partsRight[i]) partsRight[i] = Math.round((mx - plates[i].x) * 100) / 100;
        }
        /*
         * 文字里的已排长度：本帧有官方值用官方（usedMm = 反写同源 → nestLengthMm），
         *   没有（live 帧）用零件真实右缘 —— 用户定「长度实时显示」。
         */
        const used = plates.map((_, i) => {
            const sameAsUsage = Number(stats?.[i]?.usedMm) || 0;
            if (sameAsUsage > 0) return sameAsUsage;
            const official = Number(stats?.[i]?.nestLengthMm) || 0;
            return official > 0 ? official : partsRight[i] ?? 0;
        });

        /*
         * 模式由**数据层带过来**（`place.ts:126/354` 都会写 mode），渲染层只消费、不自行判定。
         * ★ 2026-11-14：plan 原来没带 mode，于是条带/板材只能靠"板数==1"猜（错的）。
         *   补在源头而不是在渲染处再算一遍 —— 同一件事不允许两处判定。
         */
        const planMode = (preview?.mode ?? (result as { mode?: string } | null | undefined)?.mode ?? "sheets") as
            | "sheets"
            | "strip";

        /**
         * ★ 2026-12-19 这一份数据是哪个引擎排的，和上面 placements 取哪份数据是同一条分支（有 preview 用 preview、没有用 result），
         *   确保“用哪份数据”和“按哪个引擎判”永远绑在一起。preview 是当前这次正在跑/刚跑完的，按当前卡片的引擎（params.engine）判；
         *   result 是已落库的旧结果，必须用落库那一刻的引擎（result.engine）——用户切过引擎后 params.engine 已经变了，不能拿新引擎去解读旧结果。
         *   没有引擎信息（老数据）按最保守的假设处理：不显示孔（宁可漏不误导）。
         */
        const planEngine = preview ? params.engine : result?.engine;
        const showHoles = planEngine === "nestfab";
        return { mode: planMode, placements, plates, used, partsRight, stats, isLive: !!preview, showHoles };
    }, [preview, result, params, shapes]);

    /* 未排：把零件铺开（世界坐标，y 取负后由外层 viewBox 处理）*/
    const loose = useMemo(() => {
        if (plan) return null;
        const parts: LayoutPart[] = (group?.parts ?? []).filter((p) => p.points && p.points.length >= 3);
        if (!parts.length) return null;
        const perRow = Math.max(1, Math.round(Math.sqrt(parts.length * 1.8)));
        const items: { key: string; x: number; y: number; d: string }[] = [];
        let x = 0;
        let y = 0;
        let rowH = 0;
        let col = 0;
        let maxX = 0;
        for (const p of parts) {
            const shape = shapes.get(p.rid);
            if (!shape) continue;
            if (col >= perRow) {
                x = 0;
                y += rowH + LOOSE_GAP_MM;
                rowH = 0;
                col = 0;
            }
            items.push({ key: p.rid, x, y, d: shape.d });
            x += shape.w + LOOSE_GAP_MM;
            if (x > maxX) maxX = x;
            rowH = Math.max(rowH, shape.h);
            col += 1;
        }
        if (!items.length) return null;
        return { items, w: Math.max(1, maxX), h: Math.max(1, y + rowH) };
    }, [plan, group, shapes]);

    /* ── 容器轮廓：各张外接框 + X 起点（照 Workspace.tsx:335-356）──
       ⚠ 外接框**直接从轮廓点算**：Workspace.tsx:420-422 明确「不能依赖 result.costproContainers
         —— 没排样时 result 是 undefined，会退回材料宽，总览行落进轮廓中间」*/
    /* ⚠ 画之前也归零（幂等）：后端排版时把容器平移到左下角 (0,0)，
       旧数据（中心坐标）若原样画，轮廓会与零件整体错开一个偏移量。*/
    const outlinePolys = useMemo(
        () =>
            containers && containers.length
                ? containers.map((c) => ({ ...c, points: normalizePolygonToOrigin(c.points) }))
                : null,
        [containers],
    );
    const cBoxes = useMemo(() => (outlinePolys ? outlinePolys.map((c) => bboxOf(c.points)) : null), [outlinePolys]);
    const cWidths = cBoxes?.map((b) => b.w) ?? null;
    const sheetOffsets = useMemo(() => {
        if (!outlinePolys) return null;
        const n = outlinePolys.length;
        /*
         * ① 与零件**同一份**板框 X（plan.plates：预览帧 = buildVirtualStrip 的 x；
         *    落库结果 = platesOfResult ← costproSheetOffsets）→ 轮廓与零件永远对齐，
         *    显示顺序（实际出板顺序）也只由 buildVirtualStrip 一处决定。
         *    ★ 2026-11-24：修前这里读 result.costproSheetOffsets —— 排版进行中 result 是**上一版**，
         *      预览零件按新顺序摆、轮廓按旧顺序画会错位。
         */
        const fromPlan = plan?.plates;
        if (fromPlan && fromPlan.length === n && fromPlan.every((p) => Number.isFinite(Number(p.x)))) {
            return fromPlan.map((p) => Number(p.x));
        }
        /* ② 兜底：按前一张宽 + gap 累计（Workspace.tsx:353-355）*/
        const offs: number[] = [];
        let cursor = 0;
        for (let i = 0; i < n; i += 1) {
            offs.push(cursor);
            cursor += (cWidths?.[i] || 0) + SHEET_GAP_MM;
        }
        return offs;
    }, [outlinePolys, cWidths, plan]);

    /*
     * ★这里**不能**早退（2026-11-14 修白屏）。
     *
     * 原来这段写的是 `if (!plan && !loose) return <空态/>`，位置在 8 个 hooks 之前，
     * 于是：有数据跑 16 个 hooks、没数据只跑 8 个 → React 直接抛
     *   `Rendered fewer hooks than expected. This may be caused by an accidental early return statement.`
     * → 整页白屏（用户实测规律：连好直接断线必崩；先刷新再断就不崩 ——
     *   因为刷新后它是以"无数据"状态挂载的，hooks 数没变化）。
     *
     * 空态照旧要显示，但必须挪到**所有 hooks 之后**（见下方主 return 前）。
     * 数据架构没变：断线 → 派生数据消失 → 这里 plan/loose 都是 null，正常。
     * 变的只是渲染层：hooks 数量不能随数据有无而增减，这是 React 的硬规则。
     */

    /*
     * 世界范围（x >= 0, y <= 0）。两套尺寸必须分开算：
     *   plateW/plateH      = 材料/轮廓尺寸（画框用）
     *   contentW/contentH  = 实际内容外接（含溢出零件，只用于撑大 viewBox）
     * 混用会让框和内容比例不一致 → 框看起来被压扁、歪。
     *
     * ⚠ 无数据（plan 与 loose 都为 null）时用**排版参数里的材料尺寸**当占位值：
     *   这不是"假装还有数据"，只是 viewBox 必须是个合法数字（useState 的初值要用它）。
     *   业务分支照旧走空态，一行业务数据都没被编造。
     */
    const fallbackW = Math.max(1, Number(params.binWidth) || 1000);
    const fallbackH = Math.max(1, Number(params.binLength) || 1000);
    const plateW = outlinePolys
        ? Math.max(1, ...(sheetOffsets ?? [0]).map((x, i) => x + (cWidths?.[i] ?? 0)))
        : plan
          ? Math.max(...plan.plates.map((p) => p.x + p.w), 1)
          : (loose?.w ?? fallbackW);
    const plateH = outlinePolys
        ? Math.max(1, ...(cBoxes ?? []).map((b) => b.h))
        : plan
          ? Math.max(...plan.plates.map((p) => p.h), 1)
          : (loose?.h ?? fallbackH);
    /* 内容外接：只用于撑大 viewBox，不改框 */
    const contentW = plan
        ? Math.max(plateW, ...plan.placements.map((p) => p.xMm + (shapes.get(p.rid)?.w ?? 0)), 1)
        : (loose?.w ?? fallbackW);
    const contentH = plan
        ? Math.max(plateH, ...plan.placements.map((p) => p.yMm + (shapes.get(p.rid)?.h ?? 0)), 1)
        : (loose?.h ?? fallbackH);

    /* 字号只跟材料尺寸挂钩（不跟溢出内容挂钩 → 字号稳定不跳）*/
    const fpx = Math.max(plateW, plateH) / 70;
    /* 顶部留 2.4 行字（总览 1 行 + 逐张 1 行 + 间隙）*/
    const TEXT_H = fpx * 2.4;
    const vp = viewportOf(plateW, plateH, contentW, contentH, PAD_MM, TEXT_H);

    /* ══════ 交互（GB-18 P4/P5）：与钢笔画布同一套选择壳 ══════
         · 滚轮绕光标缩放（与钢笔全屏一致）；平移用空格 / 中键
         · 选择工具下，拖空白 = 框选（不必按 Ctrl）
         · 空白单击（位移<3px）= 清空选中
         · 零件单击 = 单选；Shift = 加选；拖零件 = 位移（多选一起动）
         · R 旋转当前件 90°（Shift+R 反向），回写角度；列表朝向仍只管下次排
       ⚠ 相机走 useStageCamera（世界坐标 viewBox），与一维木料同一份实现。*/
    const resultStamp = result?.at ?? 0;
    const { svgRef, camera, setCamera, toWorld, zoomAt, fitView } = useStageCamera(vp, resultStamp);
    const selection = useStageSelection();
    const { selected, setSelected, hoverId, setHoverId, marquee, clickItem, clickBlank, beginMarquee, moveMarquee, commitMarquee, cancelMarquee } = selection;
    const [drag, setDrag] = useState<{ keys: string[]; dx: number; dy: number } | null>(null);
    /* 平移中光标：必须是 state —— 原先读 gesture.current（ref）不会触发重渲染，
       "grabbing" 光标永远不出现（自查发现的第二处假生效）。*/
    const [panning, setPanning] = useState(false);
    const gesture = useRef<
        | { kind: "pan"; pointer: number; sx: number; sy: number; cx: number; cy: number; moved: number }
        | { kind: "marquee"; pointer: number; sx: number; sy: number; moved: number; additive: boolean }
        | { kind: "drag"; pointer: number; sx: number; sy: number; moved: number; keys: string[]; rid: string; additive: boolean }
        | null
    >(null);

    /**
     * 相机复位判据 = **结果身份**（result.at：新一次排样落库的时间戳），
     * ⚠ 不能挂 vp 的数值：vp 由 contentW/contentH 撑出来（含零件外接范围），
     *   挂它会导致「用户把零件往右拖 → 内容变宽 → vp 变 → 视角被强制复位、选中被清空」，
     *   表现就是"一拖就跳回原位"（自查发现，2026-11-10）。
     * live 帧同样不自动复位：用户可能正放大盯着过程，内容长出来交给「适应窗口」按钮。
     */
    useEffect(() => {
        setSelected(new Set());
        cancelMarquee();
        setDrag(null);
        gesture.current = null;
        setHoverId(null);
    }, [resultStamp, setSelected, cancelMarquee, setHoverId]);

    const spaceHeldRef = useRef(false);
    const stageRef = useRef<HTMLDivElement | null>(null);
    const [stageHot, setStageHot] = useState(false);
    const [chromeStyle, setChromeStyle] = useState<CSSProperties | undefined>(undefined);

    const overlapItems = useMemo(() => {
        const placements = plan?.placements;
        if (!placements?.length) return preview?.overlapInput ?? null;
        return overlapInputOf(
            placements.flatMap((part) => {
                const shape = shapes.get(part.rid);
                if (!shape) return [];
                const key = `${part.rid}-${part.copyIndex}-${part.bin}`;
                const ix = drag && drag.keys.includes(key) ? drag.dx : 0;
                const iy = drag && drag.keys.includes(key) ? drag.dy : 0;
                /* ★ 2026-12-19 孔也传给重叠判定——否则中间镂空件的洞里排了别的零件会被误判"撞车"标红 */
                return [{ key, points: shape.points, holes: shape.holes, xMm: part.xMm + ix, yMm: part.yMm + iy, angleDeg: part.angleDeg }];
            }),
        );
    }, [plan, shapes, drag, preview?.overlapInput]);
    const overlaps = useLiveOverlaps(overlapItems);

    const selectedPlacements = useMemo(
        () => (plan?.placements ?? []).filter((part) => selected.has(`${part.rid}-${part.copyIndex}-${part.bin}`)),
        [plan, selected],
    );

    const rotateSelected = useCallback(
        (deltaDeg: number) => {
            if (!editable || !onMovePlacements || !selectedPlacements.length) return;
            const moves = selectedPlacements.map((part) => ({
                key: `${part.rid}-${part.copyIndex}-${part.bin}`,
                xMm: part.xMm,
                yMm: part.yMm,
                angleDeg: rotatePlacementAngle(part.angleDeg, deltaDeg),
            }));
            onMovePlacements(moves);
        },
        [editable, onMovePlacements, selectedPlacements],
    );

    /** 零件键：与 out 渲染时用的 key 一致（rid + copyIndex + bin）*/
    const placementKeyOf = useCallback((rid: string, copyIndex: number, bin: number) => `${rid}-${copyIndex}-${bin}`, []);

    const onPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
        if ((event.button !== 0 && event.button !== 1) || gesture.current) return;
        const el = event.currentTarget;
        const world = toWorld(event.clientX, event.clientY);
        const hitEl = (event.target as Element).closest("[data-placement-key]");
        const hitKey = hitEl?.getAttribute("data-placement-key") ?? null;
        const hitRid = hitEl?.getAttribute("data-rid") ?? "";
        const additive = event.shiftKey;
        const wantsPan = event.button === 1 || (event.button === 0 && spaceHeldRef.current);

        /* 中键 / 空格+左键 → 平移；拖空白 → 框选（不必按 Ctrl）*/
        if (wantsPan) {
            gesture.current = {
                kind: "pan",
                pointer: event.pointerId,
                sx: event.clientX,
                sy: event.clientY,
                cx: camera.x,
                cy: camera.y,
                moved: 0,
            };
            setPanning(true);
            el.setPointerCapture(event.pointerId);
            return;
        }
        if (!hitKey) {
            gesture.current = { kind: "marquee", pointer: event.pointerId, sx: world[0], sy: world[1], moved: 0, additive };
            beginMarquee(world[0], world[1]);
            el.setPointerCapture(event.pointerId);
            return;
        }

        /* 点零件：Shift 追加/移除；否则若不在选中集合里就单选（已在集合里则保持，好一起拖） */
        clickItem(hitKey, additive, true);
        let keys = selected;
        if (additive) {
            keys = new Set(selected);
            if (keys.has(hitKey)) keys.delete(hitKey);
            else keys.add(hitKey);
        } else if (!selected.has(hitKey)) {
            keys = new Set([hitKey]);
        }
        gesture.current = {
            kind: "drag",
            pointer: event.pointerId,
            sx: world[0],
            sy: world[1],
            moved: 0,
            keys: [...keys],
            rid: hitRid,
            additive,
        };
        el.setPointerCapture(event.pointerId);
    };

    const onPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
        const g = gesture.current;
        if (!g) {
            const hitEl = (event.target as Element).closest("[data-placement-key]");
            setHoverId(hitEl?.getAttribute("data-placement-key") ?? null);
            return;
        }
        if (g.pointer !== event.pointerId) return;
        const world = toWorld(event.clientX, event.clientY);
        if (g.kind === "pan") {
            const el = svgRef.current;
            const rect = el?.getBoundingClientRect();
            if (!rect || !rect.width || !rect.height) return;
            g.moved = Math.max(g.moved, Math.hypot(event.clientX - g.sx, event.clientY - g.sy));
            const dxWorld = ((event.clientX - g.sx) / rect.width) * camera.w;
            const dyWorld = ((event.clientY - g.sy) / rect.height) * camera.h;
            setCamera((prev) => ({ ...prev, x: g.cx - dxWorld, y: g.cy - dyWorld }));
            return;
        }
        if (g.kind === "marquee") {
            g.moved = Math.max(g.moved, Math.hypot(world[0] - g.sx, world[1] - g.sy));
            moveMarquee(world[0], world[1]);
            return;
        }
        /* drag：位移按世界单位（y 取负，因为画布 y = -yMm）*/
        g.moved = Math.max(g.moved, Math.hypot(world[0] - g.sx, world[1] - g.sy));
        setDrag({ keys: g.keys, dx: world[0] - g.sx, dy: -(world[1] - g.sy) });
    };

    const onPointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
        const g = gesture.current;
        if (!g || g.pointer !== event.pointerId) return;
        const el = event.currentTarget;
        if (el.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId);
        gesture.current = null;

        if (g.kind === "pan") {
            setPanning(false);
            /* 空白"单击"（位移 <3px）→ 清空选中（标的 Workspace.tsx:306 同判据）*/
            if (g.moved < 3) clickBlank();
            return;
        }
        if (g.kind === "marquee") {
            if (g.moved < 3) {
                clickBlank();
                cancelMarquee();
                return;
            }
            /* 包围盒完全落在框内的零件（转过的件按当前角度算）*/
            const world = toWorld(event.clientX, event.clientY);
            const origin = selection.marqueeStart() ?? { x: g.sx, y: g.sy };
            const box = normalizeRect({ x0: origin.x, y0: origin.y, x1: world[0], y1: world[1] });
            const hits: string[] = [];
            for (const part of plan?.placements ?? []) {
                const shape = shapes.get(part.rid);
                if (!shape) continue;
                const inner = canvasAabbOf(shape.points, part.xMm, part.yMm, part.angleDeg);
                if (inner && rectContainsRect(box, inner)) hits.push(placementKeyOf(part.rid, part.copyIndex, part.bin));
            }
            /* threshold=0：位移已按手势判定通过；Shift 才追加，否则替换 */
            commitMarquee(hits, g.additive, 0);
            return;
        }
        /* 单击零件（没拖、没按 Shift）→ 联动高亮：核对表那一行、轮廓卡那条轮廓一起亮 */
        if (g.moved < 3 && !g.additive && g.rid) onPickPart?.(g.rid);
        /* drag：位移非零 → 回写坐标 */
        const d = drag;
        setDrag(null);
        if (!d || (!d.dx && !d.dy) || !onMovePlacements) return;
        const moves: { key: string; xMm: number; yMm: number }[] = [];
        const keySet = new Set(d.keys);
        for (const p of plan?.placements ?? []) {
            const key = placementKeyOf(p.rid, p.copyIndex, p.bin);
            if (!keySet.has(key)) continue;
            moves.push({ key, xMm: p.xMm + d.dx, yMm: p.yMm + d.dy });
        }
        if (moves.length) onMovePlacements(moves);
    };

    const onPointerCancel = () => {
        setPanning(false);
        gesture.current = null;
        cancelMarquee();
        setDrag(null);
    };


    /* ── 容器总览行要报的数（照 Workspace.tsx:433-451）── */
    const placed = plan?.placements.length ?? 0;
    const demand = (group?.parts ?? []).reduce((n, p) => n + (Number(p.qty) || 0) * Math.max(1, params.sets), 0);
    const wasteHatchId = `nest-waste-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const marginMm = Math.max(0, Number(params.margin) || 0);
    const unplaced = Math.max(0, Number(result?.unplaced ?? 0));
    const overflow = Math.max(0, Number(result?.containerOverflow ?? 0));
    const placedArea = (plan?.placements ?? []).reduce((n, p) => n + (areaByRid.get(p.rid) ?? 0), 0);
    const outlineArea = (outlinePolys ?? []).reduce((n, c) => n + netAreaOf(c.points), 0);
    const overviewText = outlinePolys
        ? [
              `${outlinePolys.length} outline${outlinePolys.length > 1 ? "s" : ""}`,
              demand > 0 ? `${placed} / ${demand} 件已排` : "",
              unplaced > 0 ? `⚠ ${unplaced} 件未排` : "",
              overflow > 0 ? `⚠ ${overflow} 件落在轮廓外` : "",
              `${(placedArea / 1e6).toFixed(2)} / ${(outlineArea / 1e6).toFixed(2)} m²`,
              (() => {
                  /*
                   * 总览行利用率 = **官方优先，兜底 pa/oa**（Workspace.tsx:448-450 逐行）：
                   *   `(result?.nestSummary && utilization > 0) ? toFixed(2)
                   *      : (oa > 0 ? (pa/oa*100).toFixed(1) : '')`
                   * ⚠ 兜底**不是** metrics.utilizationOf 那条（totalArea ÷ 宽×已排长）——
                   *   那是面板指标口径（App.tsx:868-872）。两者分母语义不同：
                   *     面板 = 需求面积 ÷ 已用板面积；总览行 = **已排实例面积 ÷ 轮廓总面积**。
                   */
                  const official = Number(result?.nestSummary?.utilization) || 0;
                  if (official > 0) return `利用率 ${official.toFixed(2)}%`;
                  return outlineArea > 0 ? `利用率 ${((placedArea / outlineArea) * 100).toFixed(1)}%` : "";
              })(),
          ]
              .filter(Boolean)
              .join(" · ")
        : "";


    useEffect(() => {
        const isTyping = (target: EventTarget | null) =>
            !!(target as Element | null)?.closest?.('textarea, select, [contenteditable="true"], input:not([type="checkbox"]):not([type="button"])');
        const onKeyDown = (event: KeyboardEvent) => {
            if (isTyping(event.target)) return;
            const inside = !!stageRef.current?.contains(event.target as Node);
            if (!stageHot && !inside) return;
            if (event.code === "Space") {
                event.preventDefault();
                spaceHeldRef.current = true;
                return;
            }
            if (event.key === "Escape") {
                event.preventDefault();
                if (selected.size) {
                    setSelected(new Set());
                    setHoverId(null);
                }
                return;
            }
            if (event.key === "Delete" || event.key === "Backspace") {
                event.preventDefault();
                if (selected.size) setSelected(new Set());
                return;
            }
            if (!event.ctrlKey && !event.metaKey && !event.altKey && (event.key === "r" || event.key === "R")) {
                event.preventDefault();
                rotateSelected(event.shiftKey ? -90 : 90);
            }
        };
        const onKeyUp = (event: KeyboardEvent) => {
            if (event.code === "Space") spaceHeldRef.current = false;
        };
        window.addEventListener("keydown", onKeyDown);
        window.addEventListener("keyup", onKeyUp);
        window.addEventListener("blur", () => {
            spaceHeldRef.current = false;
        });
        return () => {
            window.removeEventListener("keydown", onKeyDown);
            window.removeEventListener("keyup", onKeyUp);
        };
    }, [stageHot, selected, rotateSelected, setSelected, setHoverId]);

    useLayoutEffect(() => {
        const svg = svgRef.current;
        if (!svg || !selectedPlacements.length) {
            setChromeStyle(undefined);
            return;
        }
        const ctm = svg.getScreenCTM();
        const wrap = svg.parentElement;
        if (!ctm || !wrap) {
            setChromeStyle(undefined);
            return;
        }
        const origin = wrap.getBoundingClientRect();
        const mapPt = (x: number, y: number) => {
            const pt = svg.createSVGPoint();
            pt.x = x;
            pt.y = y;
            const out = pt.matrixTransform(ctm);
            return { x: out.x - origin.left, y: out.y - origin.top };
        };
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const part of selectedPlacements) {
            const shape = shapes.get(part.rid);
            if (!shape) continue;
            const key = `${part.rid}-${part.copyIndex}-${part.bin}`;
            const ix = drag && drag.keys.includes(key) ? drag.dx : 0;
            const iy = drag && drag.keys.includes(key) ? drag.dy : 0;
            const box = canvasAabbOf(shape.points, part.xMm + ix, part.yMm + iy, part.angleDeg);
            if (!box) continue;
            for (const [x, y] of [
                [box.x, box.y],
                [box.x + box.w, box.y],
                [box.x + box.w, box.y + box.h],
                [box.x, box.y + box.h],
            ] as const) {
                const mapped = mapPt(x, y);
                minX = Math.min(minX, mapped.x);
                minY = Math.min(minY, mapped.y);
                maxX = Math.max(maxX, mapped.x);
                maxY = Math.max(maxY, mapped.y);
            }
        }
        if (!Number.isFinite(minX)) {
            setChromeStyle(undefined);
            return;
        }
        const mid = (minX + maxX) / 2;
        const above = minY >= 36;
        setChromeStyle({
            left: mid,
            top: above ? minY : maxY,
            transform: above ? "translate(-50%, calc(-100% - 8px))" : "translate(-50%, 8px)",
        });
    }, [selectedPlacements, shapes, drag, camera]);

    const stageHint = plan?.isLive
        ? overlaps?.length
            ? "实时搜索中 · 重叠区域已标红"
            : "实时搜索中 · 过程快照（暂无重叠）"
        : result
          ? overlaps?.length
              ? selected.size
                  ? `已选 ${selected.size} 件 · 重叠已标红 · R 旋转`
                  : "重叠区域已标红 · 拖空白框选"
              : selected.size
                ? `已选 ${selected.size} 件 · 拖动微调 · R 旋转当前件`
                : "单击选中 · 拖空白框选 · 空格或中键平移"
          : "准备排样…";

    const contextChrome = (() => {
        if (!selectedPlacements.length || !chromeStyle) return null;
        const orients = selectedPlacements
            .map((part) => partActions?.orientationOf(part.rid) ?? null)
            .filter((item): item is { key: string } & BusinessLayoutPartOverride => !!item);
        const keys = [...new Set(orients.map((item) => item.key))];
        const rotValues = new Set(orients.map((item) => item.rotations ?? ""));
        const rotValue = rotValues.size === 1 ? ([...rotValues][0] ?? "") : "";
        const allMirror = orients.length > 0 && orients.every((item) => !!item.mirror);
        const mixedRot = rotValues.size > 1;
        const primaryRid = selectedPlacements[0]?.rid;
        return (
            <div className="contour-preview-chrome" style={chromeStyle}>
                <StageContextBar
                    extras={
                        keys.length ? (
                            <>
                                <select
                                    className={`layout-part-orient${rotValue ? " is-set" : ""}`}
                                    value={rotValue}
                                    disabled={!editable || !partActions}
                                    title="下次排版时这件允许怎么转（空 = 跟卡片；改了会标已过期）。与按 R 转当前件不是同一件事。"
                                    onPointerDown={(event) => event.stopPropagation()}
                                    onChange={(event) => {
                                        const rotations = (event.target.value || undefined) as BusinessLayoutRotation | undefined;
                                        for (const key of keys) partActions?.onSetOrientation(key, { rotations });
                                    }}
                                    {...V}
                                >
                                    <option value="">{mixedRot ? "朝向不同（选一档统一）" : "转·跟卡片"}</option>
                                    <option value="free">自由</option>
                                    <option value="quarter">90°</option>
                                    <option value="half">180°</option>
                                    <option value="none">不转</option>
                                </select>
                                <button
                                    type="button"
                                    className={`layout-part-mirror${allMirror ? " on" : ""}`}
                                    aria-pressed={allMirror}
                                    disabled={!editable || !partActions}
                                    title={allMirror ? "已镜像排（再点取消，下次排才生效）" : "镜像后再排（左右翻，下次排才生效）"}
                                    onPointerDown={(event) => event.stopPropagation()}
                                    onClick={() => {
                                        for (const key of keys) partActions?.onSetOrientation(key, { mirror: !allMirror });
                                    }}
                                    {...V}
                                >
                                    ⇋
                                </button>
                            </>
                        ) : null
                    }
                    actions={[
                        {
                            id: "locate",
                            label: "定位",
                            title: "定位到列表这一行",
                            disabled: !primaryRid || !partActions,
                            onClick: () => primaryRid && partActions?.onLocatePart(primaryRid),
                        },
                        {
                            id: "rotate",
                            label: "旋转90°",
                            title: "旋转当前件 90°（R）。只改这一版的角度，不影响列表里的下次排版朝向。",
                            disabled: !editable,
                            onClick: () => rotateSelected(90),
                        },
                    ]}
                />
            </div>
        );
    })();

    /*
     * ★空态在这里早退（位置必须在**所有 hooks 之后**）。
     *   原来这个 return 写在 L276（8 个 hooks 之前），于是"有数据跑 16 个 hooks、
     *   没数据只跑 8 个"，React 抛 `Rendered fewer hooks than expected` → 整页白屏。
     *   挪到这里后：无论有没有数据，hooks 都是同样 16 个，只有 JSX 分支不同 ——
     *   这才是 React 要求的写法（LayoutNode 等其它卡一直就是这么做的）。
     */
    if (!plan && !loose) {
        return (
            <div className="layout-stage" {...V}>
                <StageToolbar title="排版" hint={emptyText} zoom={zoomHandlersFromCamera(camera, zoomAt, fitView)}>
                    <div className="layout-canvas-empty" {...V}>
                        {emptyText}
                    </div>
                </StageToolbar>
            </div>
        );
    }

    return (
        <div
            className="layout-stage"
            ref={stageRef}
            tabIndex={0}
            onPointerEnter={() => setStageHot(true)}
            onPointerLeave={() => {
                setStageHot(false);
                setHoverId(null);
            }}
            {...V}
        >
            <StageToolbar
                title="排版"
                hint={stageHint}
                shortcuts={
                    "单击零件选中 · Shift 加选或取消 · 拖空白框选 · 拖动零件微调位置 · R 旋转当前件 90°（Shift+R 反向） · 空格或中键平移 · 滚轮绕光标缩放 · Esc 取消选中"
                }
                zoom={zoomHandlersFromCamera(camera, zoomAt, fitView)}
            >
            <svg
                ref={svgRef}
                className="layout-stage-svg"
                viewBox={`${camera.x} ${camera.y} ${camera.w} ${camera.h}`}
                preserveAspectRatio="xMidYMid meet"
                style={{ touchAction: "none", cursor: panning ? "grabbing" : "default" }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerCancel}
                {...V}
            >
                <defs>
                    <pattern id={wasteHatchId} patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
                        <rect width="6" height="6" fill="var(--surface-subtle)" />
                        <path d="M0 0 V6" stroke="var(--line)" strokeWidth="1" />
                    </pattern>
                </defs>
                {/* ══════ 材料 / 容器（照 Workspace.tsx:361-399）══════ */}
                {outlinePolys ? (
                    /* 不规则轮廓：中性描边 = **轮廓本身**（y 取负）；不画余料、不画已排长度虚线 */
                    <g {...V}>
                        {outlinePolys.map((c, i) => (
                            <path
                                key={`outline-${i}`}
                                className="nest-hide"
                                d={outlinePathOf(c.points)}
                                transform={sheetOffsets?.[i] ? `translate(${sheetOffsets[i]} 0)` : undefined}
                                strokeLinejoin="round"
                                vectorEffect="non-scaling-stroke"
                                {...V}
                            />
                        ))}
                    </g>
                ) : (
                    <>
                        {/* 余料灰区（Workspace.tsx:377）：从已排长度到板尾，淡灰 */}
                        {plan?.plates.map((plate, i) => {
                            /* ★ 2026-11-27 余料区从零件真实右缘起（与虚线同一个数）*/
                            const u = plan.partsRight[i] ?? 0;
                            if (u <= 0 || u >= plate.w) return null;
                            return (
                                <rect
                                    key={`waste-${plate.index}`}
                                    className="nest-waste"
                                    x={plate.x + u}
                                    y={-plate.h}
                                    width={plate.w - u}
                                    height={plate.h}
                                    fill={`url(#${wasteHatchId})`}
                                    pointerEvents="none"
                                    {...V}
                                />
                            );
                        })}
                        {/* 板框：中性容器描边（GB-17）。留边 > 0 时画虚线内框。 */}
                        {plan?.plates.map((plate) => (
                            <g key={`plate-${plate.index}`} {...V}>
                                <rect
                                    className="nest-sheet"
                                    x={plate.x}
                                    y={-plate.h}
                                    width={plate.w}
                                    height={plate.h}
                                    vectorEffect="non-scaling-stroke"
                                    {...V}
                                />
                                {marginMm > 0 && plate.w > 2 * marginMm && plate.h > 2 * marginMm ? (
                                    <rect
                                        className="nest-margin"
                                        x={plate.x + marginMm}
                                        y={-plate.h + marginMm}
                                        width={plate.w - 2 * marginMm}
                                        height={plate.h - 2 * marginMm}
                                        pointerEvents="none"
                                        vectorEffect="non-scaling-stroke"
                                        {...V}
                                    />
                                ) : null}
                            </g>
                        ))}
                        {/* 已排长度虚线（Workspace.tsx:382/398）：dash 8 6、宽 2、透明度 .35，上下探出 */}
                        {plan?.plates.map((plate, i) => {
                            /* ★ 2026-11-27 虚线 = 当前帧零件的真实最右缘（用户定：卡在已排零件最右边）*/
                            const u = plan.partsRight[i] ?? 0;
                            if (u <= 0) return null;
                            return (
                                <line
                                    key={`used-${plate.index}`}
                                    className="nest-used"
                                    x1={plate.x + u}
                                    x2={plate.x + u}
                                    y1={-plate.h - fpx}
                                    y2={fpx}
                                    pointerEvents="none"
                                    {...V}
                                />
                            );
                        })}
                    </>
                )}

                {/* ══════ 文字（照 Workspace.tsx:417-520）══════ */}
                {outlinePolys ? (
                    <>
                        {/* ① 总览行：所有轮廓**最上方**（比逐张再高一行），绝不压轮廓（:439）*/}
                        <text
                            x={0}
                            y={-plateH - fpx * 1.15}
                            fontSize={fpx}
                            fill="var(--ink-faint)"
                            pointerEvents="none"
                            {...V}
                        >
                            {overviewText}
                        </text>
                        {/* ② 逐张标注（:456-492）：放各自轮廓正上方；
                              字号按**该张轮廓宽度**收缩，防两行叠字（:483-488）*/}
                        {plan?.stats
                            ? outlinePolys.map((_c, i) => {
                                  const w0 = Number(sheetOffsets?.[i]) || 0;
                                  const h = cBoxes?.[i]?.h || plateH;
                                  /*
                                   * 长度口径与板上方标题一致（上方 used 已改为官方 nestLengthMm 优先）。
                                   * ★ 2026-11-14：不再传 `stripWidth` 当 override —— 板材模式下它是
                                   *   **板长**而不是已排长度（实测零件从 1 件加到 8 件它恒为板长），
                                   *   传进去会压掉官方 nestLengthMm 的优先级，正是左上角与官方对不上的来路。
                                   *   交给 nestLabelOf 自己按官方顺序取：nestLengthMm → usedMm。
                                   */
                                  const text = nestLabelOf(plan.stats?.[i], i);
                                  /* em 宽度估算：中日韩≈1 字宽，其余≈0.55（:483 原文口径）*/
                                  const emWidth = [...text].reduce(
                                      (a, ch) => a + (ch.charCodeAt(0) >= 0x2e80 ? 1 : 0.55),
                                      0,
                                  );
                                  const slotW = Number(cWidths?.[i]) || 0;
                                  const baseFont = fpx * 0.82;
                                  const fitFont =
                                      slotW > 0 ? Math.min(baseFont, (slotW - 4) / Math.max(1, emWidth)) : baseFont;
                                  return (
                                      <text
                                          key={`nest-${i}`}
                                          x={w0 + 2}
                                          y={-h - fpx * 0.25}
                                          fontSize={Math.max(fpx * 0.28, fitFont)}
                                          fill="var(--ink-faint)"
                                          opacity={0.85}
                                          pointerEvents="none"
                                          {...V}
                                      >
                                          {text}
                                      </text>
                                  );
                              })
                            : null}
                    </>
                ) : (
                    <>
                        {/* 板材/条带 总览行（:498-502 / :520）*/}
                        {plan && (
                            <text
                                x={0}
                                y={-plateH - fpx * 1.45}
                                fontSize={fpx}
                                fill="var(--ink-faint)"
                                pointerEvents="none"
                                {...V}
                            >
                                {plateHeaderOf(
                                    plan.plates[0]?.w ?? 0,
                                    plan.plates[0]?.h ?? 0,
                                    plan.used,
                                    /* 条带与否看**数据层给的 plan.mode**（不是板数、也不是在渲染层重判 params）*/
                                    plan.mode === "strip",
                                )}
                            </text>
                        )}
                        {/* 逐张 Nest 标注（:506-518）*/}
                        {plan && plan.stats
                            ? plan.plates.map((plate, i) => (
                                  <text
                                      key={`nest-${i}`}
                                      x={plate.x + 2}
                                      y={-plate.h - fpx * 0.42}
                                      fontSize={fpx * 0.82}
                                      fill="var(--ink-faint)"
                                      opacity={0.85}
                                      pointerEvents="none"
                                      {...V}
                                  >
                                      {nestLabelOf(plan.stats?.[i], i)}
                                  </text>
                              ))
                            : null}
                    </>
                )}

                {/* 已排 / 排中：零件（照 Workspace.tsx:205 的变换）*/}
                {plan?.placements.map((p) => {
                    const shape = shapes.get(p.rid);
                    if (!shape) return null;
                    /**
                     * ★ 2026-12-19 已排结果是否画洞按 plan.showHoles 判（见上方 plan 的注释），不是改 shapes 本身——
                     *   shapes 同时也给“未排铺开”用，那里展示的是零件本身的形状，不涉及哪次排版、必须照常带孔。
                     *   shape.w/h/points（外轮廓包围盒/点集）不受影响——孔不改外轮廓范围，只重算 d（路径字符串）。
                     */
                    const d = plan?.showHoles ? shape.d : shape.outerD;
                    const key = placementKeyOf(p.rid, p.copyIndex, p.bin);
                    const active = selected.has(key);
                    /* 拖动中的位移只作用在**本次拖的零件**上 */
                    const ix = drag && drag.keys.includes(key) ? drag.dx : 0;
                    const iy = drag && drag.keys.includes(key) ? drag.dy : 0;
                    /* 有选中时其余零件淡化（Workspace.tsx:204 opacity），一眼看出改动对象 */
                    const faded = selected.size > 0 && !active;
                    const linked = !!linkedRids?.has(p.rid);
                    return (
                        <g
                            key={key}
                            data-placement-key={key}
                            data-rid={p.rid}
                            opacity={faded ? 0.5 : 1}
                            transform={`translate(${p.xMm + ix} ${-(p.yMm + iy)}) rotate(${-p.angleDeg}) scale(1 -1)`}
                        >
                            <path
                                className={["nest-part", active ? "is-selected" : "", !active && hoverId === key ? "is-hover" : "", linked ? "is-linked" : ""].filter(Boolean).join(" ")}
                                d={d}
                                fillRule="evenodd"
                                vectorEffect="non-scaling-stroke"
                                pointerEvents="all"
                                {...V}
                            />
                            {/* 选中件画虚线包围盒（Workspace.tsx:212-213 同款）*/}
                            {active ? (
                                <rect
                                    className="nest-selection"
                                    x={0}
                                    y={0}
                                    width={shape.w}
                                    height={shape.h}
                                    pointerEvents="none"
                                    vectorEffect="non-scaling-stroke"
                                    {...V}
                                />
                            ) : null}
                        </g>
                    );
                })}

                {/* 框选矩形：accent 填充 .12 + 虚线边（Workspace.tsx:529 同款）*/}
                {marquee ? (
                    <rect
                        className="nest-marquee"
                        data-selection-marquee=""
                        x={Math.min(marquee.x0, marquee.x1)}
                        y={Math.min(marquee.y0, marquee.y1)}
                        width={Math.abs(marquee.x1 - marquee.x0)}
                        height={Math.abs(marquee.y1 - marquee.y0)}
                        pointerEvents="none"
                        vectorEffect="non-scaling-stroke"
                        {...V}
                    />
                ) : null}

                {/*
                 * live 帧的重叠红区（照 Workspace.tsx:536 逐属性）：
                 *   外层套 scale(1,-1) —— overlaps 是 **y 向上**的世界坐标（geometry/live.ts 口径），
                 *   画布是 y 向下，所以整组翻转；不套 translate，坐标本身已是画布世界值。
                 *   pointerEvents=none：红区不吃鼠标，别挡住点选零件。
                 */}
                {overlaps?.length ? (
                    <g transform="scale(1 -1)" pointerEvents="none" aria-label="重叠区域" {...V}>
                        {overlaps.map((rings, i) => (
                            <path
                                key={`ov-${i}`}
                                className="nest-overlap"
                                data-overlap="true"
                                d={ringsPathData(rings)}
                                fillRule="evenodd"
                                vectorEffect="non-scaling-stroke"
                                {...V}
                            />
                        ))}
                    </g>
                ) : null}

                {/* 未排：铺开（同样每个零件自带翻转，保证形状不变形）*/}
                {loose?.items.map((it) => (
                    <g key={it.key} transform={`translate(${it.x} ${-it.y}) scale(1 -1)`}>
                        <path
                            className="nest-part"
                            d={it.d}
                            fillRule="evenodd"
                            vectorEffect="non-scaling-stroke"
                            {...V}
                        />
                    </g>
                ))}
            </svg>
            {contextChrome}
            </StageToolbar>
        </div>
    );
}
