/**
 * contourNode.tsx —— 轮廓卡片正文（**自动提取专用**；钢笔相关一律没有）
 *
 * ══ 契约层两条铁律在本卡的落点 ══
 *   铁律一（线只传数据 / 全收）：预览与列表按**帧**渲染，上游几张图就有几帧，
 *     一张都不省；不再有"只认第一张"。
 *   铁律二（数据自带归属身份）：轮廓属于某一帧（某张图），尺寸/坐标跟着帧走；
 *     配对只发生在"该行的宿主图"那一帧（sync.fromSha）。
 *
 * ══ 布局（用户口径 2026-11-08 第三版）══
 *   header   ◈ 轮廓 ······ 状态胶囊
 *   media    ① 预览（每帧一块）② 滚动区：三个胶囊开关块（参数 / 轮廓 / 部件）
 *   footer   [自动|手动 切换] ······ 提示 ······ [重新提取]（蓝底=一键运行同款）
 *
 * ★ 口径来源（用户原话）
 *   · 不要浮层 → 卡内分块；中间预览图固定不滚
 *   · 按钮短文案；描边宽度字段去掉；重绑按钮去掉；自动/手动合成一个切换
 *   · 底部按钮用项目现成运行键配色与图标（RUN / GRAPH_RUN）
 *   · 轮廓列表要显示轮廓形状；列表按钮用图标（自绘，见 contourIcons.ts）
 */
import { useEffect, useMemo, useRef, useState } from "react";

import { V } from "@/shared/scopes";
import { useBodyDoc, useSelectedIds } from "../../nodes/BodyContext";
import { BizBlock as Block } from "./BizBlock";
import type { NodeBodyProps } from "../../nodes/bodyRegistry";
import { businessOf, withBusiness } from "../types";
import { QUICK_MENU_ICONS } from "../../quickMenuIcons";
import { GENERATOR_ICONS } from "../../nodes/generatorIcons";
import { BizPanelShell } from "../panel/BizPanelShell";
import { CONTOUR_ICONS } from "./contourIcons";
import { CONTOUR_COLOR_TOKENS, CONTOUR_DEFAULT_STROKE } from "../contour/render";
import { ContourPreview, type ContourPreviewFrame } from "../contour/ContourPreview";
/* 钢笔（S10-1b）：控制器 + 轮廓落库唯一出口 */
import { usePenTool } from "../pen/usePenTool";
import { anchorsToContourPoints, commitPenContour, editBlockReason, penEditableGeometryOf } from "../pen/commitContour";
import { PenDrawOverlay } from "../pen/PenDrawOverlay";
import { StageConfirmBar } from "../stageChrome/StageContextBar";
import { CONTOUR_PARAM_SPECS, clampContourParam, contourParamsOf, type ContourParams } from "../contour/params";
import { extractContoursIntoNode } from "../contour/extract";
import { allContours, frameIdOf, frameLabelOf, frameOfContour, framesKeyOf, framesOf, summarizeFrames, withFrameContours, withFramePatch, hasImageUnderlay } from "../contour/frames";
import { alignContourAtPoint } from "../contour/align";
import { contourMismatchOf, rowsGroupsOf, sourcesOfNode } from "../flow/queries";
import { bindingStateOf, contourPartInputOf, manualBindPatch } from "../contour/row-binding";
import { findPart, mergePartRows, partBreakdownText, type MergedPart } from "../rowParts";
import { C_NAME, C_QTY, C_SIZE, C_SUB } from "../contour/algo/aiRead";
import { contourPathD, contourThumbViewBox, contourVisible } from "../contour/render";
import { contourSizeText, patchContour, patchContours, removeContour, removeContours, resizeContourMm, type ContourPropPatch } from "../contour/patch";
import { applyContourGeometry, contourIsClosed, createCopiedContour, largestAsTarget, mergeContoursAsHoles, resizeContourGeometry, translateContourGeometry } from "../contour/writeback";
import { anomaliesOf, anomalyLabel } from "../contour/anomaly";
import { nearestOnContour } from "../contour/algo/edge";
import { spreadContour as spreadContourPts, deltaPxOf as spreadDeltaPxOf, longAxisOf } from "../contour/algo/spread";
import type { ConnectionModel } from "../../nodes/demoConnections";
import type { ContourData } from "../contour/algo/contourPipeline";
import { linkedRidsOf, trueRidOf } from "../flow/commit";
import type { BusinessContourFrame, BusinessContourSource } from "../types";
import { buildSynthContours, planSynthFrames } from "../contour/synthFromRows";
/* ★ 2026-11-25 导出 DXF（只读旁路：不写节点、不影响排版）—— 设计见 docs/轮廓卡导出DXF-设计方案.md */
import { exportContourDxf, planSummary } from "../contour/export/exportContourDxf";
/* ★ GB-16 零件真实尺寸 + 与行尺寸核对 + 本图校准（导出 / 排版 / 卡片同一个几何实现）*/
import { calibrationOf, inferMmPerPx, partShapeOf, sizeCheckText } from "../contour/export/geometry";

/**
 * 描边/填充色板已改为**令牌色**（见 render.ts 的 CONTOUR_COLOR_TOKENS）。
 * 用户 2026-11-08：「颜色对齐我们令牌，不要搞花里胡哨的」——原来是 8 色彩虹。
 */

/** 手动拉直的命中半径（**屏幕像素**，按当前缩放换算成图像像素后再用） */
const PICK_RADIUS_SCREEN_PX = 12;

/** 预览单帧高度（px，屏幕像素）——每帧一块，多图时卡内滚动看 */
const PREVIEW_HEIGHT_PX = 170;

/** BodyDoc.connections() 是精简形状，contour 层解析要完整 ConnectionModel（显式补齐，缺端口填空串） */
function asConnections(list: { from: string; to: string; toPort?: string; kind?: string }[]): ConnectionModel[] {
    return list.map((c, i) => ({
        id: `c-${i}`,
        from: c.from,
        to: c.to,
        fromPort: "",
        toPort: c.toPort ?? "",
        kind: c.kind === "ref" ? "ref" : "flow",
    }));
}

/**
 * 一条轮廓在列表里怎么称呼（名称 → 未命名序号）。
 * ★ 2026-11-27 名称由调用方按绑定口径给（卡内 nameOf = contourPartInputOf().label：已绑定读行的当前名称）。
 */
function contourName(label: string, index: number): string {
    return String(label ?? "").trim() || `轮廓 ${index + 1}`;
}

/**
 * 「绑定行」下拉的一个选项（平铺与按图分组共用一份）。
 * ★ 2026-11-24 选项是**零件**（拆分行合成一个）：value = 零件身份；
 *   拆过的显示「×6（4+2，共 2 行）」，老数据推断出来的加「推断」。没拆过的与以前逐字一样。
 * ★ 2026-11-27 文案：子部件名称在前，后面是材料、尺寸、数量（例：「床边 · 9MM · 24*51 ×2」）。
 */
function partOptionLabel(p: MergedPart): string {
    const r = p.row;
    /* 子部件名称在前，后面是材料、尺寸、数量。空段不写，避免「9MM · 9MM」。
       子部件为空时，排版显示名会退到几何名 / dxfPieceLabelOf；下拉只有行单元格，这一段就空着。 */
    const sub = String(r.c[C_SUB] ?? "").trim();
    const material = String(r.c[C_NAME] ?? "").trim();
    const sz = String(r.c[C_SIZE] ?? "").trim();
    const q = String(r.c[C_QTY] ?? "").trim();
    const qty = partBreakdownText(p) || (q ? `×${q}` : "");
    const head = [sub, material, sz].filter(Boolean).join(" · ");
    return `${head || "(未命名)"}${qty ? ` ${qty}` : ""}${p.inferred ? " · 推断" : ""}`;
}

function partOption(p: MergedPart) {
    const label = partOptionLabel(p);
    return (
        <option key={p.partKey} value={p.partKey} title={label}>
            {label}
        </option>
    );
}

function bindText(contour: ContourData, rows: Parameters<typeof bindingStateOf>[1]): { text: string; tone: "ok" | "warn" | "muted"; qty: number } {
    const state = bindingStateOf(contour, rows);
    const stored = Number(contour.copyCount ?? 1) || 1;
    if (state.state === "unbound") return { text: "未配对", tone: "muted", qty: stored };
    /* ★ GB-16 P2 绑定不随断线消失：失效照实显示；能按内容找到唯一的新行时提示「可接回」*/
    if (state.state === "stale") return { text: state.suggestion ? "行已失效·可接回" : "行已失效", tone: "warn", qty: stored };
    /* ★ 2026-11-24 隐藏的轮廓不进排样（flow/queries.layoutModelOf：visible=false 直接跳过）→ 不能显示成普通「已绑」 */
    if (contour.visible === false) return { text: "已绑·隐藏", tone: "warn", qty: state.part?.total ?? stored };
    /*
     * ★ 2026-11-25 绑的是复制行、而它的文字框是从原行借来的（row-binding.bindingStateOf.borrowed）：
     *   多半是旧规则按行序错绑；只提示，不自动改（可能是用户有意手绑）。
     */
    if (state.borrowed) {
        return { text: "已绑·复制行", tone: "warn", qty: state.part?.total ?? stored };
    }
    return { text: state.part && state.part.rows.length > 1 ? `已绑 ${state.part.rows.length} 行` : "已绑", tone: "ok", qty: state.part?.total ?? stored };
}

