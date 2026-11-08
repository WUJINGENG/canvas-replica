/**
 * contourNode.tsx —— 轮廓卡片正文（**自动提取专用**；钢笔相关一律没有）
 *
 * ══ 布局（用户口径 2026-11-08）══
 *   header   ◈ 轮廓 · 自动提取 ······ 状态胶囊 ······ [⤢]
 *   media    ① 预览（固定高度，始终可见；点选 / 手拉模式下点边转正）
 *            ② 滚动区：操作按钮 → 参数块 → 轮廓块 → 部件块（折叠）
 *   footer   提示文字 ······ [重提]
 *
 * ★ 三条用户口径（已确认，别再改回去）
 *   1. **不要浮层**（popover 交互差）→ 全部改成卡内分块 + 折叠
 *   2. **中间预览图**：预览固定在中间、**不参与滚动** —— 边看图边调参才可用
 *   3. **按钮只要简短文字、不要图标**（用户："你的图标与截图不统一，那就简短按钮文案，不要图标"）
 *
 * ★ 为什么用 media 槽承载"预览 + 滚动区"：
 *   壳子槽位顺序是 settings → actions → media → footer，而本卡要"预览在上、分块在下"。
 *   把两块合成一个 media（内部 flex 列）就不用改壳子结构 —— 少动一层，少一处漂移。
 *
 * ★ 折叠用原生 `<details>`：项目已有先例（表格卡的"高度设置"就是它），
 *   展开/收起由浏览器管，不用自造手风琴状态机。展开态我用受控 state（默认：参数/轮廓开、部件收）。
 *
 * ★ 卡片高度固定 960×620，下半区溢出**卡内滚动**（不改框架的高度判定；
 *   `visualHeight.ts` 里"高度随内容"只对 llm 卡生效，业务卡走固定高度那一支）。
 */
import { useMemo, useState } from "react";

import { V } from "@/shared/scopes";
import { useBodyDoc } from "../../nodes/BodyContext";
import type { NodeBodyProps } from "../../nodes/bodyRegistry";
import { businessOf, withBusiness } from "../types";
import { QUICK_MENU_ICONS } from "../../quickMenuIcons";
import { BizPanelShell } from "../panel/BizPanelShell";
import { ContourPreview } from "../contour/ContourPreview";
import { CONTOUR_PARAM_SPECS, clampContourParam, contourParamsOf, type ContourParams } from "../contour/params";
import { autoAlignContoursOfNode, extractContoursIntoNode, rebindContoursIntoNode } from "../contour/extract";
import { alignContourAtPoint } from "../contour/align";
import { contourSourceMismatch, resolveContourReviewRows } from "../contour/upstream-source";
import { bindingStateOf } from "../contour/row-binding";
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

