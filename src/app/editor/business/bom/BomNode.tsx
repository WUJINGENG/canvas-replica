/**
 * BomNode —— 「BOM 预览」卡正文（**唯一算账的地方**）
 *
 * ══════════ 架构位置（用户 2026-11-10 定稿）══════════
 *   核对表 → 用料表 →〔变换〕→ **BOM**
 *   核算表节点不存在：它只是引擎中间产物（算但不显示）。
 *   组装在 table1、调用在 client、分组与换算在 bomModel —— 卡里不写规则。
 *
 * ══════════ 布局规格（用户 2026-11-10 定：网格 + 等价替换 + 令牌 + 效果复刻 + 每个元素有落脚点）══════════
 *   骨架：内容区 12 列 / gutter 10 / 行高基准 32
 *   ┌ 头部    总计大字 + 方案·系统数·明细数说明          （← 天气页"16° + 城市名"位）
 *   ├ 列表卡  系统构成：每行 = 系统名 · N行 · 占比条 · 金额 · 占比%  （← "7 天预报"行，五格同构）
 *   ├ tiles   4 个等宽指标：总计 / 系统 / 明细 / 待核对    （← "体感/湿度/风速/降水" 4 个 tile）
 *   └ footer  方案 · 核算时间 · 来源行数                  （← "数据来源 open-meteo · 14:27"位）
 *   核算键 → 卡头右上角圆钮（← 天气页右上角刷新键位）
 *   全屏   → 1:1 照源项目 ResultPage：10 列 + 系统分组 + 小计行折叠 + 双语表头 + 斑马纹
 *           （列宽按契约：窄列 px 定宽、描述列弹性、表格 min-width 兜底，超宽横向滚动、绝不压字）
 */
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { colPercents, ROW_H_DEFAULT } from "../table/tableMetrics";

import { V } from "@/shared/scopes";
import { useBodyDoc, useSelectedIds, useViewScale } from "../../nodes/BodyContext";
import type { NodeBodyProps } from "../../nodes/bodyRegistry";
import { BizPanelShell } from "../panel/BizPanelShell";
import { DropPanel } from "../panel/DropPanel";
import { useStageMetrics } from "../panel/useStageMetrics";
import { QUICK_MENU_ICONS } from "../../quickMenuIcons";
import { GENERATOR_ICONS } from "../../nodes/generatorIcons";
import { businessOf } from "../types";
import { withBom } from "./bomBusiness";
import { sourcesAtPortOf } from "../flow/queries";
import { productSpecFromRows, productSpecFromImage } from "../productSpecOf";
import type { ReviewRow } from "../reviewRows";
import { table1Of, costingInputKey } from "./table1";
import { runCosting } from "./client";
import { SCHEME_LABELS, anomaliesSorted, errorTargetsOf, filterGroupsBySystem, groupBomBySystem, type BomGroupItem, type CostingScheme } from "./bomModel";
import { buildBomExportGroups, flattenBomExportItems } from "./bomExportData";
import { resolveBomHeadFields, buildBomFileName, type BomExportCtx } from "./bomExportFields";
import { downloadBomXlsx, type BomExportImage } from "./bomExport";
import { attachmentPreviewUrl } from "../upload";

/** 表头中英双语（逐字照抄 ResultPage.jsx:23-34）+ 列宽契约：窄列 px、描述列弹性 */
/**
 * BOM 列定义。
 * w 是**比例基准**（不是最终像素）：渲染时按合计换算成百分比，
 * 照核对表 TableEditorCore L1005-1013 的做法 ——
 *   「列宽一律换算成百分比（合计恰好 100%）；表格 width:100% + table-layout:fixed
 *     → 无论卡片还是全屏、无论面板多宽，列永远不会溢出容器被裁掉」
 * 用 px 写死会在窄面板里把右侧列挤到看不见（核对表注释里记着这个教训）。
 */
