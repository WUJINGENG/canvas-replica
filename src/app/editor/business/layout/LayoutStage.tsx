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
 *   不规则轮廓：绿框 = **轮廓本身**（`<path>`，y 取负）；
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
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { V } from "@/shared/scopes";
import type { BusinessLayoutParams, BusinessLayoutResult, BusinessLayoutContainer } from "../types";
import type { LayoutGroup, LayoutPart } from "../flow/queries";
import type { NestingPlacementOut, NestingPlateBox, NestingPreview } from "./types";
import {
    SHEET_GAP_MM,
    normalizePolygonToOrigin,
    outlinePathOf,
    platesUsedMm,
    viewportOf,
} from "./virtualStrip";
import { markLastSheet, nestLabelOf, netAreaOf, plateHeaderOf } from "./metrics";

/** viewBox 内边距（mm）*/
const PAD_MM = 12;
/** 未排态零件铺开间距（mm）*/
const LOOSE_GAP_MM = 30;

type LocalShape = { d: string; w: number; h: number };

/** 一条轮廓 → 归零的 SVG 路径（后端排样时把轮廓归一化到原点，画的时候也要同口径）*/
function localShapeOf(points: ReadonlyArray<readonly [number, number]>): LocalShape | null {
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
    let d = "";
    for (const [x, y] of points) {
        d += (d ? "L" : "M") + (x - minX).toFixed(2) + "," + (y - minY).toFixed(2);
    }
    return { d: `${d}Z`, w: maxX - minX, h: maxY - minY };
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

/** 从落库结果还原板框（板材 N 个 / 条带 1 个 / 容器 N 个）*/
function platesOfResult(result: BusinessLayoutResult, params: BusinessLayoutParams): NestingPlateBox[] {
    const L = Number(result.costproPlateL) || Number(params.binLength) || 1;
    const H = Number(result.costproPlateW) || Number(params.binWidth) || 1;
    const gap = Number(result.costproGap) || 0;
    const n = Math.max(1, Number(result.costproSheets) || 1);
    /* 条带模式：costproGap=0 且给了 stripLength → 只 1 个框，宽 = 材料长度 */
    if (gap <= 0 && result.costproStripLength) {
        return [{ index: 0, x: 0, w: Math.max(1, result.costproStripLength), h: H }];
    }
    /*
     * 不规则容器：每张皮**自己的**外接框 + **官方 X 起点**（costproSheetOffsets）。
     * 这与 worker 的 buildVirtualStrip 用同一套 offsets，所以轮廓/零件永远对齐
     * （Workspace.tsx:342-347 原文警告：用不同 offsets 会"零件画在 A 皮、统计写 B 皮"）。
     * 拿不到 → 退回统一板尺寸（单容器时等价）。
     */
    const cs = result.costproContainers;
    if (cs && cs.length) {
        const offs = result.costproSheetOffsets;
        let cursor = 0;
        return cs.map((box, i) => {
            const w = Math.max(1, Number(box?.w) || L);
            const h = Math.max(1, Number(box?.h) || H);
            const x = Array.isArray(offs) && Number.isFinite(Number(offs[i])) ? Number(offs[i]) : cursor;
            cursor += w + gap;
            return { index: i, x, w, h };
        });
    }
    /* 矩形板：同样以落库的 X 起点为准（与零件同一套）；旧结果没有 → 等宽并排 */
    const offs = result.costproSheetOffsets;
    const useOffs = Array.isArray(offs) && offs.length === n && offs.every((v) => Number.isFinite(Number(v)));
    return Array.from({ length: n }, (_, i) => ({ index: i, x: useOffs ? Number(offs![i]) : i * (L + gap), w: L, h: H }));
}

export function LayoutStage({
    group,
    params,
    result,
    preview,
    emptyText,
    containers,
    onMovePlacements,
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
     * 拖拽微调后的回写（人工移动已排零件）。
     * 只回写**坐标**，不动角度/尺寸 —— 排样结果里只有位置是可以人工微调的，
     * 改尺寸/角度会破坏"这版是引擎算出来的"这个前提（缩放手柄因此暂不做）。
     */
    onMovePlacements?: (moves: { key: string; xMm: number; yMm: number }[]) => void;
}) {
    /** 零件几何索引：rid → 归零轮廓 */
    const shapes = useMemo(() => {
        const map = new Map<string, LocalShape>();
        for (const p of group?.parts ?? []) {
            if (!p.points || p.points.length < 3) continue;
            const shape = localShapeOf(p.points);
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
        /* isLast 统一按 lastSheetOf 判（与牛皮用量同一判据），标题只消费结论 */
        const stats = markLastSheet(preview?.stats ?? result?.costproPlates ?? null);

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
        const fallbackUsed = platesUsedMm(placements, plates);
        const used = plates.map((_, i) => {
            const sameAsUsage = Number(stats?.[i]?.usedMm) || 0;
            if (sameAsUsage > 0) return sameAsUsage;
            const official = Number(stats?.[i]?.nestLengthMm) || 0;
            return official > 0 ? official : (fallbackUsed[i] ?? 0);
        });

        /* live 帧的重叠区域（candidate/最终结果不带 → null，呈现层据此不画红区、文案也不谎称标红）*/
        /*
         * 模式由**数据层带过来**（`place.ts:126/354` 都会写 mode），渲染层只消费、不自行判定。
         * ★ 2026-11-14：plan 原来没带 mode，于是条带/板材只能靠"板数==1"猜（错的）。
         *   补在源头而不是在渲染处再算一遍 —— 同一件事不允许两处判定。
         */
        const planMode = (preview?.mode ?? (result as { mode?: string } | null | undefined)?.mode ?? "sheets") as
            | "sheets"
            | "strip";

        return { mode: planMode, placements, plates, used, stats, isLive: !!preview, overlaps: preview?.overlaps ?? null };
    }, [preview, result, params]);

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

    /* ══════ 交互（P1）：相机 / 选中 / 框选 / 拖拽 ══════
       手势模型照 Workspace.tsx:233-314：
         · 滚轮默认**平移**（不是缩放）；Ctrl/⌘/Alt + 滚轮才缩放，且以光标为锚点
         · 空白拖 = 平移；Ctrl/⌘ + 拖 = 框选；空白**单击**（位移<3px）= 清空选中
         · 零件单击 = 单选；Shift + 单击 = 追加/移除；拖零件 = 位移（多选一起动）
       ⚠ 相机用**世界坐标 viewBox**（不是 scale），与标的一致：缩放=改 w/h，平移=改 x/y。*/
    const svgRef = useRef<SVGSVGElement | null>(null);
    const [camera, setCamera] = useState(vp);
    const [selected, setSelected] = useState<Set<string>>(() => new Set());
    const [marquee, setMarquee] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
    const [drag, setDrag] = useState<{ keys: string[]; dx: number; dy: number } | null>(null);
    /* 平移中光标：必须是 state —— 原先读 gesture.current（ref）不会触发重渲染，
       "grabbing" 光标永远不出现（自查发现的第二处假生效）。*/
    const [panning, setPanning] = useState(false);
    const gesture = useRef<
        | { kind: "pan"; pointer: number; sx: number; sy: number; cx: number; cy: number; moved: number }
        | { kind: "marquee"; pointer: number; sx: number; sy: number; moved: number }
        | { kind: "drag"; pointer: number; sx: number; sy: number; moved: number; keys: string[] }
        | null
    >(null);

    /**
     * 相机复位判据 = **结果身份**（result.at：新一次排样落库的时间戳），
     * ⚠ 不能挂 vp 的数值：vp 由 contentW/contentH 撑出来（含零件外接范围），
     *   挂它会导致「用户把零件往右拖 → 内容变宽 → vp 变 → 视角被强制复位、选中被清空」，
     *   表现就是"一拖就跳回原位"（自查发现，2026-11-10）。
     * live 帧同样不自动复位：用户可能正放大盯着过程，内容长出来交给「适应窗口」按钮。
     */
    const resultStamp = result?.at ?? 0;
    const vpRef = useRef(vp);
    vpRef.current = vp;
    useEffect(() => {
        setCamera(vpRef.current);
        setSelected(new Set());
        setMarquee(null);
        setDrag(null);
        gesture.current = null;
    }, [resultStamp]);

    /** 屏幕坐标 → 世界坐标（走 CTM，自动吃掉 preserveAspectRatio 的留白 —— 标的同法）*/
    const toWorld = useCallback((clientX: number, clientY: number): [number, number] => {
        const el = svgRef.current;
        const ctm = el?.getScreenCTM();
        if (!el || !ctm) return [0, 0];
        const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
        return [p.x, p.y];
    }, []);

    /** 缩放（锚点 = 光标）：只改 w/h + 反向平移，保持锚点不动 */
    const zoomAt = useCallback((factor: number, at: [number, number]) => {
        setCamera((prev) => {
            const next = { ...prev, w: prev.w * factor, h: prev.h * factor };
            if (next.w < 1 || next.w > 1e8) return prev;
            const fx = (at[0] - prev.x) / prev.w;
            const fy = (at[1] - prev.y) / prev.h;
            next.x = prev.x + fx * prev.w * (1 - factor);
            next.y = prev.y + fy * prev.h * (1 - factor);
            return next;
        });
    }, []);

    /* 滚轮：React 的 onWheel 是 passive，preventDefault 会告警 → 用原生监听（标的一致）*/
    useEffect(() => {
        const el = svgRef.current;
        if (!el) return;
        const onWheel = (event: WheelEvent) => {
            event.preventDefault();
            let dx = event.deltaX;
            let dy = event.deltaY;
            if (event.deltaMode === 1) { dx *= 40; dy *= 40; }
            else if (event.deltaMode === 2) { dx *= 800; dy *= 800; }
            const mod = event.metaKey || event.ctrlKey || event.altKey;
            const at = toWorld(event.clientX, event.clientY);
            if (mod) {
                /* 目标站系数：raw = min(2.5, 1 + |−0.0057 × (dy+dx)|)；delta>0 缩小 */
                const total = dy + dx;
                const raw = Math.min(2.5, 1 + Math.abs(-0.0057 * total));
                zoomAt(total > 0 ? raw : 1 / raw, at);
                return;
            }
            if (/Win/i.test(navigator.platform) && event.shiftKey) { dx = dy; dy = 0; }
            if (!dx && !dy) return;
            /* 屏幕像素 → 世界单位（CTM 差值，标的一致）*/
            const from = toWorld(0, 0);
            const to = toWorld(dx, dy);
            const wx = to[0] - from[0];
            const wy = to[1] - from[1];
            setCamera((prev) => ({ ...prev, x: prev.x - wx, y: prev.y - wy }));
        };
        el.addEventListener("wheel", onWheel, { passive: false });
        return () => el.removeEventListener("wheel", onWheel);
    }, [toWorld, zoomAt]);

    /** 零件键：与 out 渲染时用的 key 一致（rid + copyIndex + bin）*/
    const placementKeyOf = useCallback((rid: string, copyIndex: number, bin: number) => `${rid}-${copyIndex}-${bin}`, []);

    const onPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
        if ((event.button !== 0 && event.button !== 1) || gesture.current) return;
        const el = event.currentTarget;
        const world = toWorld(event.clientX, event.clientY);
        const hitEl = (event.target as Element).closest("[data-placement-key]");
        const hitKey = hitEl?.getAttribute("data-placement-key") ?? null;
        const additive = event.shiftKey;

        /* 中键 / 空白 → 平移；Ctrl/⌘ + 空白 → 框选 */
        if (event.button === 1 || (!hitKey && !(event.metaKey || event.ctrlKey))) {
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
        if (!hitKey && (event.metaKey || event.ctrlKey)) {
            gesture.current = { kind: "marquee", pointer: event.pointerId, sx: world[0], sy: world[1], moved: 0 };
            setMarquee({ x0: world[0], y0: world[1], x1: world[0], y1: world[1] });
            el.setPointerCapture(event.pointerId);
            return;
        }
        if (!hitKey) return;

        /* 点零件：Shift 追加/移除；否则若不在选中集合里就单选 */
        let keys = selected;
        if (additive) {
            keys = new Set(selected);
            if (keys.has(hitKey)) keys.delete(hitKey);
            else keys.add(hitKey);
            setSelected(keys);
        } else if (!selected.has(hitKey)) {
            keys = new Set([hitKey]);
            setSelected(keys);
        }
        gesture.current = {
            kind: "drag",
            pointer: event.pointerId,
            sx: world[0],
            sy: world[1],
            moved: 0,
            keys: [...keys],
        };
        el.setPointerCapture(event.pointerId);
    };

    const onPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
        const g = gesture.current;
        if (!g || g.pointer !== event.pointerId) return;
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
            setMarquee({ x0: g.sx, y0: g.sy, x1: world[0], y1: world[1] });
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
            if (g.moved < 3) setSelected(new Set());
            return;
        }
        if (g.kind === "marquee") {
            const m = marquee;
            setMarquee(null);
            if (!m) return;
            if (g.moved < 3) { setSelected(new Set()); return; }
            /* 完全落在框内的零件 → 加入选中（Workgspace.tsx:298 的包含判据）*/
            const x0 = Math.min(m.x0, m.x1);
            const x1 = Math.max(m.x0, m.x1);
            const y0 = Math.min(m.y0, m.y1);
            const y1 = Math.max(m.y0, m.y1);
            const next = new Set(selected);
            for (const p of plan?.placements ?? []) {
                const shape = shapes.get(p.rid);
                if (!shape) continue;
                const px = p.xMm;
                const py = -p.yMm - shape.h;
                if (px >= x0 && px + shape.w <= x1 && py >= y0 && py + shape.h <= y1) {
                    next.add(placementKeyOf(p.rid, p.copyIndex, p.bin));
                }
            }
            setSelected(next);
            return;
        }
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
        setMarquee(null);
        setDrag(null);
    };

    /** 适应窗口：回到 viewportOf 的结果 */
    const fitView = useCallback(() => setCamera(vp), [vp]);

    /* ── 容器总览行要报的数（照 Workspace.tsx:433-451）── */
    const placed = plan?.placements.length ?? 0;
    const demand = (group?.parts ?? []).reduce((n, p) => n + (Number(p.qty) || 0) * Math.max(1, params.sets), 0);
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
                <div className="layout-canvas-empty" {...V}>
                    {emptyText}
                </div>
            </div>
        );
    }

    return (
        <div className="layout-stage" {...V}>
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
                {/* ══════ 材料 / 容器（照 Workspace.tsx:361-399）══════ */}
                {outlinePolys ? (
                    /* 不规则轮廓：绿框 = **轮廓本身**（y 取负）；不画余料、不画已排长度虚线 */
                    <g {...V}>
                        {outlinePolys.map((c, i) => (
                            <path
                                key={`outline-${i}`}
                                d={outlinePathOf(c.points)}
                                transform={sheetOffsets?.[i] ? `translate(${sheetOffsets[i]} 0)` : undefined}
                                fill="none"
                                stroke="var(--accent)"
                                strokeWidth={1.5}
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
                            const u = plan.used[i] ?? 0;
                            if (u <= 0 || u >= plate.w) return null;
                            return (
                                <rect
                                    key={`waste-${plate.index}`}
                                    x={plate.x + u}
                                    y={-plate.h}
                                    width={plate.w - u}
                                    height={plate.h}
                                    fill="var(--ink-faint)"
                                    opacity={0.1}
                                    pointerEvents="none"
                                    {...V}
                                />
                            );
                        })}
                        {/* 板框（Workspace.tsx:379）：**实线**主题色。
                            ⚠ 只有"已排长度"那条竖线才是虚线（:382/:398）。*/}
                        {plan?.plates.map((plate) => (
                            <rect
                                key={`plate-${plate.index}`}
                                x={plate.x}
                                y={-plate.h}
                                width={plate.w}
                                height={plate.h}
                                fill="none"
                                stroke="var(--accent)"
                                strokeWidth={1.5}
                                vectorEffect="non-scaling-stroke"
                                {...V}
                            />
                        ))}
                        {/* 已排长度虚线（Workspace.tsx:382/398）：dash 8 6、宽 2、透明度 .35，上下探出 */}
                        {plan?.plates.map((plate, i) => {
                            const u = plan.used[i] ?? 0;
                            if (u <= 0) return null;
                            return (
                                <line
                                    key={`used-${plate.index}`}
                                    x1={plate.x + u}
                                    x2={plate.x + u}
                                    y1={-plate.h - fpx}
                                    y2={fpx}
                                    stroke="var(--accent)"
                                    strokeWidth={2}
                                    strokeDasharray="8 6"
                                    opacity={0.35}
                                    vectorEffect="non-scaling-stroke"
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
                    const key = placementKeyOf(p.rid, p.copyIndex, p.bin);
                    const active = selected.has(key);
                    /* 拖动中的位移只作用在**本次拖的零件**上 */
                    const ix = drag && drag.keys.includes(key) ? drag.dx : 0;
                    const iy = drag && drag.keys.includes(key) ? drag.dy : 0;
                    /* 有选中时其余零件淡化（Workspace.tsx:204 opacity），一眼看出改动对象 */
                    const faded = selected.size > 0 && !active;
                    return (
                        <g
                            key={key}
                            data-placement-key={key}
                            opacity={faded ? 0.5 : 1}
                            transform={`translate(${p.xMm + ix} ${-(p.yMm + iy)}) rotate(${-p.angleDeg}) scale(1 -1)`}
                        >
                            <path
                                d={shape.d}
                                fill="var(--canvas-param-fill)"
                                stroke={active ? "var(--ink)" : "var(--accent)"}
                                strokeWidth={active ? 2 : 1}
                                vectorEffect="non-scaling-stroke"
                                pointerEvents="all"
                                {...V}
                            />
                            {/* 选中件画虚线包围盒（Workspace.tsx:212-213 同款）*/}
                            {active ? (
                                <rect
                                    x={0}
                                    y={0}
                                    width={shape.w}
                                    height={shape.h}
                                    fill="none"
                                    stroke="var(--accent)"
                                    strokeWidth={1}
                                    strokeDasharray="4 3"
                                    vectorEffect="non-scaling-stroke"
                                    pointerEvents="none"
                                    {...V}
                                />
                            ) : null}
                        </g>
                    );
                })}

                {/* 框选矩形：accent 填充 .12 + 虚线边（Workspace.tsx:529 同款）*/}
                {marquee ? (
                    <rect
                        data-selection-marquee=""
                        x={Math.min(marquee.x0, marquee.x1)}
                        y={Math.min(marquee.y0, marquee.y1)}
                        width={Math.abs(marquee.x1 - marquee.x0)}
                        height={Math.abs(marquee.y1 - marquee.y0)}
                        fill="var(--accent)"
                        fillOpacity={0.12}
                        stroke="var(--accent)"
                        strokeDasharray="4 3"
                        vectorEffect="non-scaling-stroke"
                        pointerEvents="none"
                        {...V}
                    />
                ) : null}

                {/*
                 * live 帧的重叠红区（照 Workspace.tsx:536 逐属性）：
                 *   外层套 scale(1,-1) —— overlaps 是 **y 向上**的世界坐标（geometry/live.ts 口径），
                 *   画布是 y 向下，所以整组翻转；不套 translate，坐标本身已是画布世界值。
                 *   pointerEvents=none：红区不吃鼠标，别挡住点选零件。
                 */}
                {plan?.overlaps?.length ? (
                    <g transform="scale(1 -1)" pointerEvents="none" aria-label="重叠区域" {...V}>
                        {plan.overlaps.map((rings, i) => (
                            <path
                                key={`ov-${i}`}
                                data-overlap="true"
                                d={ringsPathData(rings)}
                                fillRule="evenodd"
                                fill="#e34e4e"
                                stroke="#c72b36"
                                strokeWidth={1}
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
                            d={it.d}
                            fill="var(--canvas-param-fill)"
                            stroke="var(--accent)"
                            strokeWidth={1}
                            vectorEffect="non-scaling-stroke"
                            {...V}
                        />
                    </g>
                ))}
            </svg>

            {/*
             * 画布底部状态提示 —— 三态照 Workspace.tsx:540，但**文案必须说我们能做到的事**：
             *   标的原文 "Live search · overlapping areas shown in red." 背后是
             *     geometry/live.ts:13 用 polygon-clipping **两两求交**算出 overlaps 再画红区。
             *   我们**没有这个依赖、也没算重叠** → 原先照抄"重叠区域标红"是句假话（用户看不见红区）。
             *   现在改成如实描述 live 帧的语义（依据 sparrowNativeService.js:13-14：
             *   live = 过程快照、非可行解，可能重叠）。真要红区，得单独决策引依赖。
             */}
            {/* 工具条（照 Workspace.tsx:229）：适应窗口 / 放大 / 缩小。
                放在提示行上方右侧，不遮零件。*/}
            <div className="layout-stage-tools" {...V}>
                <button type="button" title="适应窗口" onClick={fitView} {...V}>
                    适应窗口
                </button>
                <button type="button" title="缩小" aria-label="缩小" onClick={() => zoomAt(1.25, [camera.x + camera.w / 2, camera.y + camera.h / 2])} {...V}>
                    −
                </button>
                <button type="button" title="放大" aria-label="放大" onClick={() => zoomAt(0.8, [camera.x + camera.w / 2, camera.y + camera.h / 2])} {...V}>
                    ＋
                </button>
            </div>

            <div className="layout-stage-hint" {...V}>
                {plan?.isLive
                    ? /* 现在真的画了红区（polygon-clipping 两两求交，照 geometry/live.ts），
                         所以这句是实话；万一某帧没算出 overlaps，退回诚实描述。 */
                      plan.overlaps?.length
                        ? "实时搜索中 · 重叠区域已标红"
                        : "实时搜索中 · 过程快照（暂无重叠）"
                    : result
                      ? "几何已校验"
                      : "准备排样…"}
            </div>
        </div>
    );
}