/** 折叠块（原生 details；标题行样式统一） */
function Block({
    title,
    extra,
    open,
    onToggle,
    children,
}: {
    title: string;
    extra?: string;
    open: boolean;
    onToggle: () => void;
    children: React.ReactNode;
}) {
    return (
        <details className="contour-block" open={open} onToggle={() => undefined} {...V}>
            <summary
                onClick={(e) => {
                    // 用受控 state 管开合（原生 details 的 open 属性由我们给），所以拦掉默认行为
                    e.preventDefault();
                    onToggle();
                }}
                {...V}
            >
                <i className={`contour-caret${open ? " on" : ""}`} {...V} />
                <b {...V}>{title}</b>
                {extra ? <small {...V}>{extra}</small> : null}
            </summary>
            {open ? <div className="contour-block-body" {...V}>{children}</div> : null}
        </details>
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

    /** 三个折叠块的开合（默认：参数开、轮廓开、部件收） */
    const [openParams, setOpenParams] = useState(true);
    const [openLayers, setOpenLayers] = useState(true);
    const [openParts, setOpenParts] = useState(false);
    /** 手动拉直模式（点某条边 → 那条边转正）；与源项目一致：做完**不自动退出** */
    const [alignMode, setAlignMode] = useState(false);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState("");

    const port = useMemo(() => ({ updateNode: doc.updateNode }), [doc]);

    const rows = useMemo(() => {
        const info = resolveContourReviewRows(doc.allNodes(), asConnections(doc.connections()), node.id);
        return info?.rows ?? [];
    }, [doc, node.id, data?.sourceKey]);

    /** 有没有入线（决定空态该说"没连线"还是"连线了但上游没图"） */
    const hasInbound = useMemo(
        () => doc.connections().some((c) => c.to === node.id),
        [doc, node.id, data?.sourceKey],
    );

    const mismatch = useMemo(
        () => contourSourceMismatch(node, doc.allNodes(), asConnections(doc.connections()), node.id),
        [doc, node, data?.sourceKey, data?.status],
    );

    const staleCount = useMemo(
        () => contours.filter((c) => bindingStateOf(c, rows as never).state === "stale").length,
        [contours, rows],
    );

    /* ── 写节点（都走 doc.updateNode 单入口）── */
    const patchContour = (id: string, patch: Partial<ContourData>) => {
        doc.updateNode(node.id, (cur) => {
            const prev = businessOf(cur)?.contour;
            if (!prev) return cur;
            const next = (prev.contours as ContourData[]).map((c) => (c.id === id ? { ...c, ...patch } : c));
            return withBusiness(cur, { contour: { ...prev, contours: next as never } });
        });
    };
    const selectContour = (id: string) => {
        doc.updateNode(node.id, (cur) => {
            const prev = businessOf(cur)?.contour;
            if (!prev) return cur;
            return withBusiness(cur, { contour: { ...prev, activeId: id } });
        });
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
        setNotice("参数已改 · 点「重提」生效");
    };

    /* ── 四个动作 ── */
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
            else setNotice(`已提取 ${res.contours} 条${res.paired ? ` · 新绑 ${res.paired} 行` : ""}`);
        } finally {
            setBusy(false);
        }
    };

    const onAutoAlign = () => {
        if (!editable || busy) return;
        const cur = doc.nodeById(node.id) ?? node;
        const res = autoAlignContoursOfNode({ node: cur, port });
        if (res.kind === "no-contour") return setNotice("还没有轮廓，先提一次");
        setNotice(`自动拉直：吸成矩形 ${res.aligned} 条 · 只转正 ${res.rotated} 条 · 跳过 ${res.skipped} 条`);
    };

    const onRebind = () => {
        if (!editable || busy) return;
        const cur = doc.nodeById(node.id) ?? node;
        const res = rebindContoursIntoNode({ node: cur, port, rows });
        if (res.kind === "no-contour") return setNotice("还没有轮廓，先提一次");
        if (res.kind === "no-size") return setNotice("缺底图尺寸（老数据）：请先「重提」一次");
        if (res.kind === "no-rows") return setNotice("上游核对表还没有行，没有可绑的东西");
        if (res.kind === "no-box") return setNotice("核对表的行都没有文字定位框，无法配对（需手选）");
        setNotice(`重绑完成：绑上 ${res.paired} 行 · 未绑 ${res.unpaired} 块 · 锁定跳过 ${res.locked} 块`);
    };

    const onCopy = () => {
        if (!editable) return;
        if (!active) return setNotice("先在列表或预览里点一条轮廓，再复制");
        doc.updateNode(node.id, (cur) => {
            const prev = businessOf(cur)?.contour;
            if (!prev) return cur;
            const copy = createCopiedContour(active, prev.contours.length);
            return withBusiness(cur, { contour: { ...prev, contours: [...prev.contours, copy] as never, activeId: copy.id } });
        });
        setNotice("已复制（继承原零件信息，位置偏移 12px）");
    };

    /** 手动拉直：点在预览上的位置 → 找最近的边 → 转正那条边所属轮廓 */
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
        doc.updateNode(node.id, (cur) => {
            const prev = businessOf(cur)?.contour;
            if (!prev) return cur;
            const list = (prev.contours as ContourData[]).map((c) => (c.id === targetId ? next : c));
            return withBusiness(cur, { contour: { ...prev, contours: list as never, activeId: targetId } });
        });
        setNotice(`已拉直该边（转正 ${Math.abs(res.rotationDeg).toFixed(1)}°）· 可继续点其它边`);
    };

    /* ── 状态胶囊（照源项目 status-line.ts 四档判法）── */
    const statusInfo = (() => {
        if (status === "failed") return { text: "提取失败", tone: "error" as const };
        if (status === "extracting" || busy) return { text: "提取中", tone: "muted" as const };
        if (!data?.sourceKey) return { text: "未接底图", tone: "muted" as const };
        const bind = data?.bindSummary;
        if (!bind) return { text: contours.length ? `${contours.length} 条` : "待提取", tone: "muted" as const };
        // ★ 判绿必须同时看 skipped：还有"无定位框被跳过"的行就说明没全绑上，不能显示绿色
        if (bind.withBox === 0) return { text: `${contours.length} 条 · 无定位框`, tone: "warn" as const };
        if (bind.unpaired === 0 && bind.skipped === 0) return { text: `已绑 ${bind.paired}/${bind.rows}`, tone: "ok" as const };
        return { text: `已绑 ${bind.paired}/${bind.rows} · 未绑 ${bind.unpaired}`, tone: "warn" as const };
    })();

    const note = notice
        || (mismatch ? "底图已更换，请点「重提」更新轮廓" : "")
        || (staleCount ? `${staleCount} 条轮廓的行已不存在，请「重绑」` : "")
        || (alignMode ? "手拉模式：点轮廓上的某条边即转正（可连续点）" : "")
        || (active ? `已选中：${contourName(active, contours.indexOf(active))}` : "点预览或「轮廓」里的条目选中");

    /** 参数控件（两列） */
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

    /** 部件属性字段（一行两个） */
    const partCell = (title: string, value: number | string, onChange: (raw: string) => void, isNumber = false, step = 1) => (
        <label {...V}>
            <span {...V}>{title}</span>
            <input
                type={isNumber ? "number" : "text"}
                value={value}
                step={isNumber ? step : undefined}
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
                            onSelect={editable && !alignMode ? selectContour : undefined}
                            onPickPoint={editable && alignMode ? onPickEdge : undefined}
                            emptyText={
                                hasInbound
                                    ? data?.status === "failed"
                                        ? "提取失败，点「重提」重试"
                                        : "已连线，但上游卡片里还没有图纸 · 请先给上游上传图片"
                                    : "还没有底图 · 从模板图片或核对表连线过来"
                            }
                        />
                    </div>

                    {/* ② 滚动区：操作 + 三个折叠块 */}
                    <div className="contour-scroll" {...V}>
                        <div className="contour-actions" {...V}>
                            <button type="button" disabled={!editable || busy || !contours.length} onClick={onAutoAlign} {...V}>
                                <em {...V}>自动</em>
                            </button>
                            <button type="button" className={alignMode ? "on" : ""} disabled={!editable || !contours.length} onClick={() => setAlignMode((v) => !v)} {...V}>
                                <em {...V}>手拉</em>
                            </button>
                            <button type="button" disabled={!editable || busy || !contours.length} onClick={onRebind} {...V}>
                                <em {...V}>重绑</em>
                            </button>
                            <button type="button" disabled={!editable || !active} onClick={onCopy} {...V}>
                                <em {...V}>复制</em>
                            </button>
                        </div>

                        <Block title="参数" open={openParams} onToggle={() => setOpenParams((v) => !v)}>
                            <div className="contour-grid" {...V}>
                                {paramCell("threshold")}
                                {paramCell("minArea")}
                                {paramCell("cornerDeg")}
                                {paramCell("smoothingIterations")}
                            </div>
                        </Block>

                        <Block title="轮廓" extra={String(contours.length)} open={openLayers} onToggle={() => setOpenLayers((v) => !v)}>
                            {contours.length === 0 ? (
                                <div className="contour-block-empty" {...V}>还没有轮廓</div>
                            ) : (
                                <div className="contour-layers" {...V}>
                                    {contours.map((c, i) => {
                                        const bt = bindText(c, rows);
                                        return (
                                            <div
                                                key={c.id}
                                                className={`contour-layer-row${c.id === activeId ? " on" : ""}`}
                                                onClick={() => selectContour(c.id)}
                                                {...V}
                                            >
                                                <i style={{ background: String(c.color ?? "#888") }} {...V} />
                                                <b {...V}>{contourName(c, i)}</b>
                                                {c.copyCount && c.copyCount > 1 ? <em {...V}>×{c.copyCount}</em> : null}
                                                <span className={`tone-${bt.tone}`} {...V}>{bt.text}</span>
                                                <button
                                                    type="button"
                                                    title={c.visible === false ? "显示" : "隐藏"}
                                                    onClick={(e) => { e.stopPropagation(); patchContour(c.id, { visible: c.visible === false }); }}
                                                    {...V}
                                                >
                                                    {c.visible === false ? "隐" : "显"}
                                                </button>
                                                <button
                                                    type="button"
                                                    title={c.locked ? "解锁" : "锁定"}
                                                    onClick={(e) => { e.stopPropagation(); patchContour(c.id, { locked: !c.locked }); }}
                                                    {...V}
                                                >
                                                    {c.locked ? "解" : "锁"}
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </Block>

                        <Block
                            title="部件"
                            extra={active ? contourName(active, contours.indexOf(active)) : ""}
                            open={openParts}
                            onToggle={() => setOpenParts((v) => !v)}
                        >
                            {!active ? (
                                <div className="contour-block-empty" {...V}>先在上面点一条轮廓，再来改属性</div>
                            ) : (
                                <div className="contour-grid" {...V}>
                                    {partCell("名称", String(active.label ?? ""), (raw) => patchContour(active.id, { label: raw } as never))}
                                    {partCell("物料", String(active.partName ?? ""), (raw) => patchContour(active.id, { partName: raw } as never))}
                                    {partCell("数量", Number(active.copyCount ?? 1), (raw) => patchContour(active.id, { copyCount: Math.max(1, Math.round(Number(raw) || 1)) } as never), true)}
                                    {partCell("宽 mm", Number((active as { physicalWidth?: number }).physicalWidth ?? 0), (raw) => patchContour(active.id, { physicalWidth: Math.max(0, Number(raw) || 0) } as never), true, 0.1)}
                                    {partCell("高 mm", Number((active as { physicalHeight?: number }).physicalHeight ?? 0), (raw) => patchContour(active.id, { physicalHeight: Math.max(0, Number(raw) || 0) } as never), true, 0.1)}
                                    <div className="contour-colors" {...V}>
                                        <span {...V}>描边</span>
                                        {PRESET_COLORS.map((color) => (
                                            <button
                                                key={color}
                                                type="button"
                                                className={`contour-swatch${String(active.color ?? "") === color ? " on" : ""}`}
                                                style={{ background: color }}
                                                title={color}
                                                onClick={() => patchContour(active.id, { color })}
                                                {...V}
                                            />
                                        ))}
                                    </div>
                                    <div className="contour-colors" {...V}>
                                        <span {...V}>填充</span>
                                        {PRESET_COLORS.map((color) => (
                                            <button
                                                key={color}
                                                type="button"
                                                className={`contour-swatch${String(active.fillColor ?? "") === color ? " on" : ""}`}
                                                style={{ background: color }}
                                                title={color}
                                                onClick={() => patchContour(active.id, { fillColor: color })}
                                                {...V}
                                            />
                                        ))}
                                        <button type="button" className="contour-swatch none" title="不填充" onClick={() => patchContour(active.id, { fillColor: "transparent" })} {...V} />
                                    </div>
                                </div>
                            )}
                        </Block>
                    </div>
                </>
            }
            note={note}
            primary={{ label: busy ? "提取中…" : "重提", onClick: () => void onReExtract(), disabled: !editable || busy }}
        />
    );
}