const BOM_HEADERS = [
    { cn: "序号", en: "No.", w: 44 },
    { cn: "工序", en: "Process", w: 64 },
    { cn: "物料类别", en: "Category", w: 80 },
    { cn: "物料名称", en: "Material Name", w: 96 },
    { cn: "物料描述", en: "Description", w: 160 },
    { cn: "单位", en: "Unit", w: 40 },
    { cn: "数量", en: "Qty", w: 56 },
    { cn: "单价", en: "Unit Cost", w: 70 },
    { cn: "金额", en: "Amount", w: 78 },
    { cn: "备注", en: "Remarks", w: 72 },
];
/** 列宽百分比（换算逻辑与核对表共用 ./table/tableMetrics 的 colPercents）*/
const BOM_COL_WIDTHS = colPercents(BOM_HEADERS.map((h) => h.w));

export function BomNode({ node }: NodeBodyProps) {
    const doc = useBodyDoc();
    /* 选中集走独立上下文（doc 不再随选中换引用）*/
    const selectedIds = useSelectedIds();
    /* ★ 2026-11-25 渲染里随缩放更新的值走独立上下文（doc.scale 不再触发重渲染）*/
    const viewScale = useViewScale();
    /* ★ 2026-11-20 判据分工：核算/方案切换是**操作** → 权限 canEdit，不看缩放。 */
    const editable = doc.canEdit;

    const conns = useMemo(
        () =>
            doc.connections().map((c, i) => ({
                id: `c-${i}`,
                from: c.from,
                to: c.to,
                fromPort: "",
                toPort: c.toPort ?? "",
                kind: (c.kind === "ref" ? "ref" : "flow") as "ref" | "flow",
            })),
        [doc],
    );

    /** 上游行（唯一入口：只读「数据」口；不自己筛行 —— 算不算数只有引擎一处判据）*/
    const rowSources = useMemo(
        () => sourcesAtPortOf(doc.allNodes(), conns, node.id, "rows").filter((s) => s.sourceKind === "rows"),
        [doc, conns, node.id],
    );
    /**
     * 上游行（唯一入口：只读「数据」口；不自己筛行、也不判重）。
     *
     * ⚠ 2026-12-09 曾在这里按 rid 去重，**已撤销** —— 那是掩盖：
     *   行重复的真正原因是「单值入口被接进了多根线」，而端口基数（`multiple`）
     *   当时没有任何地方执行。现在基数在连线唯一写入口（interaction/intents.ts）
     *   强制执行：单值口第二根线会被拒绝并提示。所以读取侧按口径「全给」即可，
     *   不再需要判重（判重会让"接错线"看起来是对的，问题被藏起来）。
     */
    const rows = useMemo<ReviewRow[]>(
        () =>
            rowSources.map((s) => {
                const payload = s.payload as { rid?: string; c?: string[] };
                return { rid: String(payload.rid ?? s.identity), c: (payload.c ?? []).slice() };
            }),
        [rowSources],
    );

    /**
     * ★ 2026-12-09 产品主图：**从「产品主图」口收到的图片源里取**。
     *
     * 为什么不再"顺规格线找上游节点读附件"：规格改由变换卡随数据传来之后，
     * 那个"上游节点"就是变换卡 —— 它没有图片附件，导出会没图（实测 bug）。
     * 图片必须由产品主图卡自己提供，一根线说清一件事。
     */
    const imageSources = useMemo(
        () => sourcesAtPortOf(doc.allNodes(), conns, node.id, "image").filter((s) => s.sourceKind === "image"),
        [doc, conns, node.id],
    );
    const imageSource = imageSources[0] ?? null;

    /**
     * ★ 2026-12-09 抬头规格：**两处都可能带，按优先级取**（用户提出的边界）。
     *
     *   ① 行里带的（变换卡算过的 **改后值**）—— 接了变换卡时用这个
     *   ② 图片里带的（主图卡附在图片上的 **原始值**）—— 没接变换卡、
     *      直接"用料表 → BOM ＋ 主图 → BOM"时用它，抬头才不会空
     *
     * 两处都是**用户画出来的线上携带的数据**，没有顺着连线去别的节点翻字段。
     * 都没有 → 抬头规格留空（不回退画布级 meta）。
     */
    const specRead = useMemo(
        () => productSpecFromRows(rowSources) ?? productSpecFromImage(imageSources),
        [rowSources, imageSources],
    );

    const bom = businessOf(node)?.bom;
    const scheme: CostingScheme = bom?.scheme === "A" ? "A" : "B";
    const grouping = useMemo(() => groupBomBySystem(bom?.items), [bom]);
    const anomalies = useMemo(() => anomaliesSorted(bom?.anomalies ?? []), [bom]);
    const errorTargets = useMemo(() => errorTargetsOf(bom?.errors ?? [], rows), [bom, rows]);
    const issueCount = anomalies.length + errorTargets.length;

    const [filterSys, setFilterSys] = useState<Set<string> | null>(null);
    const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
    /** 面板展开态（标的 Yo）；默认态 = 贴卡片下方的那块面板 */
    /** 舞台尺寸与 portal 容器（与排版卡同一份测量，不各测一次）*/
    const { stageEl, stageW, stageH } = useStageMetrics();
    /** 是否选中 —— 没选中时下方面板整块不渲染（选中态唯一 owner = EditorStage.selection）*/
    /**
     * 面板显隐：照标的 `rw`（L7434-7436）——**选中集恰好一张**才显示。
     * 标的原文：lw = Ne.value.length !== 1 ? null : gi.value.get(Ne.value[0])
     *          rw = t && kt(t) && !Hl(t) ? [t] : []
     * ⚠ 之前用 includes()，多选时每张卡都挂一块面板，与标的不符。
     */
    const isActive = (selectedIds ?? []).length === 1 && selectedIds?.[0] === node.id;

    /**
     * 放大态：**只读**视图层单例（等价标的 `Yo`），不在卡片内自持。
     * 放卡内 useState 会导致：① 视图层拿不到 → composer-expanded 接不上
     * ② 取消选中后状态残留 → 再点卡片直接进全屏（用户实测到的 bug）
     */
    const expanded = doc.expandedCardId === node.id;
    const visibleGroups = useMemo(() => filterGroupsBySystem(grouping, filterSys), [grouping, filterSys]);

    /* 结果换了 → 清筛选与折叠（照 ResultPage.jsx:91-95）*/
    const stamp = bom?.at ?? 0;
    useEffect(() => {
        setFilterSys(null);
        setCollapsed(new Set());
    }, [stamp]);

    const toggleSys = (sys: string) => {
        setFilterSys((prev) => {
            const set = prev ? new Set(prev) : new Set<string>();
            if (set.has(sys)) set.delete(sys);
            else set.add(sys);
            return set.size ? set : null;
        });
    };
    const toggleCollapse = (sys: string) => {
        setCollapsed((prev) => {
            const set = new Set(prev);
            if (set.has(sys)) set.delete(sys);
            else set.add(sys);
            return set;
        });
    };

    /* ── 核算 ── */
    const [busy, setBusy] = useState(false);
    /** 导出中（按钮文案用）*/
    const [exporting, setExporting] = useState(false);
    /** 上一次导出时主图的情况（取不到要在面板上说清楚，不再静默）*/
    const [exportNote, setExportNote] = useState("");
    const [failed, setFailed] = useState("");
    const [trace, setTrace] = useState("");

    /**
     * 导出 BOM 清单（xlsx）—— 照源项目 downloadExcel 的调用链。
     *
     * 数据口径：
     *   · 用 grouping.groups（全部明细），不用 visibleGroups —— 界面上的系统筛选/折叠
     *     只是看的过滤，导出必须是完整清单。
     *   · 抬头八格全部来自 doc.canvasIdentity（评审报告解析后沉淀在画布级）。
     *
     * 图片：源项目的产品主图来自上传 xlsx 内名字含「主图」的内嵌图；
     *   我们项目的产品主图是画布上的 ProductImage 节点（评审报告上传时落下），
     *   所以取该节点附件地址 → 读成 dataUrl → 交给导出层嵌进 G2:I9。
     */
    const onExport = useCallback(async () => {
        if (exporting) return;
        const groups = buildBomExportGroups(grouping.groups);
        if (!groups.length) return;
        const items = flattenBomExportItems(groups);
        const exportDate = new Date();
        /**
         * ★ 2026-12-09 抬头来源改写：
         *   型号 / 供应商 = **画布级**（型号不变，属画布身份，仍从 doc.canvasIdentity 取）
         *   规格 / 尺寸 / 类别 = **连线来的规格**（specRead，来自连到本卡的主图卡）
         *   读不到规格 → 留空，不回退画布级 meta（用户口径）。
         */
        const id = doc.canvasIdentity;
        const spec = specRead?.spec ?? null;
        const ctx: BomExportCtx = {
            modelNumber: id?.modelNumber ?? "",
            supplier: id?.supplier ?? "",
            productSpec: String(spec?.productSpec ?? ""),
            productSize: String(spec?.productSize ?? ""),
            category: String(spec?.category ?? ""),
            items,
            groupCount: groups.length,
            itemCount: items.length,
            exportDate,
        };
        const headFields = resolveBomHeadFields(ctx);
        /* 标题：源项目用「型号 产品类型」拼接；两者都空时退回 BOM */
        const title = [ctx.modelNumber, ctx.category].filter(Boolean).join(" ") || "BOM";
        const fileName = buildBomFileName(ctx.modelNumber, exportDate);

        setExporting(true);
        try {
            /**
             * 产品主图：与画布**显示**走同一条取图路径（attachmentPreviewUrl 带 token 取字节）。
             *
             * ★2026-11-13 修掉的静默故障：原来写的是
             *     const url = doc.resolveAssetUrl?.(imgNode.id) ?? "";
             *   而 `resolveAssetUrl` 在 BodyContext 里只是**可选注入**，全项目搜
             *   `resolveAssetUrl:`（提供实现的地方）= **0 处** → url 恒为空串 →
             *   images 永远是空数组 → 导出的 BOM 清单从来没有主图，
             *   外面那层 try/catch 又把异常吞了，所以表现为"不报错、就是没图"。
             *
             * 现在：节点 → businessOf(node).attachment.path → attachmentPreviewUrl
             *   → fetch object URL → FileReader 转 dataUrl（形如 data:image/png;base64,…，
             *   与导出层的 /^data:image\/[\w.+-]+;base64,/ 判定一致）→ 用完 revoke。
             * 取不到不再闷声跳过，会把原因写进面板 note。
             */
            const images: BomExportImage[] = [];
            let imageNote = "";
            /**
             * ★ 2026-12-09 嵌哪张图：**用连到「产品主图」口的那张**。
             *
             * 图片直接来自那个口的 payload（{path, mimeType}），不再"顺规格线找上游节点读附件" ——
             * 规格改由变换卡随数据传来后，那个上游节点会是变换卡（无图片附件）→ 会没图。
             * 没连图片口 → 不嵌图，并如实说明原因。
             */
            const attachPath = String((imageSource?.payload as { path?: string } | undefined)?.path || "");
            const attachMime = String((imageSource?.payload as { mimeType?: string } | undefined)?.mimeType || "image/png");
            if (!imageSource) {
                imageNote = "本卡没连「产品主图」口（图片），导出的清单不含主图";
            } else if (!attachPath) {
                imageNote = "产品主图口收到的是空路径，导出的清单不含主图";
            } else {
                try {
                    const url = await attachmentPreviewUrl(attachPath, attachMime);
                    try {
                        const res = await fetch(url);
                        if (res.ok) {
                            const blob = await res.blob();
                            const dataUrl = await new Promise<string>((resolve) => {
                                const reader = new FileReader();
                                reader.onload = () => resolve(String(reader.result || ""));
                                reader.onerror = () => resolve("");
                                reader.readAsDataURL(blob);
                            });
                            if (dataUrl) images.push({ dataUrl });
                            else imageNote = "产品主图没能转成 dataUrl，本次导出不含主图";
                        } else {
                            imageNote = `产品主图读取失败（HTTP ${res.status}），本次导出不含主图`;
                        }
                    } finally {
                        URL.revokeObjectURL(url);
                    }
                } catch {
                    /* 图取不到就不嵌图 —— 不因为一张图让整份导出失败，但要说出来 */
                    imageNote = "产品主图读取异常，本次导出不含主图";
                }
            }
            /**
             * 规格缺失要**明确说出来**（用户口径：不能静默导出空抬头）。
             */
            const specNote = !specRead
                ? "本卡没连「产品主图」口：产品名称/规格/尺寸 留空。请把上游的产品信息口连到本卡（变换卡改过的规格也走这个口）"
                : specRead.conflict
                  ? `本卡连了 ${specRead.sourceCount} 份产品规格（异常）：抬头取第一个，请只保留一条规格线`
                  : "";
            setExportNote([specNote, imageNote].filter(Boolean).join("；"));
            await downloadBomXlsx({ groups, headFields, title, fileName, images });
        } finally {
            setExporting(false);
        }
    }, [doc, grouping, exporting, specRead, imageSource]);

    const run = useCallback(async () => {
        if (busy || !rows.length) return;
        setBusy(true);
        setFailed("");
        setTrace("");
        try {
            /* 指纹取**发出请求那一刻**的行：核算过程中上游又变了，结果照样会被判过期 */
            const inputKey = costingInputKey(rows);
            const outcome = await runCosting(table1Of(rows), scheme);
            const got = Array.isArray(outcome.bomData) ? outcome.bomData.length : 0;
            const sum = got > 0 ? outcome.bomData.reduce((n, i) => n + (Number(i.amount) || 0), 0) : 0;
            setTrace(got > 0 ? "核算完成：" + got + " 条 · 合计 " + sum.toFixed(2) : "核算完成但返回 0 条 —— 检查用料表是否有「类别+名称+数量」齐全的行");
            doc.updateNode(node.id, (cur) =>
                withBom(cur, {
                    bom: { scheme, at: Date.now(), sourceCount: rows.length, inputKey, items: outcome.bomData, anomalies: outcome.anomalies, errors: outcome.errors, stats: outcome.stats },
                }),
            );
        } catch (error) {
            setFailed(error instanceof Error ? error.message : String(error));
        } finally {
            setBusy(false);
        }
    }, [busy, doc, node.id, rows, scheme]);

    const pickScheme = (next: CostingScheme) => {
        if (!editable || next === scheme) return;
        doc.updateNode(node.id, (cur) => withBom(cur, { bom: { ...(businessOf(cur)?.bom ?? emptyBom(next)), scheme: next } }));
    };

    /*
     * ★ 2026-11-20：核算改看**权限**（不再看缩放）→ 文案同步，
     *   原来写「放大到 72% 以上才能核算」会把用户引向错误的补救动作。
     */
    /**
     * ★ 2026-12-11 结果是否过期：当前上游送进引擎的表 ≠ 上次核算时的表。
     *   只在「真算过」且「有新式指纹」时判；旧结果没有指纹 → 不报（不猜）。
     *   不自动重算：核算是一次后端请求，必须由用户点（与断线清空同口径，见 derivers/bom.ts）。
     */
    const currentKey = useMemo(() => costingInputKey(rows), [rows]);
    const stale = !!bom && bom.at > 0 && !!bom.inputKey && rows.length > 0 && bom.inputKey !== currentKey;

    const blockedReason = !editable
        ? "只读画布不能核算"
        : !rows.length
          ? "还没有上游数据 —— 连一张用料表（或变换表）到这里"
          : "";

    const statusText = busy
        ? "核算中…"
        : stale
          ? "数据已变 · 需重新核算"
          : bom
          ? "已核算 · " + new Date(bom.at).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })
          : rows.length
            ? "待核算"
            : "未接上游";

    /**
     * 下卡片内容 = BOM 表格（甲方案：卡片只放摘要，明细放这里）。
     * 只定义一处 —— 默认态与展开态共用，避免改一处漏一处。
     */
    const bomTableSlot = (
        <div className="bom-panel-body" {...V}>
            {visibleGroups.length === 0 ? (
                <div className="bom-note" {...V}>
                    {filterSys ? "没有匹配的明细 —— 清除筛选后重试" : "还没有核算结果 · 点右上角核算键"}
                </div>
            ) : (
                                <div className="bom-ftable-wrap" {...V}>
                                    <div className="table-node-grid scrollable review-table-editor" {...V}>
                                    <table className="review-table" {...V}>
                                        <colgroup {...V}>
                                            {BOM_HEADERS.map((h) => (
<col key={h.en} style={{ width: BOM_COL_WIDTHS[BOM_HEADERS.indexOf(h)] }} {...V} />
                                            ))}
                                        </colgroup>
                                        <thead {...V}>
                                            <tr {...V}>
                                                {BOM_HEADERS.map((h) => (
                                                    <th key={h.en} className="review-col-head" {...V}>
                                                        <span className="table-head-label" {...V}>{h.cn}</span>
                                                    </th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody {...V}>
                                            {visibleGroups.map((g) => {
                                                const isCollapsed = collapsed.has(g.sys);
                                                return (
                                                    <Fragment key={g.sys}>
                                                        {!isCollapsed
                                                            ? g.items.map((it: BomGroupItem) => (
                                                                  /* 行高用共用常量内联给（核对表也是内联，见 TableEditorCore L1173）*/
                                                                  <tr key={it.__seq} style={{ height: `${ROW_H_DEFAULT}px` }} {...V}>
                                                                      <td className="review-cell" {...V}><span className="review-cell-value" {...V}>{it.__seq}</span></td>
                                                                      <td className="review-cell" {...V}><span className="review-cell-value" {...V}>{it.process}</span></td>
                                                                      <td className="review-cell" {...V}><span className="review-cell-value" {...V}>{it.category}</span></td>
                                                                      <td className="review-cell" {...V}><span className="review-cell-value" {...V}>{it.name}</span></td>
                                                                      <td className="review-cell" title={it.desc} {...V}><span className="review-cell-value" {...V}>{it.desc}</span></td>
                                                                      <td className="review-cell" {...V}><span className="review-cell-value" {...V}>{it.unit}</span></td>
                                                                      <td className="review-cell num" {...V}><span className="review-cell-value" {...V}>{num(it.quantity)}</span></td>
                                                                      <td className="review-cell num" {...V}><span className="review-cell-value" {...V}>{num(it.price)}</span></td>
                                                                      <td className="review-cell num" {...V}><span className="review-cell-value" {...V}>{num(it.amount)}</span></td>
                                                                      <td className="review-cell" {...V} />
                                                                  </tr>
                                                              ))
                                                            : null}
                                                        {/* 小计行 = 折叠开关；金额倒数第二列、占比最后一列（照源项目列位）*/}
                                                        <tr
                                                            className="rp-group-sub"
                                                            role="button"
                                                            tabIndex={0}
                                                            aria-expanded={!isCollapsed}
                                                            title={isCollapsed ? "展开 " + g.sys + "（" + g.items.length + " 行）" : "收起 " + g.sys}
                                                            onClick={() => toggleCollapse(g.sys)}
                                                            onKeyDown={(e) => {
                                                                if (e.key === "Enter" || e.key === " ") {
                                                                    e.preventDefault();
                                                                    toggleCollapse(g.sys);
                                                                }
                                                            }}
                                                            {...V}
                                                        >
                                                            <td colSpan={4} className="review-cell sub-lb" {...V}>
                                                                <span className="cn" {...V}>{g.sys}</span>
                                                                <span className="en" {...V}>{" · " + g.items.length + " 行"}</span>
                                                            </td>
                                                            <td className="review-cell" {...V} />
                                                            <td colSpan={2} className="review-cell" {...V} />
                                                            <td className="review-cell sub-lb num" {...V}>
                                                                <span className="cn" {...V}>总计</span>
                                                            </td>
                                                            <td className="review-cell num sub-val" {...V}>{num(g.total)}</td>
                                                            <td className="review-cell num sub-pct" {...V}>{g.pct.toFixed(1) + "%"}</td>
                                                        </tr>
                                                    </Fragment>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                    </div>
                                </div>
                
            )}
        </div>
    );

    return (
        <>
            <BizPanelShell
                className="bom-card"
                icon={QUICK_MENU_ICONS.TABLE}
                title={node.title || "BOM 预览"}
                status={statusText}
                statusTone={failed ? "error" : busy ? "muted" : stale ? "warn" : bom ? "ok" : "muted"}
                settings={
                    <div className="biz-panel-seg" role="group" aria-label="核算方案" {...V}>
                        {(["B", "A"] as CostingScheme[]).map((s) => (
                            <button
                                key={s}
                                type="button"
                                className={scheme === s ? "on" : ""}
                                disabled={!editable}
                                title={SCHEME_LABELS[s].name + "：" + SCHEME_LABELS[s].desc}
                                onClick={() => pickScheme(s)}
                                {...V}
                            >
                                <em {...V}>{s === "A" ? "精细工时" : "快速估算"}</em>
                            </button>
                        ))}
                    </div>
                }
                media={
                    <div className="bom-body" {...V}>
                        {/* ── 头部：总计大字（← 天气页"16° + 城市名"位）── */}
                        <div className="bom-head" {...V}>
                            <div className="bom-head-num" {...V}>
                                <b {...V}>{money(grouping.grand)}</b>
                                <small {...V}>总计</small>
                            </div>
                            <div className="bom-head-side" {...V}>
                                <em {...V}>{SCHEME_LABELS[scheme].name}</em>
                                <span {...V}>{"共 " + grouping.groups.length + " 个系统 · " + grouping.rowCount + " 条明细"}</span>
                            </div>
                        </div>

                        {blockedReason ? <div className="bom-note" {...V}>{blockedReason}</div> : null}
                        {stale ? (
                            <div className="bom-alert sev-medium" {...V}>
                                <span {...V}>结果已过期</span>
                                <em title={"上次核算 " + bom!.sourceCount + " 行，现在上游 " + rows.length + " 行"} {...V}>
                                    上游数据（用料表或变换操作）在上次核算后改过，下面的金额还是旧的 —— 点「开始核算」重算
                                </em>
                            </div>
                        ) : null}
                        {failed ? (
                            <div className="bom-alert sev-high" {...V}>
                                <span {...V}>核算失败</span>
                                <em title={failed} {...V}>{failed}</em>
                                <b {...V}>看这里</b>
                            </div>
                        ) : null}
                        {trace ? <div className="bom-note" {...V}>{trace}</div> : null}

                        {/* ── 列表卡：系统构成（← "7 天预报"卡；行内五格同构）── */}
                        {grouping.groups.length ? (
                            <div className="bom-card" {...V}>
                                <div className="bom-card-title" {...V}>
                                    <span {...V}>系统构成</span>
                                    <em {...V}>{filterSys ? "已筛选 " + filterSys.size + " 个 · 点行取消" : "点一行只看该系统"}</em>
                                </div>
                                <div className="bom-rows" role="group" aria-label="按系统筛选" {...V}>
                                    {grouping.groups.map((g) => {
                                        const on = !!filterSys?.has(g.sys);
                                        return (
                                            <button
                                                key={g.sys}
                                                type="button"
                                                className={"bom-row" + (on ? " on" : "")}
                                                aria-pressed={on}
                                                title={(on ? "取消只看 " : "只看 ") + g.sys + "（" + g.items.length + " 行）"}
                                                onClick={() => toggleSys(g.sys)}
                                                {...V}
                                            >
                                                <span className="bom-row-name" {...V}>{g.sys}</span>
                                                <span className="bom-row-cnt" {...V}>{g.items.length + " 行"}</span>
                                                <span className="bom-row-bar" aria-hidden="true" {...V}>
                                                    <i style={{ width: Math.max(2, Math.min(100, g.pct)) + "%" }} {...V} />
                                                </span>
                                                <span className="bom-row-amt" {...V}>{money(g.total)}</span>
                                                <span className="bom-row-pct" {...V}>{g.pct.toFixed(1) + "%"}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        ) : null}

                        {/* ── 4 个 tile（← "体感/湿度/风速/降水" 4 个等宽小卡）── */}
                        <div className="bom-tiles" {...V}>
                            <div className="bom-tile" {...V}>
                                <small {...V}>总计</small>
                                <b {...V}>{money(grouping.grand)}</b>
                                <em {...V}>含利润行</em>
                            </div>
                            <div className="bom-tile" {...V}>
                                <small {...V}>系统</small>
                                <b {...V}>{grouping.groups.length}</b>
                                <em {...V}>个分组</em>
                            </div>
                            <div className="bom-tile" {...V}>
                                <small {...V}>明细</small>
                                <b {...V}>{grouping.rowCount}</b>
                                <em {...V}>条</em>
                            </div>
                            <div className={"bom-tile" + (issueCount > 0 ? " warn" : "")} {...V}>
                                <small {...V}>待核对</small>
                                <b {...V}>{issueCount}</b>
                                <span className="bom-tile-meter" aria-hidden="true" {...V}>
                                    <i style={{ width: Math.min(100, grouping.rowCount ? (issueCount / Math.max(1, grouping.rowCount)) * 100 : 0) + "%" }} {...V} />
                                </span>
                            </div>
                        </div>

                        {/* ── 异常 / 报错（引擎只说"这行没算成"，不给定位）── */}
                        {anomalies.length ? (
                            <div className="bom-alerts" {...V}>
                                <div className="bom-alerts-head" {...V}>{"价格异常 " + anomalies.length + " 项"}</div>
                                {anomalies.slice(0, 6).map((a, i) => (
                                    <div key={i} className={"bom-alert sev-" + a.severity} {...V}>
                                        <span {...V}>{a.category + " / " + a.name}</span>
                                        <em {...V}>{a.message}</em>
                                        <b {...V}>{"区间 " + a.priceRange}</b>
                                    </div>
                                ))}
                            </div>
                        ) : null}
                        {errorTargets.length ? (
                            <div className="bom-alerts" {...V}>
                                <div className="bom-alerts-head" {...V}>{"未算成的行 " + errorTargets.length + " 条"}</div>
                                {errorTargets.slice(0, 6).map((t, i) => (
                                    <button
                                        key={i}
                                        type="button"
                                        className="bom-alert sev-high"
                                        disabled={!t.row}
                                        title={t.row ? "点击高亮上游对应行" : "引擎给的行号对不上，无法定位"}
                                        onClick={() => {
                                            if (t.row) doc.highlightRid?.(t.row.rid);
                                        }}
                                        {...V}
                                    >
                                        <span {...V}>{"第 " + t.error.rowIndex + " 行"}</span>
                                        <em {...V}>{t.error.type + "：" + t.error.message}</em>
                                        <b {...V}>{t.row ? "定位" : "对不上"}</b>
                                    </button>
                                ))}
                            </div>
                        ) : null}
                    </div>
                }
                footerActions={
                    /* 主操作放底栏右侧（与排版卡「开始排样」、轮廓卡「重新提取」同一位置同一形态）*/
                    <span className="contour-footer-actions" {...V}>
                        <button
                            type="button"
                            className="generation-card-run generation-card-graph-run"
                            disabled={!editable || busy || !rows.length}
                            title={blockedReason || "用方案 " + scheme + " 核算（" + rows.length + " 行）"}
                            onClick={(e) => {
                                e.stopPropagation();
                                void run();
                            }}
                            {...V}
                        >
                            <span dangerouslySetInnerHTML={{ __html: GENERATOR_ICONS.RUN }} {...V} />
                            <b {...V}>{busy ? "核算中…" : "开始核算"}</b>
                        </button>
                        {/* 导出键 = 次键（项目默认 .generation-card-run：深底浅字），不与主键抢色 */}
                        <button
                            type="button"
                            className="generation-card-run"
                            disabled={busy || !bom || !visibleGroups.length}
                            title={!bom ? "先核算再导出" : "导出 BOM 清单（xlsx）"}
                            onClick={(e) => {
                                e.stopPropagation();
                                void onExport();
                            }}
                            {...V}
                        >
                            <span dangerouslySetInnerHTML={{ __html: GENERATOR_ICONS.DOWNLOAD }} {...V} />
                            <b {...V}>{exporting ? "导出中…" : "导出"}</b>
                        </button>
                    </span>
                }
                note={
                    (bom
                        ? SCHEME_LABELS[scheme].name + " · 核算于 " + new Date(bom.at).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" }) + " · 来源 " + bom.sourceCount + " 行"
                        : "点右上角核算键出结果") + (exportNote ? " · " + exportNote : "")
                }
            />

            {/* 下卡片：外壳与排版卡同一份（DropPanel），这里只决定放什么内容 */}
            <DropPanel
                active={isActive}
                expanded={expanded}
                onExpandedChange={(next) => (next ? doc.openExpanded?.(node.id) : doc.closeExpanded?.())}
                stageEl={stageEl}
                stageW={stageW}
                stageH={stageH}
                zoom={viewScale || 1}
                panelClassName="bom-panel"
            >
                {bomTableSlot}
            </DropPanel>
        </>
    );
}

function emptyBom(scheme: CostingScheme) {
    return { scheme, at: 0, sourceCount: 0, items: [], anomalies: [], errors: [], stats: [] };
}
function money(n: number): string {
    const v = Number(n) || 0;
    return v >= 100 ? v.toFixed(2) : v.toFixed(4);
}
function num(n: number): string {
    const v = Number(n) || 0;
    return v === 0 ? "—" : String(Math.round(v * 10000) / 10000);
}
