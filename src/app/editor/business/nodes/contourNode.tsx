/**
 * contourNode.tsx —— 轮廓卡片正文（**自动提取专用**；钢笔相关一律没有）
 *
 * ══ 布局（用户口径 2026-11-08 第三版）══
 *   header   ◈ 轮廓 ······ 状态胶囊
 *   media    ① 预览（固定高度 170，不参与滚动；点选/点边转正）
 *            ② 滚动区：三个**胶囊开关块**（参数 / 轮廓 / 部件），平时收起，滑开才出控件
 *   footer   [自动|手动 切换] ······ 提示 ······ [重新提取]（蓝底=一键运行同款）
 *
 * ★ 本条口径来源（都是用户原话，别再改回去）
 *   · 不要浮层 → 卡内分块（第三版）
 *   · 中间预览图，固定不滚
 *   · 按钮短文案；**描边宽度字段去掉**（唯一用途"描边转轮廓"已划给钢笔）
 *   · **重绑按钮去掉**："用户以后直接重取即可"
 *   · 自动 / 手拉 **合成一个切换按钮**，和「重新提取」一起放底部
 *   · 底部按钮用项目现成的运行键配色（深色 + 蓝底），图标复用 GENERATOR_ICONS
 *   · 轮廓列表要**显示轮廓形状**（每行小缩略轮廓，替代原来的色点）
 *   · 列表按钮用**图标**（本项目自绘 SVG，见 contourIcons.ts），复制也进列表
 *
 * ★ 折叠块照标的「胶囊滑块」的真实数值（.generation-public-*，亲读 CSS）：
 *   标题行高 30、grid 18px|1fr|28px、开关 27×16 圆角 999、滑块 12×12 开时 translate(11px)、
 *   展开体 padding 7px 0 2px 25px（与标题文字左对齐）。
 *
 * ★ 卡片高度固定（业务卡不吃 visualHeight 的"按内容撑高"分支），下半区溢出**卡内滚动**。
 */
import { useMemo, useState } from "react";

import { V } from "@/shared/scopes";
import { useBodyDoc } from "../../nodes/BodyContext";
import type { NodeBodyProps } from "../../nodes/bodyRegistry";
import { businessOf, withBusiness } from "../types";
import { QUICK_MENU_ICONS } from "../../quickMenuIcons";
import { GENERATOR_ICONS } from "../../nodes/generatorIcons";
import { BizPanelShell } from "../panel/BizPanelShell";
import { CONTOUR_ICONS } from "./contourIcons";
import { ContourPreview } from "../contour/ContourPreview";
import { CONTOUR_PARAM_SPECS, clampContourParam, contourParamsOf, type ContourParams } from "../contour/params";
import { extractContoursIntoNode } from "../contour/extract";
import { alignContourAtPoint } from "../contour/align";
import { contourSourceMismatch, resolveContourReviewRows } from "../contour/upstream-source";
import { bindingStateOf } from "../contour/row-binding";
import { contourPathD, contourThumbViewBox } from "../contour/render";
import { contourRectText, contourSizeText, removeContour, resizeContourMm, type ContourPropPatch } from "../contour/patch";
import { contourIsClosed, createCopiedContour } from "../contour/writeback";
import { nearestOnContour } from "../contour/algo/edge";
import type { ConnectionModel } from "../../nodes/demoConnections";
import type { ContourData } from "../contour/algo/contourPipeline";

/** 描边/填充的预设色板（8 色）。项目没有 antd ColorPicker，用色点替代 */
const PRESET_COLORS = ["#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#a855f7", "#14b8a6", "#64748b", "#111827"];

/** 手动拉直的命中半径（**屏幕像素**，按当前缩放换算成图像像素后再用） */
const PICK_RADIUS_SCREEN_PX = 12;

/** 预览区固定高度（px，屏幕像素）——"中间预览图"始终可见，不随下面内容滚动 */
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

/** 一条轮廓在列表里怎么称呼（名称 → 未命名序号） */
function contourName(contour: ContourData, index: number): string {
    const label = String(contour.label ?? "").trim();
    return label || `轮廓 ${index + 1}`;
}

/** 绑定状态的短文案（列表里用） */
function bindText(contour: ContourData, rows: readonly unknown[]): { text: string; tone: "ok" | "warn" | "muted" } {
    const state = bindingStateOf(contour, rows as never);
    if (state.state === "unbound") return { text: "未配对", tone: "muted" };
    if (state.state === "stale") return { text: "行已失效", tone: "warn" };
    return { text: "已绑", tone: "ok" };
}