export function ContourNode({ node }: NodeBodyProps) {
    const doc = useBodyDoc();
    /* 选中集走独立上下文（doc 不再随选中换引用）*/
    const selectedIds = useSelectedIds();
    /* ★ 2026-11-20 判据分工：轮廓卡的参数框/选择/提取生成全是操作 → 权限 canEdit，不看缩放。 */
    const editable = doc.canEdit;

    const data = businessOf(node)?.contour;
    const frames = framesOf(data);
    const contours = allContours(frames);
    const activeId = data?.activeId ?? null;
    /**
     * ★ GB-16 P6 联动高亮：绑的行此刻被画布高亮的轮廓（核对表点行 / 排版卡点零件 → 这里亮）。
     *   比对口径唯一：flow/commit.linkedRidsOf（绑定行先溯源到真身再比）。
     */
    const highlightedRid = doc.highlightedRid ?? null;
    const linkedContourIds = useMemo(() => {
        if (!highlightedRid) return new Set<string>();
        const all = contours as ContourData[];
        const lit = linkedRidsOf(doc.allNodes(), highlightedRid, all.map((c) => c.partRowId ?? ""));
        return new Set(all.filter((c) => c.partRowId && lit.has(c.partRowId)).map((c) => c.id));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [highlightedRid, data]);
    const stats = summarizeFrames(frames);
    /** 当前显示哪一帧（多图时由分段控件切换；未设则第一帧） */
    const activeFrame = frames.find((f) => f.id === data?.activeFrameId) ?? frames[0] ?? null;
    /** 当前帧自己的轮廓（用户口径：点一张图就只看这张图的列表与部件，不混着显示） */
    const frameContours = (activeFrame?.contours ?? []) as ContourData[];
    /**
     * 选中轮廓**限定在当前帧内**：切图后不会残留"上一张图的选中"，
     * 否则会出现"列表是 A 图的，部件面板显示 B 图某条"的错位。
     * 帧内没有选中 → 落到该帧第一条（有就自动选上，不空着）。
     */
    const active = frameContours.find((c) => c.id === activeId) ?? frameContours[0] ?? null;
    /** 切帧：只改视图选择（activeFrameId），同时把选中轮廓落到该帧第一条（不留跨帧选中） */
    const selectFrame = (frameId: string) => {
        const frame = frames.find((f) => f.id === frameId);
        const first = ((frame?.contours ?? []) as ContourData[])[0] ?? null;
        doc.updateNode(node.id, (cur) => {
            const prev = businessOf(cur)?.contour;
            return withBusiness(cur, { contour: { ...(prev ?? {}), activeFrameId: frameId, activeId: first?.id ?? null } as never });
        });
    };
    const params = contourParamsOf(data);
    /** 拉直方式：默认自动（提取后系统就拉直了） */
    const alignMode: "auto" | "manual" = (data?.alignMode as "auto" | "manual") === "manual" ? "manual" : "auto";

    /** 三个折叠块（用户口径：平时收起，滑开才编辑） */
    const [openParams, setOpenParams] = useState(false);
    const [openLayers, setOpenLayers] = useState(false);
    const [openParts, setOpenParts] = useState(false);
    /** 比例锁（源项目是面板局部 state，不落库） */
    const [aspectLocked, setAspectLocked] = useState(true);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState("");
    const [confirmCleanup, setConfirmCleanup] = useState(false);
    /** ★ 2026-12-19 手动「拉伸到参考尺寸」待确认的轮廓 id（逐条确认，不是全局强制；用户明确选的方案）*/
    const [confirmStretchId, setConfirmStretchId] = useState<string | null>(null);
    const [exporting, setExporting] = useState(false);
    /** ★ GB-16 本图校准输入框（选中轮廓摆正后长边的实际 mm；只是输入草稿，不落库）*/
    const [calibDraft, setCalibDraft] = useState("");

    /**
     * 导出 DXF：**全部帧**的轮廓一起导（用户 2026-11-25 定）。
     *   · 只读动作 → 不看 editable（与 BOM 导出一致：只读画布也能导）
     *   · 型号取画布级身份（BOM 同源 doc.canvasIdentity），只用于 ZIP 名
     *   · 取消另存为 = 正常操作，不提示失败
     */
    const onExportDxf = async () => {
        if (exporting) return;
        setExporting(true);
        try {
            const res = await exportContourDxf(contours, {
                modelNumber: doc.canvasIdentity?.modelNumber ?? "",
                areaUnit: "m2",
                partOf: partInputOf,
            });
            if (res.canceled) return;
            if (res.error) setNotice(`导出失败：${res.error}`);
            else setNotice(planSummary(res.plan));
        } catch (e) {
            setNotice(`导出失败：${(e as Error)?.message || e}`);
        } finally {
            setExporting(false);
        }
    };

    const port = useMemo(() => ({ updateNode: doc.updateNode }), [doc]);

    /** 当前上游原始数据（唯一来源：flow 层；卡片不自己扫连线）*/
    const sources = useMemo(
        () => sourcesOfNode(doc.allNodes(), asConnections(doc.connections()), node.id),
        [doc, node.id, data?.framesKey],
    );
    /**
     * 行（用于部件绑定/配对）—— 按真身分组（★ 2026-11-24：多图多表全收，不再只取第一张表）。
     *   rowGroups：自动配对按帧归属 + 下拉按图分组显示；rows：全部行（绑定/过期判定/按行生成用）。
     */
    const rowGroups = useMemo(() => rowsGroupsOf(doc.allNodes(), sources), [doc, sources]);
    const rows = useMemo(() => {
        const seen = new Set<string>();
        return rowGroups.flatMap((g) => g.rows).filter((r) => (seen.has(r.rid) ? false : (seen.add(r.rid), true)));
    }, [rowGroups]);
    /** ★ 2026-11-24 零件（拆分行合件，rowParts.mergePartRows 唯一实现）：下拉 / 手动绑定 / 按行生成都吃它 */
    const parts = useMemo(() => mergePartRows(rows), [rows]);
    const partGroups = useMemo(() => rowGroups.map((g) => ({ ...g, parts: mergePartRows(g.rows) })), [rowGroups]);
    /**
     * ★ GB-16 一条轮廓的「形状参数 + 件数」：本图校准 + 绑定行实时尺寸/合计（row-binding.contourPartInputOf 唯一口径）。
     *   导出 DXF、可导出条数、部件面板的尺寸核对都吃它 —— 与排版卡按行算的是同一个 partShapeOf。
     */
    const partInputOf = (c: ContourData) => contourPartInputOf(c, rows, frameOfContour(frames, c.id)?.calibration?.mmPerPx);
    useEffect(() => setConfirmStretchId(null), [activeId]);
    /** ★ 2026-11-27 卡上显示的名称（列表 / 部件标题 / 校准提示 / 删除提示）：与件数、尺寸同一个口径 */
    const nameOf = (c: ContourData, index: number) => contourName(partInputOf(c).label, index);
    /* 能出真实尺寸（有校准或有参考尺寸）且没隐藏 = 可导出 */
    const exportableCount = contours.filter((c) => {
        if (c.visible === false) return false;
        const { opts } = partInputOf(c);
        return (Number(opts.mmPerPx) || 0) > 0 || !!opts.ref;
    }).length;
    /** 当前轮廓绑的零件（老绑定指向零件里某一行也认）；下拉选中值与「已绑定 N 行」都看它 */
    const activePart = active ? bindingStateOf(active, rows).part : null;
    /**
     * ★ 2026-11-16 口径定稿：**有没有底图，只问 image 口**（判据在 contour/frames.ts 单点定义）。
     *   它决定几何来源走哪条路：有底图=提取，无底图=按行生成。两者互斥，不再并存。
     */
    const underlay = hasImageUnderlay(sources);

    const mismatch = useMemo(
        () => contourMismatchOf(node, doc.allNodes(), asConnections(doc.connections()), node.id),
        [doc, node, data?.framesKey],
    );

    /**
     * ★ GB-16 P2 失效的绑定（行被删 / 断线 / 重新识别换号）+ 能接回的建议。
     *   绑定不再被派生删掉，所以这里是用户看见并处理失效的唯一入口（卡底提示 +「接回」按钮 + 部件区逐条改绑）。
     */
    const staleBindings = useMemo(
        () =>
            contours
                .map((c) => ({ contour: c, st: bindingStateOf(c, rows as never) }))
                .filter((x) => x.st.state === "stale")
                .map((x) => ({ contour: x.contour, suggestion: x.st.suggestion })),
        [contours, rows],
    );
    const staleCount = staleBindings.length;
    const rebindable = staleBindings.filter((x) => x.suggestion);
    /**
     * ★ 2026-11-24 标题「已绑 x/N」实时算（与列表每条的「已绑」同一判据 bindingStateOf）。
     *   原来读 activeFrame.bindSummary —— 只在提取后自动配对时写一次，手动绑定不更新，
     *   于是列表全「已绑」、标题还停在 3/7。分母 = 本帧轮廓条数（用户定稿）。
     */
    const boundInFrame = useMemo(
        /* 隐藏的不算（它不进排样，算进去会再次出现"标题全绑、排版缺几何"）*/
        () => frameContours.filter((c) => c.visible !== false && bindingStateOf(c, rows as never).state === "ok").length,
        [frameContours, rows],
    );

    const frameAnomalies = useMemo(
        () =>
            anomaliesOf(frameContours, {
                width: Number(activeFrame?.imageWidth) || 0,
                height: Number(activeFrame?.imageHeight) || 0,
            }),
        [frameContours, activeFrame],
    );
    const frameAnomalyIds = useMemo(() => new Set(frameAnomalies.map((item) => item.id)), [frameAnomalies]);
    const bindOptions = useMemo(() => parts.map((item) => ({ value: item.partKey, label: partOptionLabel(item) })), [parts]);

    /* ── 写节点（都走 doc.updateNode 单入口；按帧定位，不跨帧写）── */
    const writeFrameContours = (frameId: string, next: ContourData[], extra?: { activeId?: string | null }) => {
        doc.updateNode(node.id, (cur) => {
            const out = withFrameContours(cur, frameId, next);
            if (!extra || !("activeId" in extra)) return out;
            const prev = businessOf(out)?.contour;
            return withBusiness(out, { contour: { ...(prev ?? {}), activeId: extra.activeId ?? null } as never });
        });
    };

    /* ══════════ 钢笔（S10-1b）══════════
     *
     * 归属规则（用户 2026-11-13 选 1A）：钢笔画进**当前选中轮廓卡的当前帧**。
     *   · hook 必须**无条件**调用（React 规则），所以控制器一直建；
     *   · 是否真的把绘制表面挂上去，由 penActive 在渲染时决定。
     *
     * 坐标：状态机收到的是**图像像素坐标**（换算在 ContourPreview 里，那里是唯一实现），
     *       所以 result.points 可以直接进 ContourData.points（与自动提取同坐标系）。
     *
     * 落库：
     *   · 新建：commitPenContour（唯一构造器）→ writeFrameContours
     *   · 编辑（GB-15）：writeback.applyContourGeometry（既有"几何写回唯一入口"，
     *     四份派生数据 points/_pathContent/_penSmoothPoints/rect 一起重算；平滑标记随锚点的
     *     显式 smooth 写回 point.type，未动过的点类型不变）→ writeFrameContours
     *   onCommit/onPersist 读的是**本次渲染的闭包值**（activeFrame）；
     *   usePenTool 每次渲染都会把它们更新进 ref，所以不会拿到过期帧。
     * 编辑候选：当前帧画面上看得见的轮廓（用户 2026-11-26：钢笔画的与自动提取的都能编辑）；
     *   不能编辑的（锁定/带孔/布尔组）也列进来，点到时提示 editBlockReason 给的原因。
     */
    const penEditables = useMemo(
        () =>
            frameContours
                .filter((c) => contourVisible(c))
                .map((c) => {
                    /* 孔也转成锚点带进编辑态（带孔轮廓现在可编辑，见 editBlockReason 注释）*/
                    const geo = penEditableGeometryOf(c);
                    return { id: c.id, points: geo.points, holes: geo.holes, closed: contourIsClosed(c), blockReason: editBlockReason(c) };
                }),
        [frameContours],
    );
    const pen = usePenTool({
        onCommit: (result) => {
            if (!activeFrame) return;
            const contour = commitPenContour(result.points, result.closed);
            const prevList = (activeFrame.contours ?? []) as ContourData[];
            writeFrameContours(activeFrame.id, [...prevList, contour], { activeId: contour.id });
        },
        onPersist: (result) => {
            if (!activeFrame) return;
            const prevList = (activeFrame.contours ?? []) as ContourData[];
            /* 回写：外环 + 每个孔都带上（孔是同一轮廓的一部分，用户要求"孔要动、也要能编"）*/
            const next = applyContourGeometry(prevList, result.targetId, {
                points: anchorsToContourPoints(result.points),
                ...(result.holes && result.holes.length ? { holes: result.holes.map((h) => anchorsToContourPoints(h)) } : null),
            });
            if (next !== prevList) writeFrameContours(activeFrame.id, next, { activeId: result.targetId });
        },
        editables: penEditables,
        preferredEditId: activeId,
    });
    const penSelected = (selectedIds ?? []).includes(node.id);
    /**
     * 三条件同时成立才进入绘制态：工具=钢笔、本卡被选中、可编辑且有当前帧。
     * 面板内切到「选择」只改 pen.tool，不改 doc.tool —— 否则 penActive 变 false，面板会消失。
     */
    const penActive = doc.tool === "pen" && penSelected && editable && !!activeFrame;

    const patchOne = (id: string, patch: ContourPropPatch) => {
        const frame = frameOfContour(frames, id);
        if (!frame) return;
        const next = patchContour((frame.contours ?? []) as ContourData[], id, patch);
        if (next !== (frame.contours ?? [])) writeFrameContours(frame.id, next);
    };
    const patchMany = (ids: readonly string[], patch: ContourPropPatch) => {
        if (!ids.length) return;
        const byFrame = new Map<string, string[]>();
        for (const id of ids) {
            const frame = frameOfContour(frames, id);
            if (!frame) continue;
            const list = byFrame.get(frame.id) ?? [];
            list.push(id);
            byFrame.set(frame.id, list);
        }
        for (const [frameId, frameIds] of byFrame) {
            const frame = frames.find((item) => item.id === frameId);
            if (!frame) continue;
            const next = patchContours((frame.contours ?? []) as ContourData[], frameIds, patch);
            if (next !== (frame.contours ?? [])) writeFrameContours(frame.id, next);
        }
    };
    /**
     * ★ 2026-11-16 手动绑定：把用户选中的那一行灌给当前轮廓。
     *
     * 走 manualBindPatch（字段规则与自动配对**同一份**：rowsToParts + buildApplyPatch）
     *   和 patchOne（本卡唯一写路径）—— 不在这里拼任何字段，避免第二个构造器。
     *
     * 语义：绑定 = 这条轮廓从此服从这一行。
     *   · 名称/物料/类别/数量/尺寸 全部按行写入（图上尺寸就是行尺寸，行是已核对的权威）
     *   · 几何 points 一点不动（physicalWidth 是标定不是缩放）
     *   · 绑上之后，后续「提取轮廓」不会冲掉它（已绑定进 lockedIds）
     *
     * @param rid 零件身份（下拉选项的 value）；空串 = 解除绑定
     */
    /**
     * ★ GB-16 P2「接回」：失效绑定里**能唯一按内容找到新行**的，一次全部改绑（用户点了才写）。
     *   字段规则与手动绑定同一份（manualBindPatch）；按帧一次写，避免同帧多条互相覆盖。
     */
    const rebindAll = () => {
        if (!editable || !rebindable.length) return;
        const patchById = new Map(rebindable.map((x) => [x.contour.id, manualBindPatch(x.suggestion!.row)]));
        for (const frame of frames) {
            const list = (frame.contours ?? []) as ContourData[];
            if (!list.some((c) => patchById.has(c.id))) continue;
            writeFrameContours(
                frame.id,
                list.map((c) => (patchById.has(c.id) ? ({ ...c, ...patchById.get(c.id) } as ContourData) : c)),
            );
        }
        setNotice(`已按内容接回 ${rebindable.length} 条绑定${staleCount > rebindable.length ? ` · 还有 ${staleCount - rebindable.length} 条找不到唯一的行，请手动改绑` : ""}`);
    };
    const bindRow = (rid: string) => {
        if (!editable || !active) return;
        if (!rid) {
            /* 解除绑定：只清身份，已写入的名称/尺寸保留（那是用户看得见的数据，不偷偷回滚）*/
            patchOne(active.id, { partRowId: "" } as never);
            setNotice("已解除与该行的绑定 · 名称与尺寸保留");
            return;
        }
        const part = findPart(parts, rid);
        if (!part) {
            setNotice("这一行已不在上游表里（可能被删或断线）");
            return;
        }
        /* 绑的是零件：partRowId = 零件身份、数量 = 几行合计（拆分行 4+2 → 6）*/
        patchOne(active.id, manualBindPatch(part.row) as never);
        setNotice(
            part.rows.length > 1
                ? `已绑定该零件 · 共 ${part.rows.length} 行，合计 ${part.total}（${part.qtys.join("+")}）`
                : "已绑定该行 · 名称/尺寸/数量按行生成（几何未改动）",
        );
    };

    const selectContour = (id: string) => {
        const frame = frameOfContour(frames, id);
        doc.updateNode(node.id, (cur) => {
            const prev = businessOf(cur)?.contour;
            return withBusiness(cur, { contour: { ...(prev ?? {}), activeId: id, activeFrameId: frame?.id ?? prev?.activeFrameId ?? null } as never });
        });
        /* ★ GB-16 P6 联动：选中一条绑了行的轮廓 = 设画布高亮身份（核对表那行、排版卡那个零件一起亮）*/
        const rid = ((frame?.contours ?? []) as ContourData[]).find((c) => c.id === id)?.partRowId;
        if (rid) doc.highlightRid?.(trueRidOf(doc.allNodes(), rid));
    };
    const copyContour = (source: ContourData) => {
        const frame = frameOfContour(frames, source.id);
        if (!frame) return;
        const list = (frame.contours ?? []) as ContourData[];
        const copy = createCopiedContour(source);
        writeFrameContours(frame.id, [...list, copy], { activeId: copy.id });
        setNotice("已复制这条轮廓（继承零件信息，位置偏移 12px）");
    };
    const deleteContour = (id: string) => {
        const frame = frameOfContour(frames, id);
        if (!frame) return;
        const list = (frame.contours ?? []) as ContourData[];
        const res = removeContour(list, id, activeId);
        writeFrameContours(frame.id, res.contours, { activeId: res.activeContourId });
        setNotice("已删除该条轮廓");
    };

    /**
     * ★ 2026-12-19「设为孔」（钢笔挖孔，行业标准做法：画独立轮廓 + 事后合并，不是特殊手势）。
     *   ids 是面板传来的全部选中轮廓；谁当外环不让面板猜（点击顺序用户自己都记不住），
     *   按 writeback.largestAsTarget 取面积最大的那条（"大的包小的"，与用户心智模型一致）。
     */
    const mergeAsHole = (ids: readonly string[]) => {
        if (!editable || ids.length < 2) return;
        const frame = frameOfContour(frames, ids[0]);
        if (!frame) {
            setNotice("找不到这些轮廓所在的图");
            return;
        }
        /* 必须同一帧：孔是同一张图里的几何关系，跨帧传进来直接按"找不到"处理，不猜 */
        const list = (frame.contours ?? []) as ContourData[];
        const targetId = largestAsTarget(list, ids);
        if (!targetId) {
            setNotice("选中的轮廓都没有有效几何，不能设为孔");
            return;
        }
        const holeIds = ids.filter((id) => id !== targetId);
        const res = mergeContoursAsHoles(list, targetId, holeIds);
        if (!res.ok) {
            setNotice(res.reason);
            return;
        }
        writeFrameContours(frame.id, res.contours, { activeId: targetId });
        setNotice(`已把 ${holeIds.length} 条轮廓设为「${partInputOf(list.find((c) => c.id === targetId)!).label}」的孔`);
    };

    const deleteContours = (ids: readonly string[]) => {
        if (!ids.length) return;
        const byFrame = new Map<string, string[]>();
        const lockedNames: string[] = [];
        for (const id of ids) {
            const frame = frameOfContour(frames, id);
            if (!frame) continue;
            const contour = ((frame.contours ?? []) as ContourData[]).find((item) => item.id === id);
            if (!contour) continue;
            if (contour.locked) {
                lockedNames.push(partInputOf(contour).label || id);
                continue;
            }
            const list = byFrame.get(frame.id) ?? [];
            list.push(id);
            byFrame.set(frame.id, list);
        }
        let removed = 0;
        for (const [frameId, frameIds] of byFrame) {
            const frame = frames.find((item) => item.id === frameId);
            if (!frame) continue;
            const res = removeContours((frame.contours ?? []) as ContourData[], frameIds, activeId);
            writeFrameContours(frame.id, res.contours, { activeId: res.activeContourId });
            removed += frameIds.length;
        }
        if (!removed && lockedNames.length) setNotice("已锁定，不能删除");
        else if (removed && lockedNames.length) setNotice(`已删除 ${removed} 条 · ${lockedNames.length} 条已锁定，未删`);
        else if (removed) setNotice(`已删除 ${removed} 条轮廓`);
    };
    const copyContours = (ids: readonly string[]) => {
        if (!ids.length) return;
        const byFrame = new Map<string, ContourData[]>();
        for (const id of ids) {
            const frame = frameOfContour(frames, id);
            if (!frame) continue;
            const source = ((frame.contours ?? []) as ContourData[]).find((item) => item.id === id);
            if (!source) continue;
            const list = byFrame.get(frame.id) ?? [];
            list.push(source);
            byFrame.set(frame.id, list);
        }
        let lastId: string | null = null;
        let count = 0;
        for (const [frameId, sources] of byFrame) {
            const frame = frames.find((item) => item.id === frameId);
            if (!frame) continue;
            const copies = sources.map((source) => createCopiedContour(source));
            const list = (frame.contours ?? []) as ContourData[];
            lastId = copies[copies.length - 1]?.id ?? lastId;
            writeFrameContours(frame.id, [...list, ...copies], { activeId: lastId });
            count += copies.length;
        }
        if (count) setNotice(`已复制 ${count} 条轮廓（继承零件信息，位置偏移 12px）`);
    };
    const resizeContours = (id: string, wMm: number, hMm: number) => {
        if (!id || !(wMm > 0) || !(hMm >= 0)) return;
        const frame = frameOfContour(frames, id) ?? activeFrame;
        if (!frame) return;
        const cal = Number(frame.calibration?.mmPerPx) || 0;
        const contour = ((frame.contours ?? []) as ContourData[]).find((item) => item.id === id);
        const mmPerPx = cal > 0 ? cal : (contour ? inferMmPerPx(contour, { mmPerPx: frame.calibration?.mmPerPx, ref: partInputOf(contour).opts.ref ?? null }) : null);
        if (!(Number(mmPerPx) > 0)) {
            setNotice("还不能按毫米改尺寸：先校准本图，或给这条轮廓参考尺寸");
            return;
        }
        const next = resizeContourGeometry((frame.contours ?? []) as ContourData[], id, wMm, hMm, Number(mmPerPx));
        if (next !== (frame.contours ?? [])) writeFrameContours(frame.id, next, { activeId: id });
    };
    /**
     * 中段加长 / 缩短（cut and spread）。
     * 算法全在 algo/spread.ts（纯函数、有 28 条断言），这里只做三件事：
     *   ① 取校准比例把 mm 换成像素  ② 调算法  ③ 走唯一写回入口 withSyncedGeometry
     * 孔也跟着处理：外环整体切开平移时，孔按**孔心所在的半边**一起平移
     *   （孔是同一个轮廓的一部分，不能留在原地 —— 用户 2026-12-01 明确）。
     *
     * ★ 返回一句话（成功或失败原因）：
     *   全屏面板是整屏浮层、盖住卡片，卡片里的 setNotice 用户看不见 ——
     *   所以结果必须**返回给面板**显示，否则表现就是"输入了半天完全没反应"。
     */
    const spreadContours = (id: string, deltaMm: number): string | null => {
        if (!editable) return "当前不可编辑（先选中这条轮廓或解锁）";
        if (!id) return "没有选中轮廓";
        if (!Number.isFinite(deltaMm) || deltaMm === 0) return null;
        const frame = frameOfContour(frames, id) ?? activeFrame;
        if (!frame) return "找不到这条轮廓所在的图";
        const cal = Number(frame.calibration?.mmPerPx) || 0;
        const contour = ((frame.contours ?? []) as ContourData[]).find((item) => item.id === id);
        const mmPerPx = cal > 0 ? cal : (contour ? inferMmPerPx(contour, { mmPerPx: frame.calibration?.mmPerPx, ref: partInputOf(contour).opts.ref ?? null }) : null);
        if (!(Number(mmPerPx) > 0)) {
            return "还不能按毫米加长：这张图没有校准比例 —— 先在卡片「本图校准」填一条轮廓的长边实际 mm";
        }
        if (!contour) return "找不到这条轮廓";
        const deltaPx = spreadDeltaPxOf(deltaMm, Number(mmPerPx));
        if (deltaPx === null) return "换算像素失败（校准比例无效）";
        const pts = (contour.points ?? []) as { x: number; y: number }[];
        const spread = spreadContourPts(pts, deltaPx);
        if (!spread) {
            return "这个形状找不到合适的加长位置（切口会落在剪口或凸角上），请换一条轮廓或先自动拉直";
        }
        /* 孔：整体平移，方向与量都用 spread.ts 的**长轴**口径（不自己另算方向，
           否则孔会斜着漂走 —— 两套口径必然分叉）。
           归属：孔的 u 均值小于切口位置 → 在低侧（移 −ΔL/2），否则移 +ΔL/2。 */
        const axis = longAxisOf(pts);
        const holes = ((contour.holes ?? []) as { x: number; y: number }[][]);
        const nextHoles = axis
            ? holes.map((hole) => {
                  if (!hole.length) return hole;
                  const meanU = hole.reduce((n, p) => n + (p.x * axis.along.x + p.y * axis.along.y), 0) / hole.length;
                  const dir = meanU <= axis.mid ? -1 : 1;
                  const d = (deltaPx / 2) * dir;
                  return hole.map((p) => ({ ...p, x: p.x + axis.along.x * d, y: p.y + axis.along.y * d }));
              })
            : holes;
        const next = applyContourGeometry((frame.contours ?? []) as ContourData[], id, {
            points: spread as never,
            ...(holes.length ? { holes: nextHoles as never } : null),
        });
        if (next === (frame.contours ?? [])) return "加长没有产生变化（几何未被修改）";
        writeFrameContours(frame.id, next, { activeId: id });
        return `已${deltaMm > 0 ? "加长" : "缩短"} ${Math.abs(deltaMm)} mm（从中间切开，剪口与凸角只平移）`;
    };
    const translateContours = (ids: readonly string[], dx: number, dy: number) => {
        if (!ids.length || (!dx && !dy)) return;
        const byFrame = new Map<string, string[]>();
        for (const id of ids) {
            const frame = frameOfContour(frames, id);
            if (!frame) continue;
            const list = byFrame.get(frame.id) ?? [];
            list.push(id);
            byFrame.set(frame.id, list);
        }
        for (const [frameId, frameIds] of byFrame) {
            const frame = frames.find((item) => item.id === frameId);
            if (!frame) continue;
            const next = translateContourGeometry((frame.contours ?? []) as ContourData[], frameIds, dx, dy);
            if (next !== (frame.contours ?? [])) writeFrameContours(frame.id, next);
        }
    };
    const bindRows = (ids: readonly string[], rid: string) => {
        if (!editable || !ids.length) return;
        if (!rid) {
            patchMany(ids, { partRowId: "" } as never);
            setNotice("已解除与该行的绑定 · 名称与尺寸保留");
            return;
        }
        const part = findPart(parts, rid);
        if (!part) {
            setNotice("这一行已不在上游表里（可能被删或断线）");
            return;
        }
        patchMany(ids, manualBindPatch(part.row) as never);
        setNotice(
            ids.length > 1
                ? `已把 ${ids.length} 条轮廓绑到该零件`
                : part.rows.length > 1
                  ? `已绑定该零件 · 共 ${part.rows.length} 行，合计 ${part.total}（${part.qtys.join("+")}）`
                  : "已绑定该行 · 名称/尺寸/数量按行生成（几何未改动）",
        );
    };
    const cleanupAnomalies = (ids: readonly string[]) => {
        if (!ids.length) return;
        deleteContours(ids);
    };
    /**
     * 按用料表「环保板材 / 海绵」的人工行**生成矩形轮廓**（S13，用户 2026-11-13）。
     *
     * 什么时候跑：
     *   · **自动**：接上用料表且一条合成轮廓都没有时，卡片挂载后自动跑一次（见下方 effect）
     *   · **手动**：点卡片上的「生成矩形」—— 用料表行改过、想按最新数据重排时用
     * 为什么保留按钮（不能只有自动）：
     *   自动只在"从无到有"时跑一次；之后行变了不重跑（重跑会覆盖用户手改过的矩形）。
     *
     * 幂等：合成帧 id 由 frameIdOf(合成来源) 派生（含类别），重跑同 id 覆盖，
     *   不会越点越多。图片帧一律保留不动。
     */
    const generateSynthContours = () => {
        if (!editable) return;
        /*
         * ★ 防呆（不只靠按钮禁用）：有底图就绝不生成。
         *   几何有更好的来源（底图提取）时，不该用行数值造一个假形状。
         *   这里再判一次是因为按钮之外还有键盘/程序调用等入口，判据必须同源。
         */
        if (underlay) {
            setNotice("这张卡已有底图 · 轮廓应从底图「提取」，不按行生成");
            return;
        }
        /* 按零件生成（拆分行 4+2 只生成一条、件数 6；否则同一个零件会多出一条轮廓）*/
        const plan = planSynthFrames(parts.map((p) => ({ rid: p.partKey, cells: p.row.c })));
        if (plan.frames.length === 0) {
            setNotice(
                plan.skipped.length
                    ? `没有可生成的行：${plan.skipped.length} 行尺寸缺失/解析不出`
                    : "用料表里没有「环保板材 / 海绵」的行",
            );
            return;
        }
        const built = buildSynthContours(plan);
        /* 合成帧挂在哪条来源节点下：用上游 rows 来源的节点 id；拿不到就退回本节点 */
        const fromRows = sources.find((s) => s.sourceKind === "rows")?.fromNodeId ?? node.id;

        doc.updateNode(node.id, (cur) => {
            const prev = businessOf(cur)?.contour;
            const prevFrames = framesOf(prev);
            /* 图片帧原样保留（它们由数据流动层 reconcile，不归这里管）*/
            const keptFrames = prevFrames.filter((f) => !f.source?.synthetic);

            const synthFrames: BusinessContourFrame[] = built.map((group, i) => {
                const frame = plan.frames[i];
                const source: BusinessContourSource = {
                    nodeId: fromRows,
                    path: "", // 没有底图
                    mimeType: "",
                    synthetic: { category: frame.category },
                };
                const id = frameIdOf(source);
                const old = prevFrames.find((f) => f.id === id);
                return {
                    id,
                    source,
                    imageWidth: frame.imageWidth,
                    imageHeight: frame.imageHeight,
                    contours: group.contours,
                    status: "done",
                    bindSummary: null,
                    alignSummary: old?.alignSummary ?? null,
                };
            });

            const nextFrames = [...keptFrames, ...synthFrames];
            return withBusiness(cur, {
                contour: {
                    ...(prev ?? {}),
                    frames: nextFrames,
                    framesKey: framesKeyOf(nextFrames.map((f) => f.source)),
                    activeFrameId: synthFrames[0]?.id ?? prev?.activeFrameId ?? null,
                } as never,
            });
        });

        const total = built.reduce((n, g) => n + g.contours.length, 0);
        setNotice(
            `已生成 ${total} 条矩形轮廓 · ${built.length} 张图${plan.skipped.length ? ` · 跳过 ${plan.skipped.length} 行（缺尺寸）` : ""}`,
        );
    };

    /*
     * ★ 2026-11-16 口径定稿（用户）：**删掉自动生成矩形轮廓的 effect。**
     *   原来这里有个"挂载时自动跑一次"的逻辑（条件：可编辑 + 有行 + 还没有合成轮廓），
     *   三个条件里没有一条问"有没有底图" → 模板图片一连上，提取和生成同时发生，
     *   界面上就是"6 条提取 + 5 条生成"混在一帧里（用户实测截图）。
     *
     *   现在几何来源是明说的二选一，由用户点按钮决定：
     *     有底图 → 「提取轮廓」（从底图提取）
     *     无底图 → 「生成轮廓」（按核对表/用料表的行生成标准矩形）
     *   系统不再自己长数据 —— 这也符合项目铁律：派生层不写节点，落库数据只由用户意图产生。
     */
    const generateRef = useRef(generateSynthContours);
    generateRef.current = generateSynthContours;

    const toggleAlignMode = () => {
        if (!editable) return;
        const next = alignMode === "auto" ? "manual" : "auto";
        doc.updateNode(node.id, (cur) => {
            const prev = businessOf(cur)?.contour;
            if (!prev) return cur;
            return withBusiness(cur, { contour: { ...prev, alignMode: next } as never });
        });
        setNotice(next === "auto" ? "自动拉直：重新提取时系统自动把轮廓摆正" : "手动拉直：点预览里轮廓上的某条边，那条边就转正");
    };
    const onParam = (key: keyof ContourParams, raw: number) => {
        const spec = CONTOUR_PARAM_SPECS.find((s) => s.key === key);
        if (!spec || !editable) return;
        const value = clampContourParam(spec, raw);
        doc.updateNode(node.id, (cur) => {
            const prev = businessOf(cur)?.contour;
            if (!prev) return cur;
            return withBusiness(cur, { contour: { ...prev, params: { ...contourParamsOf(prev), [key]: value } } as never });
        });
        /*
         * ★ 2026-11-16 口径定稿：提取改成纯手动，所以这句话必须跟着改。
         *   原来写的是「正在按新参数重新提取…」—— 那是自动重提还在跑时的实话，
         *   现在删了自动重提，再说这句就是**骗用户**（参数存下了，但轮廓没重算）。
         *   改成陈述事实 + 指路。
         */
        setNotice("参数已存下 · 点「提取轮廓」按新参数生效");
    };

    /** 改 mm 尺寸（比例锁联动另一边；**几何不动**，源项目口径） */
    /**
     * ★ GB-16 本图手动校准：选中轮廓摆正后的长边 = longMm → 整张图一个比例（mm/px），存帧上。
     *   校准后本图所有轮廓按它出真实尺寸，行尺寸只做核对（用户 2026-11-26：一张图一个比例）。
     */
    const calibrateFrame = (longMm: number) => {
        if (!editable || !active) return;
        const frame = frameOfContour(frames, active.id);
        if (!frame) return;
        const mmPerPx = calibrationOf(active, longMm);
        if (!mmPerPx) {
            setNotice("校准失败：先填这条轮廓长边的实际 mm（> 0）");
            return;
        }
        doc.updateNode(node.id, (cur) => withFramePatch(cur, frame.id, { calibration: { mmPerPx, contourId: active.id, longMm } }));
        setCalibDraft("");
        setNotice(`已按「${nameOf(active, contours.indexOf(active))}」长边 ${longMm} mm 校准本图 · 本图轮廓尺寸都按这个比例算，行尺寸只做核对`);
    };
    const clearCalibration = () => {
        if (!editable || !active) return;
        const frame = frameOfContour(frames, active.id);
        if (!frame?.calibration) return;
        doc.updateNode(node.id, (cur) => withFramePatch(cur, frame.id, { calibration: null }));
        setNotice("已清除本图校准 · 改回按行尺寸长边定比例");
    };

    const onSize = (key: "width" | "height", raw: string) => {
        if (!editable || !active) return;
        const value = Math.max(0, Number(raw) || 0);
        const next = resizeContourMm(active, key === "width" ? { width: value } : { height: value }, aspectLocked);
        patchOne(active.id, next);
    };

    /* ── 重新提取（全部帧）── */
    const onReExtract = async () => {
        if (!editable || busy) return;
        setBusy(true);
        setNotice("");
        try {
            const res = await extractContoursIntoNode({
                node,
                port,
                params: contourParamsOf(data),
                rowGroups,
            });
            if (res.kind === "no-source") setNotice("还没有底图：请从模板图片、核对表或用料表连线过来");
            else if (res.kind === "failed") setNotice(`提取失败：${res.reason}`);
            else if (res.contours === 0) setNotice("这些图上没找到闭合轮廓（可调「最小碎片 / 前景判定」后重试）");
            else setNotice(`已提取 ${res.contours} 条 · ${res.frames} 张图${res.paired ? ` · 绑定 ${res.paired} 行` : ""}`);
        } finally {
            setBusy(false);
        }
    };

    /*
     * ★ 2026-11-16 口径定稿（用户：「提取轮廓也改为用户手动点击，语义统一」）：
     *   删掉"参数/底图指纹变化 → 防抖 400ms 自动重提"的 effect。
     *   原来这里 + derivers/contour.ts 的任务声明，合起来造成"连上图就自己出轮廓、
     *   改了参数自己重算"，而「生成轮廓」却是手动的 —— 同一张卡两种语义，用户分不清
     *   什么时候系统动、什么时候自己动。现在统一：底部两颗按钮都是纯手动。
     *   改了参数不再自动重算，提示语也相应改成"点提取生效"（见 onParam）。
     */

    /** 手动模式：点在预览上的位置 → 该帧最近那条边所在的轮廓 → 转正那条边 */
    const onPickEdge = (frameId: string, point: { x: number; y: number }, unitPerScreenPx: number) => {
        if (!editable) return;
        const frame = frames.find((f) => f.id === frameId);
        if (!frame) return;
        const list = (frame.contours ?? []) as ContourData[];
        /* 命中半径：屏幕恒定 12px 手感 → 图像像素。
           ★ 必须用 unitPerScreenPx（预览 SVG 的 CTM 比例，见 ContourPreview 注释：
             "不能直接用 doc.scale —— 预览框把整张图缩到 ~170px 高，图像单位与
             屏幕像素的比例由这张 SVG 的 CTM 决定，跟画布缩放不是一回事"）。
             旧写法 PICK_RADIUS/doc.scale 在预览里算出的半径差一个数量级
             （3072px 图缩进 170px 框：正确 ≈217 图像像素，旧式 ≈12）→ 拉直不灵敏。
             与钢笔/选择模式的 hitRadius(屏幕px × unitPerScreenPx) 同一口径（usePenTool.ts:87）。 */
        const maxDist = PICK_RADIUS_SCREEN_PX * Math.max(unitPerScreenPx, 1e-6);
        let best: { contour: ContourData; dist: number } | null = null;
        for (const c of list) {
            const near = nearestOnContour(c.points ?? [], point.x, point.y, contourIsClosed(c));
            if (near && (!best || near.dist < best.dist)) best = { contour: c, dist: near.dist };
        }
        if (!best || best.dist > maxDist) return setNotice("没点到轮廓边：靠近某条边再点一下");
        const targetId = best.contour.id;
        const res = alignContourAtPoint(best.contour, point, maxDist);
        if (!res.ok) return setNotice(res.reason === "too-far" ? "没点到轮廓边：靠近某条边再点一下" : "这条轮廓点太少，无法拉直");
        writeFrameContours(frame.id, list.map((c) => (c.id === targetId ? res.contour : c)), { activeId: targetId });
        setNotice(`已把该边转正（${Math.abs(res.rotationDeg).toFixed(1)}°）· 可继续点其它边`);
    };

    /* ── 状态胶囊（多帧汇总）── */
    const statusInfo = (() => {
        if (!frames.length) return { text: "未接底图", tone: "muted" as const };
        if (stats.failed && !stats.contours) return { text: "提取失败", tone: "error" as const };
        if (busy || stats.pending === frames.length) return { text: "提取中", tone: "muted" as const };
        if (!stats.hasBind) return { text: `${stats.contours} 条 · ${frames.length} 图`, tone: "muted" as const };
        if (stats.withBox === 0) return { text: `已绑 ${stats.paired} · 无定位框`, tone: "warn" as const };
        if (stats.unpaired === 0 && stats.skipped === 0) return { text: `已绑 ${stats.paired}/${stats.parts}`, tone: "ok" as const };
        return { text: `已绑 ${stats.paired}/${stats.parts} · 未绑 ${stats.unpaired}`, tone: "warn" as const };
    })();

    const note = notice
        /*
         * ★ 2026-11-16 口径定稿：提取改为纯手动，这句必须改。
         *   原来写「底图已更换 · 正在自动更新轮廓…」—— 那是自动重提还在跑时的实话。
         *   现在没有自动重提了，再说这句就是**谎话**：用户会干等，而系统什么也不会做。
         *   改成陈述事实 + 指路（mismatch 就是"轮廓还是旧图的"，要点「提取轮廓」）。
         */
        || (mismatch ? "底图已更换 · 轮廓仍是旧图的，点「提取轮廓」更新" : "")
        || (staleCount
            ? `${staleCount} 条轮廓绑的行已失效（行被删、表断线或重新识别换了号）${
                  rebindable.length ? ` · ${rebindable.length} 条能按内容接回，点「接回」或在「部件」里逐条确认` : " · 在「部件」里改绑或解绑"
              }`
            : "")
        || (alignMode === "manual" ? "手动拉直：点轮廓上的某条边即转正" : "")
        || (active ? `已选中：${nameOf(active, contours.indexOf(active))}` : "点预览或「轮廓」里的条目选中");

    /** 预览帧模型（把业务帧映射成组件要的形状） */
    const previewFrames: ContourPreviewFrame[] = frames.map((frame) => ({
        id: frame.id,
        imagePath: frame.source?.path,
        imageMimeType: frame.source?.mimeType,
        imageWidth: frame.imageWidth,
        imageHeight: frame.imageHeight,
        contours: (frame.contours ?? []) as ContourData[],
        note:
            frame.status === "failed"
                ? frame.error || "提取失败（调参数会自动重试）"
                : frame.imageWidth > 0
                  ? undefined
                  : "等待提取…",
    }));

    /** 参数控件 */
    const paramCell = (key: keyof ContourParams) => {
        const spec = CONTOUR_PARAM_SPECS.find((s) => s.key === key)!;
        const isSelect = spec.control === "select" && spec.options;
        return (
            <label key={key} title={spec.hint} {...V}>
                <span {...V}>
                    {spec.label}
                    {spec.unit ? `（${spec.unit}）` : ""}
                </span>
                {isSelect ? (
                    <select value={params[key]} disabled={!editable} onChange={(e) => onParam(key, Number(e.target.value))} {...V}>
                        {spec.options!.map((o) => (
                            <option key={o} value={o}>
                                {o}
                            </option>
                        ))}
                    </select>
                ) : (
                    <input
                        type="number"
                        value={params[key]}
                        min={spec.min}
                        max={spec.max}
                        step={spec.step}
                        disabled={!editable}
                        onChange={(e) => onParam(key, Number(e.target.value))}
                        {...V}
                    />
                )}
            </label>
        );
    };

    /** 文本字段（只改标量，几何不动） */
    /** @param readOnlyHint ★ 2026-11-27 已绑定时名称跟行走：只读 + 说明原因（与 numCell 同一做法）*/
    const textCell = (title: string, value: string, onChange: (raw: string) => void, readOnlyHint?: string) => (
        <label title={readOnlyHint} {...V}>
            <span {...V}>{title}</span>
            <input type="text" value={value} disabled={!editable || !!readOnlyHint} onChange={(e) => onChange(e.target.value)} {...V} />
        </label>
    );
    /** 数字字段 */
    const numCell = (
        title: string,
        value: number,
        onChange: (raw: string) => void,
        step = 1,
        lockedSlot?: React.ReactNode,
        /** ★ GB-16 已绑定时尺寸/数量跟行走：只读 + 说明原因 */
        readOnlyHint?: string,
    ) => (
        <label title={readOnlyHint} {...V}>
            <span {...V}>
                {title}
                {lockedSlot}
            </span>
            <input
                type="number"
                min={0}
                step={step}
                value={value}
                disabled={!editable || !!readOnlyHint}
                onChange={(e) => onChange(e.target.value)}
                {...V}
            />
        </label>
    );

    /** 一帧的轮廓行（多帧时按帧分组显示） */
    const renderFrameRows = (frame: BusinessContourFrame) => {
        const list = (frame.contours ?? []) as ContourData[];
        return (
            <div key={frame.id} className="contour-layers" {...V}>
                {frames.length > 1 ? (
                    <div className="contour-frame-caption" {...V}>
                        {frameLabelOf(frame.source) || "未命名图"} · {list.length} 条
                    </div>
                ) : null}
                {frame.id === activeFrame?.id && frameAnomalies.length ? (
                    confirmCleanup ? (
                        <StageConfirmBar
                            text={`将删除本图 ${frameAnomalies.length} 条异常轮廓（过小/尖角或空大框），可撤销`}
                            confirmLabel={`删除 ${frameAnomalies.length} 条`}
                            onCancel={() => setConfirmCleanup(false)}
                            onConfirm={() => {
                                cleanupAnomalies(frameAnomalies.map((item) => item.id));
                                setConfirmCleanup(false);
                            }}
                        />
                    ) : (
                        <div className="stage-confirm-bar is-inline" {...V}>
                            <span className="stage-confirm-text" {...V}>
                                {frameAnomalies.length} 条异常（过小/尖角或空大框）
                            </span>
                            <button type="button" className="node-label-btn" onClick={() => setConfirmCleanup(true)} {...V}>
                                清理 {frameAnomalies.length} 条异常
                            </button>
                        </div>
                    )
                ) : null}
                {frame.id === activeFrame?.id && list.length && editable ? (
                    <div className="stage-confirm-bar is-inline" {...V}>
                        {/* ★ 2026-11-30 用户：「整理锚点这个 UI 不要了，直接后台默认自动即可」
                            —— 精简已在提取链路（algo/simplify.ts）默认跑完：自适应 ε 既删像素台阶
                               又保浅剪口/凸角（单调凸起判据）。这里只留锚点数作为结果反馈。 */}
                        <span className="stage-confirm-text" {...V}>
                            本图 {list.reduce((n, c) => n + (c.points?.length ?? 0) + (c.holes ?? []).reduce((m, h) => m + h.length, 0), 0)} 个锚点
                        </span>
                    </div>
                ) : null}
                {list.length === 0 ? (
                    <div className="contour-block-empty" {...V}>
                        {frame.status === "failed" ? "这张图提取失败" : "这张图还没提出轮廓"}
                    </div>
                ) : (
                    list.map((c, i) => {
                        const bt = bindText(c, rows);
                        const vb = contourThumbViewBox(c);
                        const d = contourPathD(c);
                        return (
                            <div
                                key={c.id}
                                className={`contour-layer-row${c.id === activeId ? " on" : ""}${linkedContourIds.has(c.id) ? " is-linked" : ""}${frameAnomalyIds.has(c.id) ? " is-anomaly" : ""}`}
                                onClick={() => selectContour(c.id)}
                                title={`${nameOf(c, i)} · ${contourSizeText(c)}${frameAnomalyIds.has(c.id) ? ` · 异常：${anomalyLabel(frameAnomalies.find((item) => item.id === c.id)!.kind)}` : ""}`}
                                {...V}
                            >
                                <span className="contour-thumb" {...V}>
                                    {vb && d ? (
                                        /**
                                         * 缩略图也画**描边路径**（用户 2026-11-08：「不应该是像素」，第 1 项也要）
                                         * vectorEffect=non-scaling-stroke：缩略图 viewBox 与形状尺寸差很多，
                                         * 不锁屏幕线宽的话小形状的线会粗到糊成一团。
                                         * 用户口径 2026-11-09：preserveAspectRatio 用 **xMinYMid**（左对齐）——
                                         * vb 是形状自身 bbox（非正方形），18px 方格内默认会居中 → 各行左边缘参差不齐。
                                         */
                                        <svg viewBox={vb} preserveAspectRatio="xMinYMid meet" aria-hidden="true" {...V}>
                                            <path
                                                d={d}
                                                fill="none"
                                                strokeWidth={1}
                                                strokeLinejoin="round"
                                                vectorEffect="non-scaling-stroke"
                                                style={{ stroke: String(c.color ?? "") || CONTOUR_DEFAULT_STROKE }}
                                                {...V}
                                            />
                                        </svg>
                                    ) : (
                                        <i style={{ background: String(c.color ?? "") || CONTOUR_DEFAULT_STROKE }} {...V} />
                                    )}
                                </span>
                                <b {...V}>{nameOf(c, i)}</b>
                                {bt.qty > 1 ? <em {...V}>×{bt.qty}</em> : null}
                                <span className={`tone-${bt.tone}`} {...V}>{bt.text}</span>
                                <button
                                    type="button"
                                    title={c.visible === false ? "显示" : "隐藏"}
                                    aria-label={c.visible === false ? "显示" : "隐藏"}
                                    className="contour-icon-btn"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        patchOne(c.id, { visible: c.visible === false });
                                    }}
                                    dangerouslySetInnerHTML={{ __html: c.visible === false ? CONTOUR_ICONS.EYE_OFF : CONTOUR_ICONS.EYE }}
                                    {...V}
                                />
                                <button
                                    type="button"
                                    title={c.locked ? "解锁" : "锁定"}
                                    aria-label={c.locked ? "解锁" : "锁定"}
                                    className={`contour-icon-btn${c.locked ? " on" : ""}`}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        patchOne(c.id, { locked: !c.locked });
                                    }}
                                    dangerouslySetInnerHTML={{ __html: CONTOUR_ICONS.LOCK }}
                                    {...V}
                                />
                                <button
                                    type="button"
                                    title="复制这条轮廓"
                                    aria-label="复制这条轮廓"
                                    className="contour-icon-btn"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        copyContour(c);
                                    }}
                                    dangerouslySetInnerHTML={{ __html: CONTOUR_ICONS.COPY }}
                                    {...V}
                                />
                                <button
                                    type="button"
                                    title="删除这条轮廓"
                                    aria-label="删除这条轮廓"
                                    className="contour-icon-btn danger"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        deleteContour(c.id);
                                    }}
                                    dangerouslySetInnerHTML={{ __html: CONTOUR_ICONS.TRASH }}
                                    {...V}
                                />
                            </div>
                        );
                    })
                )}
            </div>
        );
    };

    return (
        <>
        <BizPanelShell
            className="contour-card"
            icon={QUICK_MENU_ICONS.IMAGE_COMPARE}
            title={node.title || "轮廓"}
            status={statusInfo.text}
            statusTone={statusInfo.tone}
            media={
                <>
                    {/**
                     * 多图跳转：用项目现成的分段控件（.biz-panel-seg，数值同 .llm-mode-switch：
                     * 轨道 gap2/padding3/radius10/--canvas-param-fill，按钮 h25/radius7，选中 --solid）
                     * 名称 = 用户上传的文件名（frameLabelOf 去掉哈希后缀），不是"第 N 张图"。
                     */}
                    {frames.length > 1 ? (
                        <div className="contour-frame-switch biz-panel-seg" {...V}>
                            {frames.map((frame) => (
                                <button
                                    key={frame.id}
                                    type="button"
                                    className={frame.id === activeFrame?.id ? "on" : ""}
                                    title={frame.source?.path}
                                    onClick={() => selectFrame(frame.id)}
                                    {...V}
                                >
                                    <em {...V}>{frameLabelOf(frame.source) || "未命名图"}</em>
                                </button>
                            ))}
                        </div>
                    ) : null}

                    {/* ① 预览（当前帧；固定高度、不参与滚动） */}
                    <div className="contour-preview-box" {...V}>
                        <ContourPreview
                            frames={previewFrames}
                            activeFrameId={activeFrame?.id ?? null}
                            activeId={activeId}
                            linkedIds={linkedContourIds}
                            onSelect={editable ? selectContour : undefined}
                            onPickPoint={editable && alignMode === "manual" ? onPickEdge : undefined}
                            /* ★卡内预览**不再**挂绘制表面（用户 2026-11-13 反馈
                               "在卡片内操作体验很差"，改为全屏面板 PenDrawOverlay）。
                               这里保持 null：两个实例共用同一控制器会重复收事件。 */
                            pen={null}
                            frameHeight={PREVIEW_HEIGHT_PX}
                            emptyText={
                                doc.connections().some((c) => c.to === node.id)
                                    ? "已连线，但上游卡片里还没有图纸 · 请先给上游上传图片"
                                    : "还没有底图 · 从模板图片、核对表或用料表连线过来"
                            }
                        />
                    </div>

                    {/* ② 滚动区：三个胶囊开关块 */}
                    <div className="contour-scroll" {...V}>
                        <Block icon={CONTOUR_ICONS.PARAMS} title="参数" extra={frames.length > 1 ? `全 ${frames.length} 张图共用` : ""} open={openParams} onToggle={() => setOpenParams((v) => !v)}>
                            <div className="contour-grid" {...V}>
                                {paramCell("threshold")}
                                {paramCell("minArea")}
                                {paramCell("simplifyPx")}
                                {paramCell("matteTolerance")}
                                {paramCell("matteFeather")}
                            </div>
                        </Block>

                        <Block
                            icon={CONTOUR_ICONS.LAYERS}
                            title="轮廓"
                            extra={`${frameContours.length} 条${frames.length > 1 ? ` · 共 ${stats.contours}` : ""}${rows.length && frameContours.length ? ` · 已绑 ${boundInFrame}/${frameContours.length}` : ""}`}
                            open={openLayers}
                            onToggle={() => setOpenLayers((v) => !v)}
                        >
                            {!activeFrame ? (
                                <div className="contour-block-empty" {...V}>还没有轮廓</div>
                            ) : (
                                renderFrameRows(activeFrame)
                            )}
                        </Block>

                        <Block
                            icon={CONTOUR_ICONS.PART}
                            title="部件"
                            extra={active ? nameOf(active, contours.indexOf(active)) : "未选中"}
                            open={openParts}
                            onToggle={() => setOpenParts((v) => !v)}
                        >
                            {!active ? (
                                <div className="contour-block-empty" {...V}>先在预览或「轮廓」里点一条，再来改属性</div>
                            ) : (
                                <>
                                    <div className="contour-grid" {...V}>
                                        {/*
                                         * ★ 2026-11-16 手动绑定行（用户口径：未绑定有两种，一种重提取、一种后绑）。
                                         *   候选就是上游**活着的行**（rows 来自核对表/用料表）；
                                         *   选了即写 partRowId + 灌行数据，几何不动。
                                         *   ⚠ 改下面的「物料」文本**不等于绑定** —— 排版靠 partRowId 拿几何，
                                         *      只改名不改身份，排版依然找不到这个零件（这是本项目最容易踩的假成功）。
                                         */}
                                        <label {...V}>
                                            <span {...V}>绑定行</span>
                                            <select
                                                value={activePart?.partKey ?? String((active as { partRowId?: string }).partRowId ?? "")}
                                                disabled={!editable}
                                                title={
                                                    activePart
                                                        ? partOptionLabel(activePart)
                                                        : rows.length
                                                          ? "指定这条轮廓属于核对表/用料表的哪一行 · 选中后名称/尺寸/数量按该行生成（几何不变）"
                                                          : "上游没有行数据：连核对表或用料表才能绑定"
                                                }
                                                onChange={(e) => bindRow(e.target.value)}
                                                {...V}
                                            >
                                                <option value="">{rows.length ? "未绑定（选一行绑上）" : "没有可绑的行"}</option>
                                                {/* ★ 2026-11-24 多张图的行按图分组（零件名常相似，平铺分不清归属）；只有一组时照旧平铺 */}
                                                {partGroups.length > 1
                                                    ? partGroups.map((g) => (
                                                          <optgroup key={g.ownerNodeId} label={`${g.title}（${g.rows.length} 行）`}>
                                                              {g.parts.map(partOption)}
                                                          </optgroup>
                                                      ))
                                                    : parts.map(partOption)}
                                            </select>
                                        </label>
                                        {(() => {
                                            /* ★ 2026-11-27 已绑定：名称 / 物料 = 行的当前值（实时、只读）；未绑定 / 行失效：卡上自己的，可改 */
                                            const names = partInputOf(active);
                                            const lock = names.bound ? "已绑定行：名称跟着核对表这一行走，要改请改行数据" : undefined;
                                            return (
                                                <>
                                                    {textCell("名称", names.label, (raw) => patchOne(active.id, { label: raw }), lock)}
                                                    {textCell("物料", names.partName, (raw) => patchOne(active.id, { partName: raw }), lock)}
                                                </>
                                            );
                                        })()}
                                        {(() => {
                                            /*
                                             * ★ GB-16 已绑定：数量 = 行合计（实时）、宽/高 = 行尺寸（实时）—— 只读，改行数据才改它；
                                             *   未绑定：卡上的数量、宽/高照旧可填（宽/高 = 没校准时定比例 + 核对用的参考尺寸）。
                                             */
                                            const input = partInputOf(active);
                                            const lock = input.bound ? "已绑定行：跟着核对表这一行走，要改请改行数据" : undefined;
                                            const w = input.bound ? input.opts.ref?.wMm ?? 0 : Number(active.physicalWidth ?? 0);
                                            const h = input.bound ? input.opts.ref?.hMm ?? 0 : Number(active.physicalHeight ?? 0);
                                            return (
                                                <>
                                                    {numCell(
                                                        "数量",
                                                        input.qty,
                                                        (raw) => patchOne(active.id, { copyCount: Math.max(1, Math.round(Number(raw) || 1)) }),
                                                        1,
                                                        undefined,
                                                        lock,
                                                    )}
                                                    {numCell(input.bound ? "行宽 mm" : "宽 mm", w, (raw) => onSize("width", raw), 0.1, undefined, lock)}
                                                    {numCell(
                                                        input.bound ? "行高 mm" : "高 mm",
                                                        h,
                                                        (raw) => onSize("height", raw),
                                                        0.1,
                                                        input.bound ? undefined : (
                                                            <button
                                                                type="button"
                                                                className={`contour-aspect-lock${aspectLocked ? " on" : ""}`}
                                                                title={aspectLocked ? "已锁定宽高比（改一边另一边跟着变）" : "未锁定（改哪边就只改哪边）"}
                                                                aria-label="锁定宽高比"
                                                                onClick={(e) => {
                                                                    e.preventDefault();
                                                                    e.stopPropagation();
                                                                    setAspectLocked((v) => !v);
                                                                }}
                                                                {...V}
                                                            >
                                                                {aspectLocked ? "锁定" : "自由"}
                                                            </button>
                                                        ),
                                                        lock,
                                                    )}
                                                </>
                                            );
                                        })()}
                                    </div>

                                    {/* ★ GB-16 P2 当前轮廓的绑定失效：说清楚，给「改绑到建议行 / 解绑」两条路（不自动写）*/}
                                    {(() => {
                                        const st = bindingStateOf(active, rows);
                                        if (st.state !== "stale") return null;
                                        const sug = st.suggestion;
                                        return (
                                            <div className="contour-meta" {...V}>
                                                <span {...V}>绑定失效</span>
                                                <b className="warn" title="这条轮廓绑的行已不在上游表里（被删、断线或重新识别换了号）。绑定保留着，等你决定" {...V}>
                                                    {sug ? `建议改绑到：${partOptionLabel(sug)}` : "找不到内容一致的行，请在上面「绑定行」里选，或解绑"}
                                                </b>
                                                {sug ? (
                                                    <button type="button" className="contour-aspect-lock" disabled={!editable} onClick={() => bindRow(sug.partKey)} {...V}>
                                                        改绑
                                                    </button>
                                                ) : null}
                                            </div>
                                        );
                                    })()}
                                    {/* ★ 2026-11-24 绑的是拆分零件 → 写明几行、合计与明细（只显示，不校验）*/}
                                    {activePart && activePart.rows.length > 1 ? (
                                        <div className="contour-meta" {...V}>
                                            <span {...V}>已绑定</span>
                                            <b {...V}>{`${activePart.rows.length} 行，合计 ${activePart.total}（${activePart.qtys.join("+")}）`}</b>
                                            {activePart.inferred ? <em {...V}>推断</em> : null}
                                        </div>
                                    ) : null}
                                    {/* 核对表投递的两项信息（源项目显示在尺寸旁，不能少） */}
                                    <div className="contour-meta" {...V}>
                                        <span {...V}>核对表尺寸</span>
                                        <b {...V}>{String((active as { sizeText?: string }).sizeText ?? "").trim() || "—"}</b>
                                        <span {...V}>几何尺寸</span>
                                        {(() => {
                                            /*
                                             * ★ GB-16 几何是尺寸的唯一来源：摆正 → 外接框 → 按校准（或行尺寸长边）出 mm，
                                             *   再与行尺寸核对（宽高可互换，容差 max(±2%, ±3mm)）。与排版卡、导出 DXF 同一个 partShapeOf。
                                             */
                                            const res = partShapeOf(active, partInputOf(active).opts);
                                            if (!res.ok) {
                                                return (
                                                    <b className="bad" title="既没校准本图、也没有尺寸可定比例：不知道多大，排版与导出都会跳过它" {...V}>
                                                        {res.reason === "uncalibrated" ? "不知道多大 · 校准本图或填尺寸" : "轮廓无效"}
                                                    </b>
                                                );
                                            }
                                            const { shape } = res;
                                            const r = (v: number) => Math.round(v * 10) / 10;
                                            const from = shape.scaleFrom === "calibration" ? "按本图校准" : shape.scaleFrom === "row" ? "按行尺寸长边" : "按卡上长边";
                                            const bad = !!shape.check && !shape.check.ok;
                                            return (
                                                <b
                                                    className={bad ? "warn" : undefined}
                                                    title={
                                                        bad
                                                            ? "几何与行尺寸超出容差（±2% 或 ±3mm 取大）：照常按几何排版/导出。多半是图拍斜或轮廓描错 → 修轮廓；行写错 → 改行"
                                                            : "几何外框（摆正后）与行尺寸一致"
                                                    }
                                                    {...V}
                                                >
                                                    {`${r(shape.wMm)} × ${r(shape.hMm)} mm（${from}）${shape.check ? ` · ${sizeCheckText(shape.check)}` : ""}`}
                                                </b>
                                            );
                                        })()}
                                        {/* ★ 2026-12-19 手动「拉伸到参考尺寸」：独占一整行（与 em.warn 同网格布局），逐条确认 */}
                                        {(() => {
                                            const res = partShapeOf(active, partInputOf(active).opts);
                                            if (!res.ok || !res.shape.check || res.shape.check.ok) return null;
                                            const { shape } = res;
                                            const chk = shape.check!;
                                            const target = shape.wMm >= shape.hMm ? { w: chk.refLong, h: chk.refShort } : { w: chk.refShort, h: chk.refLong };
                                            const r = (v: number) => Math.round(v * 10) / 10;
                                            if (confirmStretchId !== active.id) {
                                                return (
                                                    <button
                                                        type="button"
                                                        className="contour-stretch-ask"
                                                        disabled={!editable}
                                                        title="把这条轮廓的真实几何非等比拉伸到参考尺寸（逐条手动确认，不是全局强制）"
                                                        onClick={() => setConfirmStretchId(active.id)}
                                                        {...V}
                                                    >
                                                        拉伸到参考尺寸
                                                    </button>
                                                );
                                            }
                                            return (
                                                <div className="contour-stretch-confirm" {...V}>
                                                    <em className="warn" {...V}>
                                                        {`会把这条轮廓非等比拉伸成 ${r(target.w)} × ${r(target.h)} mm —— 圆角/孔/斜边会跟着变形失真，仅用于你已确认参考尺寸对、轮廓形状可以牺牲精度的个例`}
                                                    </em>
                                                    <button
                                                        type="button"
                                                        disabled={!editable}
                                                        onClick={() => {
                                                            resizeContours(active.id, target.w, target.h);
                                                            setConfirmStretchId(null);
                                                            setNotice(`已把这条轮廓拉伸到 ${r(target.w)} × ${r(target.h)} mm（非等比，几何已改变）`);
                                                        }}
                                                        {...V}
                                                    >
                                                        确认拉伸
                                                    </button>
                                                    <button type="button" onClick={() => setConfirmStretchId(null)} {...V}>
                                                        取消
                                                    </button>
                                                </div>
                                            );
                                        })()}
                                        {String((active as { sizeHint?: string }).sizeHint ?? "").trim() ? (
                                            <em className="warn" {...V}>{String((active as { sizeHint?: string }).sizeHint)}</em>
                                        ) : null}
                                    </div>

                                    {/* ★ GB-16 本图校准（一张图一个比例；合成帧本身就是按行尺寸生成的，不需要校准）*/}
                                    {(() => {
                                        const frame = frameOfContour(frames, active.id);
                                        if (!frame || frame.source?.synthetic) return null;
                                        const cal = frame.calibration;
                                        const byName = cal ? (() => {
                                            const c = ((frame.contours ?? []) as ContourData[]).find((x) => x.id === cal.contourId);
                                            return c ? nameOf(c, contours.indexOf(c)) : "已删除的轮廓";
                                        })() : "";
                                        return (
                                            <div className="contour-calib" {...V}>
                                                <span {...V}>本图校准</span>
                                                {cal ? <b title={`${cal.mmPerPx.toFixed(4)} mm/px`} {...V}>{`按「${byName}」长边 ${cal.longMm} mm`}</b> : <b {...V}>未校准（按行尺寸长边定比例）</b>}
                                                <input
                                                    type="number"
                                                    min={0}
                                                    step={0.1}
                                                    placeholder="长边 mm"
                                                    value={calibDraft}
                                                    disabled={!editable}
                                                    title="这条轮廓摆正后长边的实际尺寸（mm）"
                                                    onChange={(e) => setCalibDraft(e.target.value)}
                                                    {...V}
                                                />
                                                <button
                                                    type="button"
                                                    className="contour-aspect-lock"
                                                    disabled={!editable || !(Number(calibDraft) > 0)}
                                                    title="用这条轮廓的长边校准整张图（本图所有轮廓按这个比例出尺寸）"
                                                    onClick={() => calibrateFrame(Number(calibDraft))}
                                                    {...V}
                                                >
                                                    按这条校准
                                                </button>
                                                {cal ? (
                                                    <button type="button" className="contour-aspect-lock" disabled={!editable} title="清除本图校准" onClick={clearCalibration} {...V}>
                                                        清除
                                                    </button>
                                                ) : null}
                                            </div>
                                        );
                                    })()}

                                    <div className="contour-colors" {...V}>
                                        <span {...V}>描边色</span>
                                        {CONTOUR_COLOR_TOKENS.map(({ token, label }) => (
                                            <button
                                                key={label}
                                                type="button"
                                                className={`contour-swatch${String(active.color ?? "") === token ? " on" : ""}`}
                                                style={{ background: token || "var(--canvas-param-fill)" }}
                                                title={label}
                                                onClick={() => patchOne(active.id, { color: token })}
                                                {...V}
                                            />
                                        ))}
                                    </div>
                                    <div className="contour-colors" {...V}>
                                        <span {...V}>填充色</span>
                                        {CONTOUR_COLOR_TOKENS.map(({ token, label }) => (
                                            <button
                                                key={label}
                                                type="button"
                                                className={`contour-swatch${String(active.fillColor ?? "") === token ? " on" : ""}`}
                                                style={{ background: token || "var(--canvas-param-fill)" }}
                                                title={label}
                                                onClick={() => patchOne(active.id, { fillColor: token })}
                                                {...V}
                                            />
                                        ))}
                                        <button type="button" className="contour-swatch none" title="不填充" onClick={() => patchOne(active.id, { fillColor: "transparent" })} {...V} />
                                    </div>
                                </>
                            )}
                        </Block>
                    </div>
                </>
            }
            footerActions={
                /* 两个按钮并排靠右下（照截图）。图标全部来自项目自带运行键，不自绘。 */
                <span className="contour-footer-actions" {...V}>
                    {/*
                     * ★ 2026-11-16 语义定稿（用户）：几何来源做成**明说的二选一**。
                     *   「提取轮廓」= 从底图提取（有底图才可点）
                     *   「生成轮廓」= 按核对表/用料表的行生成标准矩形（无底图才可点）
                     *   不适用的那颗**禁用而不是隐藏** —— 隐藏会让人以为功能不存在，
                     *   禁用 + title 能同时解释"为什么另一颗不能点"。
                     */}
                    <button
                        type="button"
                        className="generation-card-run generation-card-graph-run"
                        disabled={!editable || busy || !underlay}
                        title={
                            underlay
                                ? busy
                                    ? "正在从底图提取…"
                                    : "从底图提取轮廓（参数改完后点这里生效）"
                                : "这张卡没有底图 · 连上模板图片（image 口）才能提取；只有数值的话用旁边的「生成轮廓」"
                        }
                        onClick={() => void onReExtract()}
                        {...V}
                    >
                        <span dangerouslySetInnerHTML={{ __html: GENERATOR_ICONS.GRAPH_RUN }} {...V} />
                        <b {...V}>{busy ? "提取中…" : "提取轮廓"}</b>
                    </button>
                    {rows.length > 0 ? (
                        <button
                            type="button"
                            className="generation-card-run"
                            disabled={!editable || underlay}
                            title={
                                underlay
                                    ? "已有底图 · 轮廓应从底图提取，不按行生成（断开底图连线才能用这个）"
                                    : `按核对表/用料表的行生成轮廓（读到 ${rows.length} 行）：取「环保板材 / 海绵」，尺寸用「尺寸」列（cm→mm），一个类别一张图`
                            }
                            onClick={generateSynthContours}
                            {...V}
                        >
                            <span dangerouslySetInnerHTML={{ __html: GENERATOR_ICONS.RUN }} {...V} />
                            <b {...V}>生成轮廓</b>
                        </button>
                    ) : null}
                    <button
                        type="button"
                        className="generation-card-run"
                        disabled={!editable}
                        title={alignMode === "auto" ? "当前：自动拉直（重新提取时系统自动摆正）· 点一下切到手动" : "当前：手动拉直（点轮廓上的某条边转正）· 点一下切到自动"}
                        onClick={toggleAlignMode}
                        {...V}
                    >
                        <span dangerouslySetInnerHTML={{ __html: GENERATOR_ICONS.RUN }} {...V} />
                        <b {...V}>{alignMode === "auto" ? "自动" : "手动"}</b>
                    </button>
                    {rebindable.length ? (
                        <button
                            type="button"
                            className="generation-card-run"
                            disabled={!editable}
                            title={`${rebindable.length} 条失效的绑定能按内容（名称 + 片名 + 尺寸）找到唯一的新行 · 点一下全部接回`}
                            onClick={rebindAll}
                            {...V}
                        >
                            <span dangerouslySetInnerHTML={{ __html: GENERATOR_ICONS.RUN }} {...V} />
                            <b {...V}>{`接回 ${rebindable.length}`}</b>
                        </button>
                    ) : null}
                    <button
                        type="button"
                        className="generation-card-run"
                        disabled={busy || exporting || exportableCount === 0}
                        title={
                            exportableCount === 0
                                ? contours.length
                                    ? "没有可导出的轮廓：轮廓被隐藏，或既没校准本图、也没有尺寸"
                                    : "还没有轮廓：先提取或生成"
                                : `导出 DXF（${exportableCount} 条，全部图）：按物料名称分文件，尺寸 = 几何按校准/行尺寸算出的真实 mm；多个文件打包成 型号.zip`
                        }
                        onClick={() => void onExportDxf()}
                        {...V}
                    >
                        <span dangerouslySetInnerHTML={{ __html: GENERATOR_ICONS.RUN }} {...V} />
                        <b {...V}>{exporting ? "导出中…" : "导出 DXF"}</b>
                    </button>
                </span>
            }
            note={note}
        />
        {/*
          钢笔全屏绘制面板（方案 B）。
          ★它 portal 到 .stage，**不在卡片内部** —— 卡片在 .camera-layer 的 transform 里，
            就地渲染会被画布缩放一起带歪（DropPanel 的展开态也是这个原因才 portal）。
          ★仅在 penActive 时打开；卡内小预览不再挂绘制表面（pen={null}），
            否则两个实例共用一个控制器会重复收事件。
        */}
        <PenDrawOverlay
            open={penActive}
            frames={previewFrames}
            activeFrameId={activeFrame?.id ?? null}
            activeId={activeId}
            linkedIds={linkedContourIds}
            onSelect={editable ? selectContour : undefined}
            pen={pen}
            note={frames.length > 1 ? `共 ${frames.length} 帧 · 正在画当前帧` : undefined}
            editable={editable}
            actions={{
                bindOptions,
                bindValueOf: (id) => {
                    const contour = frameContours.find((item) => item.id === id) ?? allContours(frames).find((item) => item.id === id);
                    const state = contour ? bindingStateOf(contour, rows) : null;
                    return state?.part?.partKey ?? String((contour as { partRowId?: string } | undefined)?.partRowId ?? "");
                },
                onBind: bindRows,
                onHide: (ids, visible) => patchMany(ids, { visible }),
                onLock: (ids, locked) => patchMany(ids, { locked }),
                onCopy: copyContours,
                onDelete: deleteContours,
                onTranslate: translateContours,
                onCleanup: cleanupAnomalies,
                onResize: resizeContours,
                onSpread: spreadContours,
                onMergeAsHole: mergeAsHole,
            }}
            mmPerPx={(() => {
                const cal = Number(activeFrame?.calibration?.mmPerPx) || 0;
                if (cal > 0) return cal;
                for (const contour of frameContours) {
                    const k = inferMmPerPx(contour, { ref: partInputOf(contour).opts.ref ?? null });
                    if (k && k > 0) return k;
                }
                return null;
            })()}
            onClose={() => doc.changeTool("select")}
        />
        </>
    );
}