/**
 * 胶囊开关块（结构照标的 `.generation-public-panel`）。
 * 标题行整行可点（含图标/标题/摘要），右侧开关是唯一"看得见的状态"。
 */
function Block(props: {
    icon: string;
    title: string;
    extra?: string;
    open: boolean;
    onToggle: () => void;
    children: React.ReactNode;
}) {
    const { icon, title, extra, open, onToggle, children } = props;
    return (
        <section className={`contour-block${open ? " on" : ""}`} {...V}>
            <div className="contour-block-head" onClick={onToggle} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onToggle(); }} {...V}>
                <span className="contour-block-icon" dangerouslySetInnerHTML={{ __html: icon }} {...V} />
                <div className="contour-block-title" {...V}>
                    <b {...V}>{title}</b>
                    {extra ? <small {...V}>{extra}</small> : null}
                </div>
                <button
                    type="button"
                    role="switch"
                    aria-checked={open}
                    aria-label={`${title}面板`}
                    onClick={(e) => {
                        e.stopPropagation();
                        onToggle();
                    }}
                    {...V}
                >
                    <em {...V} />
                </button>
            </div>
            {open ? <div className="contour-block-body" {...V}>{children}</div> : null}
        </section>
    );
}

export function ContourNode({ node }: NodeBodyProps) {
    const doc = useBodyDoc();
    const editable = doc.editable(node.id);

    const data = businessOf(node)?.contour;
    const contours = (data?.contours ?? []) as ContourData[];
    const activeId = data?.activeId ?? null;
    const active = contours.find((c) => c.id === activeId) ?? null;
    const status = data?.status ?? "idle";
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

    const port = useMemo(() => ({ updateNode: doc.updateNode }), [doc]);

    const rows = useMemo(() => {
        const info = resolveContourReviewRows(doc.allNodes(), asConnections(doc.connections()), node.id);
        return info?.rows ?? [];
    }, [doc, node.id, data?.sourceKey]);

    const mismatch = useMemo(
        () => contourSourceMismatch(node, doc.allNodes(), asConnections(doc.connections()), node.id),
        [doc, node, data?.sourceKey, data?.status],
    );

    const staleCount = useMemo(
        () => contours.filter((c) => bindingStateOf(c, rows as never).state === "stale").length,
        [contours, rows],
    );

    /* ── 写节点（都走 doc.updateNode 单入口）── */
    const writeContours = (next: ContourData[], extra?: { activeId?: string | null }) => {
        doc.updateNode(node.id, (cur) => {
            const prev = businessOf(cur)?.contour;
            if (!prev) return cur;
            return withBusiness(cur, {
                contour: { ...prev, contours: next as never, ...(extra && "activeId" in extra ? { activeId: extra.activeId ?? null } : {}) },
            });
        });
    };
    const patchOne = (id: string, patch: ContourPropPatch) => writeContours(contours.map((c) => (c.id === id ? ({ ...c, ...patch } as ContourData) : c)));
    const selectContour = (id: string) => writeContours(contours, { activeId: id });
    const copyContour = (source: ContourData) => {
        const copy = createCopiedContour(source, contours.length);
        writeContours([...contours, copy], { activeId: copy.id });
        setNotice("已复制这条轮廓（继承零件信息，位置偏移 12px）");
    };
    const deleteContour = (id: string) => {
        const res = removeContour(contours, id, activeId);
        writeContours(res.contours, { activeId: res.activeContourId });
        setNotice("已删除该条轮廓");
    };
    const toggleAlignMode = () => {
        if (!editable) return;
        const next = alignMode === "auto" ? "manual" : "auto";
        doc.updateNode(node.id, (cur) => {
            const prev = businessOf(cur)?.contour;
            if (!prev) return cur;
            return withBusiness(cur, { contour: { ...prev, alignMode: next } });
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
            return withBusiness(cur, { contour: { ...prev, params: { ...contourParamsOf(prev), [key]: value } } });
        });
        setNotice("参数已改 · 点「重新提取」生效");
    };

    /** 改 mm 尺寸（比例锁联动另一边；**几何不动**，源项目口径） */
    const onSize = (key: "width" | "height", raw: string) => {
        if (!editable || !active) return;
        const value = Math.max(0, Number(raw) || 0);
        const next = resizeContourMm(active, key === "width" ? { width: value } : { height: value }, aspectLocked);
        patchOne(active.id, next);
    };

    /* ── 重新提取 ── */
    const onReExtract = async () => {
        if (!editable || busy) return;
        setBusy(true);
        setNotice("");
        try {
            const info = resolveContourReviewRows(doc.allNodes(), asConnections(doc.connections()), node.id);
            const res = await extractContoursIntoNode({ node, port, params: contourParamsOf(data), rows: info?.rows ?? null });
            if (res.kind === "no-source") setNotice("还没有底图：请从模板图片或核对表连线过来");
            else if (res.kind === "failed") setNotice(`提取失败：${res.reason}`);
            else if (res.contours === 0) setNotice("这张图上没找到闭合轮廓（可调「最小碎片 / 前景判定」后重试）");
            else setNotice(`已提取 ${res.contours} 条${res.paired ? ` · 绑定 ${res.paired} 行` : ""}`);
        } finally {
            setBusy(false);
        }
    };

    /** 手动模式：点在预览上的位置 → 最近那条边所在的轮廓 → 转正那条边 */
    const onPickEdge = (point: { x: number; y: number }) => {
        if (!editable) return;
        const maxDist = PICK_RADIUS_SCREEN_PX / Math.max(doc.scale || 1, 0.01);
        let best: { contour: ContourData; dist: number } | null = null;
        for (const c of contours) {
            const near = nearestOnContour(c.points ?? [], point.x, point.y, contourIsClosed(c));
            if (near && (!best || near.dist < best.dist)) best = { contour: c, dist: near.dist };
        }
        if (!best || best.dist > maxDist) return setNotice("没点到轮廓边：靠近某条边再点一下");
        const targetId = best.contour.id;
        const res = alignContourAtPoint(best.contour, point, maxDist);
        if (!res.ok) return setNotice(res.reason === "too-far" ? "没点到轮廓边：靠近某条边再点一下" : "这条轮廓点太少，无法拉直");
        const next = res.contour;
        writeContours(contours.map((c) => (c.id === targetId ? next : c)), { activeId: targetId });
        setNotice(`已把该边转正（${Math.abs(res.rotationDeg).toFixed(1)}°）· 可继续点其它边`);
    };

    /* ── 状态胶囊（照源项目 status-line 四档判法）── */
    const statusInfo = (() => {
        if (status === "failed") return { text: "提取失败", tone: "error" as const };
        if (status === "extracting" || busy) return { text: "提取中", tone: "muted" as const };
        if (!data?.sourceKey) return { text: "未接底图", tone: "muted" as const };
        const bind = data?.bindSummary;
        if (!bind) return { text: contours.length ? `${contours.length} 条` : "待提取", tone: "muted" as const };
        if (bind.withBox === 0) return { text: `${contours.length} 条 · 无定位框`, tone: "warn" as const };
        if (bind.unpaired === 0 && bind.skipped === 0) return { text: `已绑 ${bind.paired}/${bind.rows}`, tone: "ok" as const };
        return { text: `已绑 ${bind.paired}/${bind.rows} · 未绑 ${bind.unpaired}`, tone: "warn" as const };
    })();

    const note = notice
        || (mismatch ? "底图已更换，请点「重新提取」更新轮廓" : "")
        || (staleCount ? `${staleCount} 条轮廓的行已不存在，请「重新提取」` : "")
        || (alignMode === "manual" ? "手动拉直：点轮廓上的某条边即转正" : "")
        || (active ? `已选中：${contourName(active, contours.indexOf(active))}` : "点预览或「轮廓」里的条目选中");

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
    const textCell = (title: string, value: string, onChange: (raw: string) => void) => (
        <label {...V}>
            <span {...V}>{title}</span>
            <input type="text" value={value} disabled={!editable} onChange={(e) => onChange(e.target.value)} {...V} />
        </label>
    );
    /** 数字字段 */
    const numCell = (title: string, value: number, onChange: (raw: string) => void, step = 1, lockedSlot?: React.ReactNode) => (
        <label {...V}>
            <span {...V}>
                {title}
                {lockedSlot}
            </span>
            <input
                type="number"
                min={0}
                step={step}
                value={value}
                disabled={!editable}
                onChange={(e) => onChange(e.target.value)}
                {...V}
            />
        </label>
    );

    return (
        <BizPanelShell
            className="contour-card"
            icon={QUICK_MENU_ICONS.IMAGE_COMPARE}
            title={node.title || "轮廓"}
            status={statusInfo.text}
            statusTone={statusInfo.tone}
            media={
                <>
                    {/* ① 预览（固定高度，不参与滚动） */}
                    <div className="contour-preview-box" style={{ height: PREVIEW_HEIGHT_PX }} {...V}>
                        <ContourPreview
                            imagePath={data?.source?.path}
                            imageMimeType={data?.source?.mimeType}
                            imageWidth={data?.imageWidth ?? 0}
                            imageHeight={data?.imageHeight ?? 0}
                            contours={contours}
                            activeId={activeId}
                            onSelect={editable ? selectContour : undefined}
                            onPickPoint={editable && alignMode === "manual" ? onPickEdge : undefined}
                            emptyText={
                                !data?.sourceKey
                                    ? doc.connections().some((c) => c.to === node.id)
                                        ? "已连线，但上游卡片里还没有图纸 · 请先给上游上传图片"
                                        : "还没有底图 · 从模板图片或核对表连线过来"
                                    : status === "failed"
                                      ? "提取失败，点「重新提取」重试"
                                      : undefined
                            }
                        />
                    </div>

                    {/* ② 滚动区：三个胶囊开关块 */}
                    <div className="contour-scroll" {...V}>
                        <Block
                            icon={CONTOUR_ICONS.PARAMS}
                            title="参数"
                            extra={data?.paramsKey ? "" : "默认值"}
                            open={openParams}
                            onToggle={() => setOpenParams((v) => !v)}
                        >
                            <div className="contour-grid" {...V}>
                                {paramCell("threshold")}
                                {paramCell("minArea")}
                                {paramCell("cornerDeg")}
                                {paramCell("smoothingIterations")}
                            </div>
                        </Block>

                        <Block
                            icon={CONTOUR_ICONS.LAYERS}
                            title="轮廓"
                            extra={`${contours.length} 条${data?.bindSummary ? ` · 已绑 ${data.bindSummary.paired}/${data.bindSummary.rows}` : ""}`}
                            open={openLayers}
                            onToggle={() => setOpenLayers((v) => !v)}
                        >
                            {contours.length === 0 ? (
                                <div className="contour-block-empty" {...V}>还没有轮廓</div>
                            ) : (
                                <div className="contour-layers" {...V}>
                                    {contours.map((c, i) => {
                                        const bt = bindText(c, rows);
                                        const vb = contourThumbViewBox(c);
                                        const d = contourPathD(c);
                                        return (
                                            <div
                                                key={c.id}
                                                className={`contour-layer-row${c.id === activeId ? " on" : ""}`}
                                                onClick={() => selectContour(c.id)}
                                                title={`${contourName(c, i)} · ${contourSizeText(c)}`}
                                                {...V}
                                            >
                                                {/* 缩略轮廓（用户：列表要显示轮廓形状）。退化时退回色点 */}
                                                <span className="contour-thumb" {...V}>
                                                    {vb && d ? (
                                                        <svg viewBox={vb} preserveAspectRatio="xMidYMid meet" aria-hidden="true" {...V}>
                                                            <path d={d} fill={String(c.color ?? "#3b82f6")} fillRule="evenodd" {...V} />
                                                        </svg>
                                                    ) : (
                                                        <i style={{ background: String(c.color ?? "#3b82f6") }} {...V} />
                                                    )}
                                                </span>
                                                <b {...V}>{contourName(c, i)}</b>
                                                {c.copyCount && c.copyCount > 1 ? <em {...V}>×{c.copyCount}</em> : null}
                                                <span className={`tone-${bt.tone}`} {...V}>{bt.text}</span>
                                                <button
                                                    type="button"
                                                    title={c.visible === false ? "显示" : "隐藏"}
                                                    aria-label={c.visible === false ? "显示" : "隐藏"}
                                                    className="contour-icon-btn"
                                                    onClick={(e) => { e.stopPropagation(); patchOne(c.id, { visible: c.visible === false }); }}
                                                    dangerouslySetInnerHTML={{ __html: c.visible === false ? CONTOUR_ICONS.EYE_OFF : CONTOUR_ICONS.EYE }}
                                                    {...V}
                                                />
                                                <button
                                                    type="button"
                                                    title={c.locked ? "解锁" : "锁定"}
                                                    aria-label={c.locked ? "解锁" : "锁定"}
                                                    className="contour-icon-btn"
                                                    onClick={(e) => { e.stopPropagation(); patchOne(c.id, { locked: !c.locked }); }}
                                                    dangerouslySetInnerHTML={{ __html: c.locked ? CONTOUR_ICONS.LOCK : CONTOUR_ICONS.UNLOCK }}
                                                    {...V}
                                                />
                                                <button
                                                    type="button"
                                                    title="复制这条轮廓"
                                                    aria-label="复制这条轮廓"
                                                    className="contour-icon-btn"
                                                    onClick={(e) => { e.stopPropagation(); copyContour(c); }}
                                                    dangerouslySetInnerHTML={{ __html: CONTOUR_ICONS.COPY }}
                                                    {...V}
                                                />
                                                <button
                                                    type="button"
                                                    title="删除这条轮廓"
                                                    aria-label="删除这条轮廓"
                                                    className="contour-icon-btn danger"
                                                    onClick={(e) => { e.stopPropagation(); deleteContour(c.id); }}
                                                    dangerouslySetInnerHTML={{ __html: CONTOUR_ICONS.TRASH }}
                                                    {...V}
                                                />
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </Block>

                        <Block
                            icon={CONTOUR_ICONS.PART}
                            title="部件"
                            extra={active ? contourName(active, contours.indexOf(active)) : "未选中"}
                            open={openParts}
                            onToggle={() => setOpenParts((v) => !v)}
                        >
                            {!active ? (
                                <div className="contour-block-empty" {...V}>先在预览或「轮廓」里点一条，再来改属性</div>
                            ) : (
                                <>
                                    <div className="contour-grid" {...V}>
                                        {textCell("名称", String(active.label ?? ""), (raw) => patchOne(active.id, { label: raw }))}
                                        {textCell("物料", String(active.partName ?? ""), (raw) => patchOne(active.id, { partName: raw }))}
                                        {numCell("数量", Number(active.copyCount ?? 1), (raw) => patchOne(active.id, { copyCount: Math.max(1, Math.round(Number(raw) || 1)) }))}
                                        {numCell("宽 mm", Number(active.physicalWidth ?? 0), (raw) => onSize("width", raw), 0.1)}
                                        {numCell(
                                            "高 mm",
                                            Number(active.physicalHeight ?? 0),
                                            (raw) => onSize("height", raw),
                                            0.1,
                                            <button
                                                type="button"
                                                className={`contour-aspect-lock${aspectLocked ? " on" : ""}`}
                                                title={aspectLocked ? "已锁定宽高比（改一边另一边跟着变）" : "未锁定（改哪边就只改哪边）"}
                                                aria-label="锁定宽高比"
                                                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setAspectLocked((v) => !v); }}
                                                {...V}
                                            >
                                                {aspectLocked ? "锁定" : "自由"}
                                            </button>,
                                        )}
                                    </div>

                                    {/* 核对表投递的两项信息（源项目显示在尺寸旁，不能少） */}
                                    <div className="contour-meta" {...V}>
                                        <span {...V}>核对表尺寸</span>
                                        <b {...V}>{String((active as { sizeText?: string }).sizeText ?? "").trim() || "—"}</b>
                                        <span {...V}>外接矩形</span>
                                        <b {...V}>{contourRectText(active)}</b>
                                        {String((active as { sizeHint?: string }).sizeHint ?? "").trim() ? (
                                            <em className="warn" {...V}>{String((active as { sizeHint?: string }).sizeHint)}</em>
                                        ) : null}
                                    </div>

                                    <div className="contour-colors" {...V}>
                                        <span {...V}>描边色</span>
                                        {PRESET_COLORS.map((color) => (
                                            <button
                                                key={color}
                                                type="button"
                                                className={`contour-swatch${String(active.color ?? "") === color ? " on" : ""}`}
                                                style={{ background: color }}
                                                title={color}
                                                onClick={() => patchOne(active.id, { color })}
                                                {...V}
                                            />
                                        ))}
                                    </div>
                                    <div className="contour-colors" {...V}>
                                        <span {...V}>填充色</span>
                                        {PRESET_COLORS.map((color) => (
                                            <button
                                                key={color}
                                                type="button"
                                                className={`contour-swatch${String(active.fillColor ?? "") === color ? " on" : ""}`}
                                                style={{ background: color }}
                                                title={color}
                                                onClick={() => patchOne(active.id, { fillColor: color })}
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
                /* 两个按钮**挨在一起放右下**（用户 2026-11-08：照截图那样并排）
                 * 图标都用项目自带的（抄的，不是自绘）：RUN = 四角星（截图「运行」那个）、
                 * GRAPH_RUN = 魔杖（截图「一键运行」那个）；配色用现成类，不另调数值。 */
                <span className="contour-footer-actions" {...V}>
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
                    <button
                        type="button"
                        className="generation-card-run generation-card-graph-run"
                        disabled={!editable || busy}
                        title="重新从底图提取轮廓（参数改完后点这里生效）"
                        onClick={() => void onReExtract()}
                        {...V}
                    >
                        <span dangerouslySetInnerHTML={{ __html: GENERATOR_ICONS.GRAPH_RUN }} {...V} />
                        <b {...V}>{busy ? "提取中…" : "重新提取"}</b>
                    </button>
                </span>
            }
            note={note}
        />
    );
}