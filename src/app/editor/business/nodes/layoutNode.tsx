/**
 * 排版节点 —— **与轮廓节点同一套卡片语言**（用户口径 2026-11-09）
 *
 * ══════════ 与轮廓节点逐项对齐（都在本项目源码里，不是猜）══════════
 *   尺寸       contourNodes.tsx: defaultSize { width: 360, height: 520 }  → 排版卡同尺寸
 *   壳子       BizPanelShell（contourNode.tsx 同款）：header 图标+标题+状态胶囊
 *              标题图标 = QUICK_MENU_ICONS.TABLE（与本节点 menu.icon 同源）
 *   折叠块     BizBlock（./BizBlock，注释写明「轮廓节点与排版节点要用同一套折叠区块」）
 *              块图标全部取自项目图标库：CONTOUR_ICONS.PARAMS / GENERATOR_ICONS.RUN / CONTOUR_ICONS.PART
 *   参数表单   .contour-grid（2 列 / gap 7 9 / label 9px / select-input 高 29 / radius 8 / 500 11px）
 *   滚动区     .contour-scroll（flex:1 / min-height:0 / overflow-y:auto / padding 2px 11px 4px）
 *   底部按钮   footerActions → .contour-footer-actions + .generation-card-run.generation-card-graph-run
 *              **图标 + 文字**（图标 GENERATOR_ICONS.GRAPH_RUN，与轮廓卡「重新提取」同款）
 *   零件行     .layout-part-row（数值照抄 .contour-layer-row）+ 长列表 max-height:180 内部滚动
 *
 * ══════════ 下方面板（照标的 entry.js 实证）══════════
 *   char 872862/1881366  Lo = .stage（Teleport 目标）
 *   char 1656049 bA(t)   anchor: 展开态 {left:0,top:0}；默认 {width:卡片宽, height:卡片高}
 *   char 1656430 km()    anchor.left/top = 卡片位置
 *   char 1655159 yA(t,e) 面板：width=min(720, stageW-32) + translate(-50%,10px) scale(v*max(1,y/u))
 *                        ★ u = e.scale，而本项目 zoomAtPoint 是 scale*factor（放大时变大），
 *                          标的 viewport.scale 语义相反 → 这里传 1/zoom，否则「卡片放大面板缩小」
 *   char 852020  Ee      只读画布不显示面板
 *   char 1658972 J8/qr   点 np-expand 展开/还原
 *
 * ══════════ 数据口径（不变）══════════
 *   rows ← 核对表（分类/名称/尺寸/数量/行身份）· parts ← DXF/轮廓（几何）
 *   分类/零件列表是派生（layoutModelOf 实时算），只有 params/results/containers 落库。
 */
import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { V } from "@/shared/scopes";
import { useBodyDoc, useSelectedIds, useViewScale } from "../../nodes/BodyContext";
import type { NodeBodyProps } from "../../nodes/bodyRegistry";
import { QUICK_MENU_ICONS } from "../../quickMenuIcons";
import { GENERATOR_ICONS } from "../../nodes/generatorIcons";
import { BizPanelShell } from "../panel/BizPanelShell";
import { DropPanel } from "../panel/DropPanel";
import { useStageMetrics } from "../panel/useStageMetrics";
/** 排版数字格式化的唯一归属地（fmtClock 在此，渲染层只消费）*/
import { fmtClock } from "../layout/metrics";
import { BizBlock as Block } from "./BizBlock";
import { CONTOUR_ICONS } from "./contourIcons";
import { businessOf, withBusiness, type BusinessLayoutParams, type BusinessLayoutContainer, type BusinessLayoutPartOverride, type BusinessLayoutRotation } from "../types";
import { sizeCheckText } from "../contour/export/geometry";
import { simplifyRing } from "../contour/algo/simplify";
import { BOARD_PRESETS, bucketParamsOf, layoutTimeLimitSec, paramSourceText, timePresetForKey, timePresetsOf } from "../layout/params";
import { ASSIGNABLE_KINDS, bucketSpecText, materialLabelOf, type MaterialKind } from "../layout/materialRules";
import { isExcluded, toggleExcluded, isRowPicked, toggleRowPicked, setBucketRows, invertBucketRows, pickedRowCount, isBucketFiltered, type RowSelection } from "../layout/buckets";
import { LayoutStage } from "../layout/LayoutStage";
import { resultFreshnessOf, staleText, type Freshness } from "../layout/freshness";
import { exportNesting } from "../layout/exportNesting";
import { normalizePolygonToOrigin } from "../layout/virtualStrip";
import { runKeyOf, type NestingUiState } from "../layout/types";
import { useLayoutModel } from "../layout/useLayoutModel";
import { linkedRidsOf, trueRidOf } from "../flow/commit";

/** 桶切换条上的运行态小标（排队中 / 排样中 / 失败带原因）；空闲与提示不标 */
function bucketRunChip(st: NestingUiState | undefined): React.ReactNode {
    if (!st || st.status === "notice") return null;
    const [text, color, title] =
        st.status === "queued"
            ? ["排队中", "var(--ink-faint)", "排队中：前面的桶排完就轮到它"]
            : st.status === "running"
              ? ["排样中", "var(--accent)", st.phase || "排样中"]
              : ["失败", "var(--danger)", `排样失败：${st.message}`];
    return (
        <span title={title} style={{ marginLeft: 4, fontSize: 11, color }} {...V}>
            {text}
        </span>
    );
}
/* 一维排版（木方）面板：算法移植自源码 wood-layout/layout.js */
import { Wood1DPanel } from "../layout/wood1dPanel";
import { Wood1DStage } from "../layout/wood1dStage";
import type { LayoutPart } from "../layout/model";
import { useWood1D } from "../layout/useWood1D";
/* 容器轮廓导入：复用 DXF 节点同一个解析器（不新增第二套解析）*/
import { parseDxfBytes, sha256OfBytes } from "../dxf/parse-dxf";
import { dxfRowIdOf } from "../dxf/rowId";


/** 缺几何的原因（判定在 layout/model.ts，这里只管怎么说）*/
type MissingReason = NonNullable<LayoutPart["missingReason"]>;
/**
 * ★ 2026-11-26 缺几何原因 → 说明：零件行悬停、底部提示、开排确认共用这一份。
 *   几何按行身份配对，不再有「名称未填 / 名称对不上 DXF」这类说法。
 */
const MISSING_TEXT: Record<MissingReason, string> = {
    noMatch: "连着的 DXF 里没有这一行的裁片（这行不是这份 DXF 解析出来的，或 DXF 还没解析完）",
    unbound: "没有轮廓绑定这一行，去轮廓卡「绑定行」里选上",
    hidden: "绑定的轮廓被隐藏，在轮廓卡里取消隐藏即可",
    uncalibrated: "本图没校准、这行也没有尺寸，不知道多大；在轮廓卡校准或给这行填尺寸",
    conflict: "对上多份几何，在零件列表里选用哪一份",
};
const MISSING_ORDER: readonly MissingReason[] = ["noMatch", "unbound", "hidden", "uncalibrated", "conflict"];

export function LayoutNode({ node }: NodeBodyProps) {
    const doc = useBodyDoc();
    /* 选中集走独立上下文（doc 不再随选中换引用）*/
    const selectedIds = useSelectedIds();
    /* ★ 2026-11-25 渲染里随缩放更新的值走独立上下文（doc.scale 不再触发重渲染）*/
    const viewScale = useViewScale();
    /* ★ 2026-11-20 判据分工：排版卡的参数/开始排版全是操作 → 权限 canEdit，不看缩放。 */
    const editable = doc.canEdit;

    /* ★ GB-16 P6 模型只随「影响它的输入」重算（不挂 doc：排样运行态 / 选中 / 高亮变化不重算），见 layout/useLayoutModel */
    const allNodes = doc.allNodes();
    const { model } = useLayoutModel(allNodes, doc.connections(), node.id);

    /**
     * ★ GB-16 P6 联动高亮：画布的高亮身份（真身行 id）→ 本卡哪些零件亮。
     *   点零件（列表行 / 排版图）= 设高亮身份；核对表那一行、轮廓卡那条轮廓读同一个身份一起亮。
     *   比对口径唯一：flow/commit.linkedRidsOf（零件 rid 先溯源到真身再比）。
     */
    const highlightedRid = doc.highlightedRid ?? null;
    const linkedRids = useMemo(
        () => linkedRidsOf(allNodes, highlightedRid, model.pickerGroups.flatMap((g) => g.parts.map((p) => p.rid))),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [highlightedRid, model],
    );
    const pickPart = useCallback(
        (rid: string) => doc.highlightRid?.(linkedRids.has(rid) ? "" : trueRidOf(doc.allNodes(), rid)),
        [doc, linkedRids],
    );

    const data = businessOf(node)?.layout;

    /** 三个折叠块（照轮廓卡：默认收起参数、展开列表） */
    const [openParams, setOpenParams] = useState(true);
    const [openWoodRows, setOpenWoodRows] = useState(true);
    const [openStandard, setOpenStandard] = useState(false);
    const [openParts, setOpenParts] = useState(true);

    /**
     * 排版方式两态（用户 2026-11-11 定稿：接一维排版，标签页切换）：
     *   · 2d = 二维排版 —— 在板材/卷材上排零件轮廓（环保板材/人造革/头层牛皮/海绵… 9 类）
     *   · 1d = 一维排版 —— 整根木方切成多段（木方）
     * 源项目口径（materialUsage.js LAYOUT_DIMENSIONS）：分页按**排版方式**分，
     *   不按业务系统分 —— 一件活怎么排，取决于料的形状。
     */
    const [dim, setDim] = useState<"2d" | "1d">("2d");

    /*
     * 一维排版的**参数与计算唯一持有处**（useWood1D）。
     * 为什么提到这里：卡片上面（Wood1DPanel）和下面画布（Wood1DStage）必须同一份结果 ——
     * 各自算一遍的话，上面改套数、下面图不跟着变。
     * enabled = dim === "1d"：二维模式下不白算。
     */
    const wood1d = useWood1D(
        node,
        model.woodGroups,
        model.woodPickerGroups.length + model.woodExcludedGroups.length > 0,
        dim === "1d",
    );
    /** 写回提示条（一次性文案；成功/失败都写这里）*/

    /** 面板展开态（标的 Yo）*/

    /**
     * 面板挂载点（**只在展开态需要**）。
     * 默认态面板就地渲染在卡片 DOM 内（照标的 Teleport disabled），不需要任何测量。
     */
    /* 舞台尺寸与 portal 容器：共享 hook（排版/BOM 共用一份测量）*/
    const { stageEl, stageW, stageH } = useStageMetrics();

    /**
     * ★ 2026-11-11 桶选择（用户：「用点哪个就排哪个」，UI 仿轮廓页多帧切换）。
     *
     * 为什么需要：分桶键是 **类别+名称+物料描述**，一个排版节点下常有多桶；
     *   以前硬取 groups[0]，用户只能排第一个桶，其余桶根本没入口。
     *
     * 选中的桶按 key 记住（key = 类别|名称|描述，稳定）；桶被删/重建时自动落回第一个。
     */
    const [activeBucketKey, setActiveBucketKey] = useState<string>("");
    const group = useMemo(() => {
        const list = model.groups;
        if (!list.length) return null;
        return list.find((g) => g.key === activeBucketKey) ?? list[0] ?? null;
    }, [model.groups, activeBucketKey]);

    /**
     * ★ 2026-11-15：**同一个桶、但零件没被行选择裁过**的那份（勾选器专用）。
     *
     * 为什么不能用 group：`group.parts` 已经被 pickRows 裁掉了未勾选的零件，
     *   用它渲染零部件列表 → 取消勾选后那一行**从列表消失**，用户再也勾不回来。
     * pickerGroups 只按桶排除过滤、行保持完整，正合适。
     *
     * 显示与执行仍然各归各：列表读这里，排样/反写只吃 group。
     */
    const pickerGroup = useMemo(() => {
        if (!group) return null;
        return model.pickerGroups.find((g) => g.key === group.key) ?? group;
    }, [model.pickerGroups, group]);

    /**
     * ★ GB-16 P3 **当前桶**的有效参数（layout/params.bucketParamsOf：排样请求、画布同一个读口）。
     *   参数区显示的、改的都是这个桶的；每项标来源（默认 / 卡片 / 备注 / 手改）。
     *   容器（皮张）只属于皮料桶：bucketContainers 对其余桶恒为空。
     */
    const bucketParams = useMemo(() => bucketParamsOf(data, group), [data, group]);
    const params: BusinessLayoutParams = bucketParams.params;
    const bucketContainers = bucketParams.containers;

    /**
     * ★ GB-16 P4（用户 D1）每个桶的结果还算不算数 —— 与 producer 反写**同一个判定**（layout/freshness）。
     *   过期 = 结果保留、标「已过期」并说原因；producer 不反写利用率；「重排」键就是开始排版键。
     */
    /* ★ 2026-11-27 三态：过期 / 核对中（几何加载中、老存档没有几何指纹 —— 不是过期，几何到了自动重判）*/
    const notFreshByBucket = useMemo(() => {
        const out = new Map<string, Exclude<Freshness, { state: "fresh" }>>();
        for (const g of model.groups) {
            const r = data?.results?.[g.key];
            if (!r) continue;
            const bp = bucketParamsOf(data, g);
            const f = resultFreshnessOf(r, { params: bp.params, containers: bp.containers, group: g });
            if (f.state !== "fresh") out.set(g.key, f);
        }
        return out;
    }, [data, model.groups]);
    const notFreshNow = group ? (notFreshByBucket.get(group.key) ?? null) : null;
    const staleNow = notFreshNow?.state === "stale" ? notFreshNow : null;
    const checkingNow = notFreshNow?.state === "checking" ? notFreshNow : null;

    /**
     * ★ 2026-11-15：零部件列表上的勾选常用量（判据与白名单都来自纯函数，卡片不自己算）。
     *   rowSel      = 用户设定（落库）
     *   allPickerRids = 该桶全部行 rid（勾选/反选用它做全集，顺序即列表顺序）
     */
    const rowSel = businessOf(node)?.layout?.rowSelection;
    const allPickerRids = useMemo(() => pickerGroup?.parts.map((p) => p.rid) ?? [], [pickerGroup]);

    /**
     * 点桶标题：**排除 / 恢复**该桶（用户 2026-11-14："用户控制哪些数据需要排版"）。
     *
     * 一次写入做两件事，都走同一条 updateNode 通道：
     *   ① 切换 excludedBuckets（用户设定，落库；判定只在 layoutModelOf 里生效）
     *   ② 排除时**连带删掉该桶的 results** —— 反推利用率遍历的是 results 不是 groups，
     *      不删就会出现"已排除却还在反推、还在写利用率"。
     *      恢复时结果本来就没有了，重排一次即可（结果是可重算的派生品）。
     */
    const toggleBucketExcluded = (key: string) => {
        if (!editable) return;
        const nextExcluded = toggleExcluded(businessOf(node)?.layout?.excludedBuckets, key);
        const nowExcluded = nextExcluded.includes(key);
        doc.updateNode(node.id, (n) => {
            const prev = businessOf(n)?.layout ?? {};
            const nextResults = { ...(prev.results ?? {}) };
            if (nowExcluded) delete nextResults[key];
            return withBusiness(n, {
                layout: { ...prev, excludedBuckets: nextExcluded, results: nextResults },
            });
        });
        /* 不另造提示通道（本卡只有 containerNotice，语义不同）：桶变灰 + title 已是反馈 */
    };

    /**
     * ★ 2026-11-15：改「行级参与选择」（用户定稿「选甲」）。
     *
     * 与 toggleBucketExcluded 同一条规矩：一次写入做两件事。
     *   ① 写 rowSelection（用户设定，落库；过滤只在 layoutModelOf 生效）
     *   ② **连带删掉该桶的 results** —— 参与范围变了，旧结果只代表旧范围；
     *      留着就会出现"勾掉 17 件、反写还按 20 件的结果算"这种错数，
     *      而且反推遍历的是 results 不是 groups（同排除的教训）。
     *
     * @param key     桶键
     * @param next    新的选择表（由 buckets.ts 的纯函数算出，卡片不自己拼）
     */
    const applyRowSelection = (key: string, next: RowSelection) => {
        if (!editable) return;
        doc.updateNode(node.id, (n) => {
            const prev = businessOf(n)?.layout ?? {};
            const nextResults = { ...(prev.results ?? {}) };
            /* 该桶原来有结果 → 范围变了就作废（重排才有新结果）*/
            if (nextResults[key]) delete nextResults[key];
            return withBusiness(n, {
                layout: { ...prev, rowSelection: next, results: nextResults },
            });
        });
    };

    /** 勾一行 / 取消一行 */
    const toggleRow = (bucketKey: string, rid: string, allRids: readonly string[]) =>
        applyRowSelection(bucketKey, toggleRowPicked(businessOf(node)?.layout?.rowSelection, bucketKey, rid, allRids));

    /** 全选 / 清空 / 反选（产出的都是白名单，数据层不存"模式"）*/
    const setRows = (bucketKey: string, rids: readonly string[]) =>
        applyRowSelection(bucketKey, setBucketRows(businessOf(node)?.layout?.rowSelection, bucketKey, rids));

    const invertRows = (bucketKey: string, allRids: readonly string[]) =>
        applyRowSelection(bucketKey, invertBucketRows(businessOf(node)?.layout?.rowSelection, bucketKey, allRids));

    /**
     * ★ GB-16 P2 几何冲突时选用哪一份（用户 D3）。键 = 零件身份，同零件的拆分行一起生效。
     *   与改勾选同一条规矩：几何变了，该桶旧结果不再代表现在的零件 → 连带作废。
     */
    const pickGeometry = (bucketKey: string, key: string, candidateId: string) => {
        if (!editable) return;
        doc.updateNode(node.id, (n) => {
            const prev = businessOf(n)?.layout ?? {};
            const nextResults = { ...(prev.results ?? {}) };
            if (nextResults[bucketKey]) delete nextResults[bucketKey];
            return withBusiness(n, {
                layout: { ...prev, geometryPick: { ...(prev.geometryPick ?? {}), [key]: candidateId }, results: nextResults },
            });
        });
    };

    /**
     * ★ GB-16 P6 D6 单件朝向（旋转档覆盖 / 镜像）。键 = 零件身份（同零件的拆分行一起生效）。
     *   与改参数同一条规矩（D1）：**不删结果** —— 输入指纹带着朝向，旧结果自动标「已过期」、不再反写。
     *   回到「跟卡片」就删掉这个键（不存默认值，免得卡片旋转档改了它还卡在旧值上）。
     */
    const setPartOverride = (key: string, p: BusinessLayoutPartOverride) => {
        if (!editable) return;
        doc.updateNode(node.id, (n) => {
            const prev = businessOf(n)?.layout ?? {};
            const all = { ...(prev.partOverrides ?? {}) };
            const merged: BusinessLayoutPartOverride = { ...(all[key] ?? {}), ...p };
            const next: BusinessLayoutPartOverride = {
                ...(merged.rotations ? { rotations: merged.rotations } : {}),
                ...(merged.mirror ? { mirror: true } : {}),
            };
            if (next.rotations || next.mirror) all[key] = next;
            else delete all[key];
            return withBusiness(n, { layout: { ...prev, partOverrides: all } });
        });
    };

    /** ★ GB-16 P3 改参数 = 改**当前桶**（只存手改过的字段，其余继续跟料种 / 备注默认走）*/
    const patch = (p: Partial<BusinessLayoutParams>) => {
        if (!editable || !group) return;
        const key = group.key;
        doc.updateNode(node.id, (n) => {
            const prev = businessOf(n)?.layout ?? {};
            const byBucket = { ...(prev.paramsByBucket ?? {}) };
            byBucket[key] = { ...(byBucket[key] ?? {}), ...p };
            return withBusiness(n, { layout: { ...prev, paramsByBucket: byBucket } });
        });
    };

    /** ★ GB-16 P3 恢复当前桶的默认参数（删掉手改）*/
    const resetBucketParams = () => {
        if (!editable || !group) return;
        const key = group.key;
        doc.updateNode(node.id, (n) => {
            const prev = businessOf(n)?.layout ?? {};
            const byBucket = { ...(prev.paramsByBucket ?? {}) };
            delete byBucket[key];
            return withBusiness(n, { layout: { ...prev, paramsByBucket: byBucket } });
        });
    };

    /**
     * ★ GB-16 P3（D10）给未识别料种指定料种：按**类别**记住（本卡），同类别的行都跟着走。
     *   桶身份不变（materialRules 按注册表口径算键），所以行勾选、排除都不丢。
     */
    const assignMaterialKind = (category: string, kind: MaterialKind | "") => {
        if (!editable) return;
        doc.updateNode(node.id, (n) => {
            const prev = businessOf(n)?.layout ?? {};
            const next = { ...(prev.materialKinds ?? {}) };
            if (kind) next[category] = kind;
            else delete next[category];
            return withBusiness(n, { layout: { ...prev, materialKinds: next } });
        });
    };


    /**
     * 容器轮廓（皮张/板）：存在 `layout.containers`，**不在 params 里**
     * （源项目 App.tsx:479-504 也是把 containers 与 params 分开传）。
     * 写回走与 patch 同一条 updateNode 通道，不另开路径。
     */
    const containers: BusinessLayoutContainer[] = data?.containers ?? [];
    /** 容器导入的提示行（成功/失败都写这里，不弹窗）*/
    const [containerNotice, setContainerNotice] = useState("");
    const [containerBusy, setContainerBusy] = useState(false);
    const containerInput = useRef<HTMLInputElement | null>(null);

    const patchContainers = (next: BusinessLayoutContainer[]) => {
        if (!editable) return;
        doc.updateNode(node.id, (n) =>
            withBusiness(n, {
                layout: { ...(businessOf(n)?.layout ?? {}), containers: next },
            }),
        );
    };

    /**
     * 导入一张容器轮廓（DXF）。
     *
     * 为什么取「面积最大的那条闭合轮廓」：
     *   皮张/板的图纸里，外框（要排进去的那张皮）一定是最大的那条；
     *   里面的零件都比它小。源项目也是「父页解析后下发一整个轮廓」。
     *   取最大 + 把点数/面积回报给用户，让他能一眼看出是不是取对了。
     */
    const importContainer = async (file: File) => {
        setContainerBusy(true);
        setContainerNotice("");
        try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            /* 只取几何、不落行；行号仍走唯一生成器，避免再出现第二种种子口径 */
            const sha = await sha256OfBytes(bytes);
            const out = parseDxfBytes(bytes, file.name, (i) => dxfRowIdOf(sha, i));
            if (!out.parts.length) {
                setContainerNotice("这个 DXF 里没有解析出闭合轮廓");
                return;
            }
            const biggest = out.parts.reduce((a, b) => (b.areaMm2 > a.areaMm2 ? b : a));
            const label = biggest.pieceName ? `${file.name} · ${biggest.pieceName}` : file.name;
            /* ⚠ 必须**规范化后存**：后端 sparrowNativeService.js:238-242 把容器轮廓平移到
               「左下角 = (0,0)」才交给引擎，零件坐标就落在这个原点坐标系里。
               DXF 里的绝对坐标（如 x=1000..4000）若原样存，画布轮廓会与零件整体错开一个偏移量
               —— 这就是"画布整个乱了"的根因。 */
            /* ★ GB-19（用户 2026-11-26 选 5a）：皮张轮廓与自动提取同一个精简函数（单位 mm，面积回正），不另写一份。
               像素默认值后来改成 2px；这里坐标是毫米，钉死 ε=1mm，避免皮张导入被旋钮默认带走。 */
            const simplified = simplifyRing(biggest.points.map(([x, y]) => ({ x, y })), { epsilon: 1 }).map((p) => [p.x, p.y] as [number, number]);
            patchContainers([
                ...containers,
                { label, path: file.name, points: normalizePolygonToOrigin(simplified) },
            ]);
            setContainerNotice(
                `已导入：${simplified.length} 个点（原 ${biggest.points.length}）、面积 ${(biggest.areaMm2 / 1e6).toFixed(3)} m²（取最大轮廓）`,
            );
        } catch (e) {
            setContainerNotice(`解析失败：${e instanceof Error ? e.message : String(e)}`);
        } finally {
            setContainerBusy(false);
        }
    };

    const missing = group?.missingGeo ?? 0;
    /** ★ 2026-11-27 几何还在加载的零件（刷新后 DXF 解析中；不算缺几何，但这时不能开排）*/
    const loadingCount = (group?.parts ?? []).filter((p) => p.geoLoading).length;

    /**
     * 排样运行态（**界面内存态**，★ GB-16 P5 按「卡 + 桶」一份，持有者 layout/service，经 BodyDoc 注入）。
     * 卡片只读它 —— 流在服务里，所以面板收起再展开、切桶再切回来状态都在。
     * 无条目 = 空闲；queued 排队中 / running 排样中 / error 失败（带原因）/ notice 提示（如已放弃）。
     */
    const runStateOf = (bucketKey: string): NestingUiState | undefined => doc.nestingUi?.[runKeyOf(node.id, bucketKey)];
    const runState = group ? runStateOf(group.key) : undefined;
    const isRunningNow = runState?.status === "running";
    const isQueuedNow = runState?.status === "queued";
    /** 本卡还有没有桶在排队 / 在跑（「全部排」键据此灰掉，避免重复排队）*/
    const anyBucketBusy = model.groups.some((g) => {
        const st = runStateOf(g.key)?.status;
        return st === "queued" || st === "running";
    });

    /**
     * ★ 2026-11-15：排样实时用时（用户要求"这里加一个即时排版时间展示"）。
     *
     * 为什么要有：sparrow 是"越算越好"的引擎，跑起来只有一句"探索中…"，
     *   用户完全不知道还要多久、该不该停 —— 这正是"什么时候算完成"没人答得上来的表现，
     *   也和后面那个"点停止结果就没了"的坑互为因果（看不见进度只能盲点停止）。
     *
     * 实现要点：
     *   · 只在 running 时走秒；停下来立刻归零，不残留上一轮的读数
     *   · 单独一个 state，**只让这一行文案重渲染**（不要每秒重算整个卡片）
     *   · 起点用 runState.startedAt（服务起跑时写入的真实时间戳；刷新后接管沿用原起点），
     *     这样面板收起再展开、重渲染或刷新页面，读数都不会跳
     *   · ⚠ hook 必须放在组件顶层（本文件被 check:hooks 检查，条件分支里加 hook 会白屏）
     */
    const runningStartedAt = runState?.status === "running" ? runState.startedAt : 0;
    const [elapsedSec, setElapsedSec] = useState(0);
    useEffect(() => {
        if (!isRunningNow || !runningStartedAt) {
            setElapsedSec(0);
            return;
        }
        const tick = () => {
            setElapsedSec(Math.max(0, Math.floor((Date.now() - runningStartedAt) / 1000)));
        };
        tick();
        const id = setInterval(tick, 1000);
        return () => clearInterval(id);
    }, [isRunningNow, runningStartedAt]);

    /** 结果（按分类存，取当前组的）*/
    /* ★ 结果按**桶 key**存（同一类别下多桶各存各的，不再互相覆盖）*/
    const savedResult = group ? businessOf(node)?.layout?.results?.[group.key] : undefined;

    /**
     * 画布上**人工微调**已排零件的回写（用户 2026-11-10：画布交互第三阶段）。
     * 只改坐标 xMm/yMm —— 不改角度/尺寸：
     *   改尺寸或角度就不是"引擎算出来的那版"了，会让利用率/越界自检全部失真。
     * 位置改动是安全的：它只表达"我想把这个件挪一点"，账上的面积/利用率不变。
     */
    const movePlacements = useCallback(
        (moves: { key: string; xMm: number; yMm: number; angleDeg?: number }[]) => {
            if (!group || !moves.length) return;
            const resKey = group.key;
            doc.updateNode(node.id, (cur) => {
                const layout = businessOf(cur)?.layout;
                const res = layout?.results?.[resKey];
                if (!layout || !res) return cur;
                const byKey = new Map(moves.map((m) => [m.key, m]));
                let touched = false;
                const placements = res.placements.map((p) => {
                    const mv = byKey.get(`${p.rid}-${p.copyIndex}-${p.bin}`);
                    if (!mv) return p;
                    const angleDeg = mv.angleDeg ?? p.angleDeg;
                    if (mv.xMm === p.xMm && mv.yMm === p.yMm && angleDeg === p.angleDeg) return p;
                    touched = true;
                    return { ...p, xMm: mv.xMm, yMm: mv.yMm, angleDeg };
                });
                if (!touched) return cur;
                return withBusiness(cur, {
                    layout: { ...layout, results: { ...layout.results, [resKey]: { ...res, placements } } },
                });
            });
        },
        [doc, group, node.id],
    );
    const orientationOf = useCallback(
        (rid: string) => {
            for (const g of model.pickerGroups) {
                const part = g.parts.find((item) => item.rid === rid);
                if (part?.orientation) return part.orientation;
            }
            return group?.parts.find((item) => item.rid === rid)?.orientation ?? null;
        },
        [model.pickerGroups, group],
    );
    const locatePart = useCallback(
        (rid: string) => {
            setOpenParts(true);
            pickPart(rid);
            requestAnimationFrame(() => {
                const el = document.querySelector(`[data-part-rid="${CSS.escape(rid)}"]`);
                (el as HTMLElement | null)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
            });
        },
        [pickPart],
    );
    /** 运行中的中间解（后端边算边推，画布据此“边排边看”）*/
    /**
     * 下传给画布的 live 帧。
     * ★ frozen=true（用户点了「最佳效果」）时**不下传** —— LayoutStage 的取数优先级是
     *   「preview 优先、无则 result」，于是自动落回已存的最优解图。
     *   照标的 App.tsx:35392 的 visibleResult = showingLive ? live.result : result，
     *   优先级只有呈现层那一处，这里不另写一套判断。
     */
    /* 收窄一次（runState 是联合类型）：下面四个量都从 running 派生，不再各处重复判 status */
    const running = runState?.status === "running" ? runState : null;
    /** 当前是否在「看最优解」—— 按钮文案/图标/pressed 的唯一依据 */
    const bestViewOn = !!running?.frozen;
    /*
     * ★ 2026-11-27 冻结时显示**本次的最优可行解**（running.best），不是退回上一次落库的结果。
     *   修前：冻结 = 不下传 → LayoutStage 落到 savedResult（上一次排样），用户看到的数值与本次无关。
     */
    const livePreview = running ? (bestViewOn ? (running.best ?? null) : (running.preview ?? null)) : null;
    /**
     * 「最佳效果」可点判据 —— 标的原文是 `disabled={!result}`（App.tsx:91249）。
     * 我们的等价：得**有东西可显示**才让切 ——
     *   · 已冻结（结果已在节点里）／· 已经来过 live 帧（有最优解可存）／· 本来就有存好的结果
     * 三者都没有 = 一次都还没排出来 → 灰着，不给了点了存个空。
     */
    /* ★ 2026-11-27 只有搜到过可行解才能看「最佳效果」（显示的是它）；已冻结时允许切回 */
    const bestViewEnabled = bestViewOn || !!running?.best;

    /*
     * 一维排版（木方）不跑后端排样，没有「排样中 / N 张 / 缺几何」这些二维状态：
     *   状态只看有没有接到料，逐规格的根数/利用率在面板里显示。
     */
    const statusText = dim === "1d"
        ? model.hasRows
            ? "一维就绪"
            : "等待接料"
        : isRunningNow
          ? runState?.phase || "排样中"
          : isQueuedNow
            ? "排队中"
          : runState?.status === "error"
            ? "排样失败"
            : !model.hasRows
              ? "等待接料"
              : missing > 0
                ? "缺几何"
                : savedResult
                  ? staleNow
                    ? "已过期"
                    : checkingNow
                      ? "核对中"
                      : `${savedResult.sheets} 张`
                  : loadingCount > 0
                    ? "几何加载中"
                    : "就绪";
    const statusTone: "ok" | "warn" | "error" | "muted" = dim === "1d"
        ? model.hasRows
          ? "ok"
          : "muted"
        : isRunningNow || isQueuedNow
          ? "ok"
          : runState?.status === "error"
            ? "error"
            : !model.hasRows
              ? "muted"
              : missing > 0 || (savedResult && staleNow)
                ? "warn"
                : checkingNow || loadingCount > 0
                  ? "muted"
                  : "ok";

    const presetKey =
        BOARD_PRESETS.find(([key]) => {
            if (key === "custom") return false;
            const [w, l] = key.split("x").map(Number);
            return w === params.binLength && l === params.binWidth;
        })?.[0] ?? "custom";

    /**
     * 缺几何的零件（名称 + rid）。
     * 用处：① 点排版前弹确认时列出名字 ② 底部提示点名 ③ 列表行标红。
     * ★ 2026-11-26 按**原因**分（layout/model.ts missingReason）。以前按 part.name 分「未填名称 / 名称对不上」，
     *   而 part.name 那时其实是物料名 → 无片名的 DXF 片被报成「名称对不上 DXF」，指错了方向。
     */
    const missingParts = (group?.parts ?? []).filter((p) => !p.points && !p.geoLoading);
    /** ★ GB-16 P2 几何冲突、还没选用哪一份的（底部提示单独说）*/
    const missingConflict = missingParts.filter((p) => p.missingReason === "conflict");
    /** 按原因分组的一句句说明（底部提示与开排确认共用）*/
    const missingLines = MISSING_ORDER.flatMap((reason) => {
        const list = missingParts.filter((p) => (p.missingReason ?? "noMatch") === reason);
        if (!list.length) return [];
        const names = list.slice(0, 3).map((p) => p.name || "(未命名)").join("、") + (list.length > 3 ? " 等" : "");
        return [`${list.length} 种（${names}）：${MISSING_TEXT[reason]}`];
    });
    /** 有几何、真能排的零件数（加载中的不算能排）*/
    const usableCount = (group?.parts.length ?? 0) - missingParts.length - loadingCount;



    /**
     * 能开始排样：可编辑 + 有零件 + **至少一件有几何** + 当前没在跑。
     * 用户口径 2026-11-09（方案 C）：缺部分几何不再一刀切禁用，
     * 改成"能点，但点下去先确认只排其余部分"。
     */
    const canRun = editable && !!group && usableCount > 0 && loadingCount === 0 && !isRunningNow && !isQueuedNow;

    /* 参数单元格（照轮廓卡 paramCell：label > span + 控件）*/
    /** @param field ★ GB-16 P3 按桶参数的字段名：标签后标来源（默认 / 卡片 / 备注 / 手改）*/
    const cell = (label: string, control: React.ReactNode, field?: keyof BusinessLayoutParams) => (
        <label {...V}>
            <span {...V}>
                {label}
                {field ? (
                    <em className={`layout-param-src is-${bucketParams.sources[field]}`} {...V}>
                        {paramSourceText(bucketParams.sources[field])}
                    </em>
                ) : null}
            </span>
            {control}
        </label>
    );

    /**
     * 排版图区显隐 = **跟着节点选中态**（对齐标的交互，用户口径 2026-11-10）：
     *   · 点卡片 → 节点被选中 → 面板出现
     *   · 点画布空白 → 选中被清空（marquee.ts mergeSelection(…, [], false) → []）→ 面板消失
     *   · 默认不显示；新建节点 / 连线后已自动 setSelection([created.id]) → 自动出现
     * ⚠ 不是"收起动画"，是**根本不渲染**（从画布消失）。
     * ⚠ 选中态唯一 owner 是 EditorStage.selection，这里只读（经 BodyContext 透传）。
     */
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

    /** 图区（排版画布）—— 全项目唯一一处（展开态与普通态共用，避免改一处漏一处）*/
    /*
     * 图区（卡片下方的预览）—— **一个容器，里面按排版方式换内容**。
     * 二维 = LayoutStage（排样图），一维 = Wood1DStage（切割图）；
     * 外壳 div、DropPanel、放大态都只有一份（之前 div 被三元复制了两遍，
     * 改一处容易漏另一处 —— 用户 2026-11-11 要求"共用一个容器"就是这个意思）。
     */
    const stageSlot = (
        <div className="layout-panel-canvas" {...V}>
            {dim === "1d" ? (
                <Wood1DStage
                    plan={wood1d.plan}
                    emptyText={
                        !model.hasRows
                            ? "等待接料 · 连用料表或核对表（只处理「类别 = 木方」的行）"
                            : "上游用料表里没有「木方」行"
                    }
                />
            ) : (
                <LayoutStage
                    onMovePlacements={movePlacements}
                    linkedRids={linkedRids}
                    onPickPart={pickPart}
                    partActions={{
                        orientationOf,
                        onSetOrientation: setPartOverride,
                        onLocatePart: locatePart,
                    }}
                    editable={editable}
                    group={group}
                    params={params}
                    result={savedResult}
                    preview={livePreview}
                    containers={bucketContainers}
                    emptyText={
                        !model.hasRows
                            ? "等待接料 · 连核对表（数据）与 DXF/轮廓（几何）"
                            : !model.hasGeometry
                              ? "有数据、缺几何 · 把 DXF 或轮廓连进来"
                              : "这组零件还没有可用几何"
                    }
                />
            )}
        </div>
    );

    return (
        <>
            {/* ══════ 卡片正文：与轮廓卡同一套壳（BizPanelShell + BizBlock）══════ */}
            <BizPanelShell
                className="layout-card"
                icon={QUICK_MENU_ICONS.TABLE}
                title={node.title || "排版"}
                status={statusText}
                statusTone={statusTone}
                media={
                    <>
                        {/* 滚动区（照轮廓卡 .contour-scroll）：三个折叠块 */}
                        <div className="contour-scroll" {...V}>
                            {/*
                              ══ 排版方式两态（用户 2026-11-11：接一维排版，标签页切换）══
                              源项目按「排版方式」分页而不是按业务系统：一件活怎么排取决于料的形状
                              （materialUsage.js LAYOUT_DIMENSIONS 原文）。
                              一维 = 整根料切成多段（木方）；二维 = 在板/卷材上排轮廓（9 类）。
                            */}
                            <div className="mj-mode-tabs layout-dim-tabs" {...V}>
                                <button
                                    type="button"
                                    className={dim === "2d" ? "on" : ""}
                                    onClick={() => setDim("2d")}
                                    title="在板材/卷材上排零件轮廓（环保板材、人造革、头层牛皮、海绵…）"
                                    {...V}
                                >
                                    二维排版
                                </button>
                                <button
                                    type="button"
                                    className={dim === "1d" ? "on" : ""}
                                    onClick={() => setDim("1d")}
                                    title="整根木方切成多段（切割方案 + 根数 + 利用率）"
                                    {...V}
                                >
                                    一维排版
                                </button>
                            </div>



                            {/*
                              ══ 桶切换（用户 2026-11-11：「用点哪个就排哪个」，UI 仿轮廓页多帧切换）══
                              分桶键 = 类别 + 名称 + 物料描述，所以一个节点下常有多桶；
                              以前硬取第一个桶，其余桶没有入口。这里用项目现成的分段控件
                              （.biz-panel-seg，与轮廓卡的多图切换同一个类、同一套数值），不新增样式。
                            */}
                            {/*
                             * 桶条（2026-11-14 加"排除"能力）：每个桶上都有删除入口，
                             * 用户可控制哪些数据参与排版 —— "不是所有数据都要"。
                             *
                             * ★为什么不把"点整个标题"直接做成删除：
                             *   点标题原本是**选中该桶**（用户 2026-11-11 定稿「点哪个排哪个」），
                             *   直接改成删除会把选中功能弄没（退化）。
                             *   所以：正常桶 = 点标题选中 / 点标题右侧 × 排除；
                             *         已排除桶 = 灰态删除线，点整块即恢复（它不在候选里，选中无意义）。
                             */}
                            {dim === "2d" && model.groups.length + model.excludedGroups.length > 1 ? (
                                <div className="layout-bucket-switch biz-panel-seg" {...V}>
                                    {[...model.groups, ...model.excludedGroups].map((g) => {
                                        const off = isExcluded(businessOf(node)?.layout?.excludedBuckets, g.key);
                                        return (
                                            <button
                                                key={g.key}
                                                type="button"
                                                className={off ? "" : g.key === group?.key ? "on" : ""}
                                                style={off ? { opacity: 0.45, textDecoration: "line-through" } : undefined}
                                                title={
                                                    off
                                                        ? `已排除：不参与排版与反推 · 点击恢复（${g.category} · ${g.name}${g.desc ? " · " + g.desc : ""}）`
                                                        : `${g.category} · ${g.name}${g.desc ? " · " + g.desc : ""}（${g.parts.length} 种零件 / ${g.totalQty} 件）· 右侧 × 可排除`
                                                }
                                                onClick={() => (off ? toggleBucketExcluded(g.key) : setActiveBucketKey(g.key))}
                                                {...V}
                                            >
                                                <em {...V}>{g.name || g.category}</em>
                                                {bucketRunChip(runStateOf(g.key))}
                                                {notFreshByBucket.has(g.key) ? (
                                                    <span
                                                        title={staleText(notFreshByBucket.get(g.key)!)}
                                                        style={{
                                                            marginLeft: 4,
                                                            fontSize: 11,
                                                            color: notFreshByBucket.get(g.key)!.state === "stale" ? "var(--warn)" : "var(--text-muted)",
                                                        }}
                                                        {...V}
                                                    >
                                                        {notFreshByBucket.get(g.key)!.state === "stale" ? "已过期" : "核对中"}
                                                    </span>
                                                ) : null}
                                                {off ? null : (
                                                    <span
                                                        role="button"
                                                        aria-label="排除该桶"
                                                        title="排除：不参与排版与反推（可再点恢复）"
                                                        /* 阻止冒泡：否则会先选中再排除，视觉闪一下 */
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            toggleBucketExcluded(g.key);
                                                        }}
                                                        style={{ marginLeft: 6, opacity: 0.6 }}
                                                        {...V}
                                                    >
                                                        ×
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            ) : null}


                            {/* ★ GB-16 P3（D10）未识别料种：单独成桶、标红，不参与排样；按类别指定一次，本卡记住 */}
                            {model.unknownGroups.length > 0 || Object.keys(data?.materialKinds ?? {}).length > 0 ? (
                                <div className="layout-unknown" {...V}>
                                    {model.unknownGroups.map((u) => (
                                        <div key={u.key} className="layout-unknown-row is-unknown" {...V}>
                                            <b title={`${u.category || "未分类"} · ${u.name}${u.desc ? " · " + u.desc : ""}`} {...V}>
                                                未识别料种：{u.category || "未分类"} · {u.name || "—"}（{u.rowCount} 行，不参与排样）
                                            </b>
                                            <select
                                                value=""
                                                disabled={!editable}
                                                title="指定后同类别的行都按这个料种分桶、排样（本卡记住）"
                                                onChange={(e) => assignMaterialKind(u.category || "未分类", e.target.value as MaterialKind)}
                                                {...V}
                                            >
                                                <option value="">指定料种…</option>
                                                {ASSIGNABLE_KINDS.map((k) => (
                                                    <option key={k.kind} value={k.kind}>
                                                        {k.label}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    ))}
                                    {Object.entries(data?.materialKinds ?? {}).map(([category, kind]) => (
                                        <div key={`assigned-${category}`} className="layout-unknown-row" {...V}>
                                            <b {...V}>
                                                {category} → {materialLabelOf(kind)}（手动指定）
                                            </b>
                                            <select
                                                value={kind}
                                                disabled={!editable}
                                                onChange={(e) => assignMaterialKind(category, e.target.value as MaterialKind | "")}
                                                {...V}
                                            >
                                                <option value="">取消指定</option>
                                                {ASSIGNABLE_KINDS.map((k) => (
                                                    <option key={k.kind} value={k.kind}>
                                                        {k.label}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    ))}
                                </div>
                            ) : null}

                            {dim === "1d" ? (
                                <>
                                <Wood1DPanel wood={wood1d} onSmartSets={wood1d.smartSets} />
                                {/*
                                 * ★ GB-16 P3 一维桶的排除 / 行勾选：与二维同一套数据（excludedBuckets / rowSelection，
                                 *   同一组写入函数），参与判定只在 layoutModelOf 里做一次，producer 反写吃同一份。
                                 */}
                                {[...model.woodPickerGroups, ...model.woodExcludedGroups].length > 0 ? (
                                    <Block
                                        icon={CONTOUR_ICONS.PART}
                                        title="一维料"
                                        extra={`${model.woodGroups.reduce((n, g) => n + g.parts.length, 0)} 行参与`}
                                        open={openWoodRows}
                                        onToggle={() => setOpenWoodRows((v) => !v)}
                                    >
                                        {[...model.woodPickerGroups, ...model.woodExcludedGroups].map((g) => {
                                            const off = isExcluded(businessOf(node)?.layout?.excludedBuckets, g.key);
                                            const allRids = g.parts.map((p) => p.rid);
                                            return (
                                                <div key={g.key} className="layout-wood-bucket" {...V}>
                                                    <div className="layout-parts-tools" {...V}>
                                                        <b
                                                            style={off ? { opacity: 0.45, textDecoration: "line-through" } : undefined}
                                                            {...V}
                                                        >
                                                            {g.name || g.category}
                                                            {g.desc ? ` · ${g.desc}` : ""}
                                                            {g.assigned ? "（手动指定）" : ""}
                                                        </b>
                                                        <button
                                                            type="button"
                                                            disabled={!editable}
                                                            title={off ? "恢复：参与一维排版与反写" : "排除：不参与一维排版与反写"}
                                                            onClick={() => toggleBucketExcluded(g.key)}
                                                            {...V}
                                                        >
                                                            {off ? "恢复" : "排除"}
                                                        </button>
                                                        {off ? null : (
                                                            <>
                                                                <button type="button" disabled={!editable} onClick={() => setRows(g.key, allRids)} {...V}>
                                                                    全选
                                                                </button>
                                                                <button type="button" disabled={!editable} onClick={() => setRows(g.key, [])} {...V}>
                                                                    清空
                                                                </button>
                                                            </>
                                                        )}
                                                    </div>
                                                    {off ? null : (
                                                        <div className="contour-layers layout-parts-list" {...V}>
                                                            {g.parts.map((part) => {
                                                                const picked = isRowPicked(rowSel, g.key, part.rid);
                                                                return (
                                                                    <div key={part.rid} data-part-rid={part.rid} className={`layout-part-row${picked ? "" : " is-off"}`} {...V}>
                                                                        <input
                                                                            type="checkbox"
                                                                            className="layout-part-check"
                                                                            checked={picked}
                                                                            disabled={!editable}
                                                                            onChange={() => toggleRow(g.key, part.rid, allRids)}
                                                                            {...V}
                                                                        />
                                                                        <b {...V}>{part.name || "(未命名)"}</b>
                                                                        <em {...V}>{part.size || "—"}</em>
                                                                        <span {...V}>×{part.qty}</span>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </Block>
                                ) : null}
                                </>
                            ) : (
                            <>
                            <Block
                                icon={CONTOUR_ICONS.PARAMS}
                                title="排版参数"
                                extra={group ? `${group.parts.length} 种零件` : "未接料"}
                                open={openParams}
                                onToggle={() => setOpenParams((v) => !v)}
                            >
                                <div className="contour-grid" {...V}>
                                    {cell(
                                        "引擎",
                                        <select
                                            value={params.engine}
                                            disabled={!editable}
                                            onChange={(e) => {
                                                /*
                                                 * ★ 2026-11-15 定稿：切引擎**只改引擎**。
                                                 *   两个引擎各存各的时档（timePresetByEngine），
                                                 *   切过去自然显示它那一份，不需要也不能换算 ——
                                                 *   换算过一次就把 sparrow 的 150 塞给过 CLI（实测事故）。
                                                 */
                                                patch({ engine: e.target.value as BusinessLayoutParams["engine"] });
                                            }}
                                            {...V}
                                        >
                                            <option value="sparrow">sparrow</option>
                                            <option value="nestfab">NestFab</option>
                                        </select>,
                                        "engine",
                                    )}
                                    {/* 容器形态（照源项目 App.tsx:1202「有轮廓时隐藏模式选择器」）：
                                        · 没轮廓 → 让用户选 板材/条带/不规则
                                        · 有轮廓 → **锁成不规则**（形状就是模式），要回矩形只能「清空」
                                        源项目靠 worker 的 isSheets = ... || useContainer 强制一致；
                                        我方在 params.ts 用同一个判据，这里同步把 UI 锁住，避免两处判据打架。*/}
                                    {bucketContainers.length > 0
                                        ? cell(
                                              "容器",
                                              <span className="layout-locked-note" {...V}>
                                                  不规则 · {bucketContainers.length} 张
                                              </span>,
                                          )
                                        : cell(
                                              "容器",
                                              <select
                                                  value={params.containerKind}
                                                  disabled={!editable}
                                                  onChange={(e) =>
                                                      patch({
                                                          containerKind: e.target
                                                              .value as BusinessLayoutParams["containerKind"],
                                                      })
                                                  }
                                                  {...V}
                                              >
                                                  <option value="sheet">板材</option>
                                                  <option value="strip">条带</option>
                                                  <option value="outline">不规则</option>
                                              </select>,
                                              "containerKind",
                                          )}
                                    {cell(
                                        "旋转",
                                        <select
                                            value={params.rotations}
                                            disabled={!editable}
                                            onChange={(e) =>
                                                patch({
                                                    rotations: e.target.value as BusinessLayoutParams["rotations"],
                                                })
                                            }
                                            {...V}
                                        >
                                            <option value="free">自由</option>
                                            <option value="quarter">90°</option>
                                            <option value="half">半圈</option>
                                            <option value="none">固定</option>
                                        </select>,
                                        "rotations",
                                    )}
                                    {cell(
                                        "规格",
                                        <select
                                            value={presetKey}
                                            disabled={!editable}
                                            onChange={(e) => {
                                                const key = e.target.value;
                                                if (key === "custom") return;
                                                /*
                                                 * 规格字符串语义 = **长x宽**（用户 2026-11-14 定：
                                                 * 「长写在前面 X，宽在后面 Y」）。
                                                 *   长 → binLength（X，引擎 `-s` 第一格）
                                                 *   宽 → binWidth （Y，引擎 `-s` 第二格）
                                                 * 例："2440x1220" = 长2440、宽1220。
                                                 */
                                                const [len, wid] = key.split("x").map(Number);
                                                patch({ binLength: len, binWidth: wid });
                                            }}
                                            {...V}
                                        >
                                            {bucketContainers.length === 0 && BOARD_PRESETS.map(([key, label]) => (
                                                <option key={key} value={key}>
                                                    {label}
                                                </option>
                                            ))}
                                        </select>,
                                    )}
                                    {/* 长 = X（引擎 `-s` 第一格）—— 用户 2026-11-14 定：长在前、宽在后 */}
                                    {bucketContainers.length === 0 && cell(
                                        "长（mm）",
                                        <input
                                            type="number"
                                            min={1}
                                            value={params.binLength}
                                            disabled={!editable}
                                            onChange={(e) =>
                                                patch({ binLength: Math.max(1, Number(e.target.value) || 1) })
                                            }
                                            {...V}
                                        />,
                                        "binLength",
                                    )}
                                    {/* 宽 = Y（引擎 `-s` 第二格）*/}
                                    {bucketContainers.length === 0 && cell(
                                        params.containerKind === "strip" ? "门幅（mm）" : "宽（mm）",
                                        <input
                                            type="number"
                                            min={1}
                                            value={params.binWidth}
                                            disabled={!editable}
                                            onChange={(e) =>
                                                patch({ binWidth: Math.max(1, Number(e.target.value) || 1) })
                                            }
                                            {...V}
                                        />,
                                        "binWidth",
                                    )}
                                    {cell(
                                        "间隙（mm）",
                                        <input
                                            type="number"
                                            min={0}
                                            step={0.1}
                                            value={params.spacing}
                                            disabled={!editable}
                                            onChange={(e) =>
                                                patch({ spacing: Math.max(0, Number(e.target.value) || 0) })
                                            }
                                            {...V}
                                        />,
                                        "spacing",
                                    )}
                                    {/* 边缘留边（照源项目 App.tsx:1255-1261）
                                        · 沿容器边缘额外留白（夹具、边缘缺陷）
                                        · 它会**叠加**到「间隙」上：边缘总内缩 = 间隙 + 边距 */}
                                    {cell(
                                        "边距（mm）",
                                        <input
                                            type="number"
                                            min={0}
                                            step={0.1}
                                            value={params.margin}
                                            disabled={!editable}
                                            onChange={(e) =>
                                                patch({ margin: Math.max(0, Number(e.target.value) || 0) })
                                            }
                                            {...V}
                                        />,
                                        "margin",
                                    )}
                                </div>
                                {/* ★ GB-16 P3 当前桶的料种 / 规格（备注里没写 → 明说用了默认值，不静默）+ 手改与备注不一致的提示 */}
                                {group ? (
                                    <div className="layout-param-hint" {...V}>
                                        当前桶：{materialLabelOf(group.kind)}
                                        {group.assigned ? "（手动指定）" : ""}
                                        {bucketSpecText(group.spec) ? ` · ${bucketSpecText(group.spec)}` : ""}
                                        {Object.values(bucketParams.sources).includes("manual") ? (
                                            <button type="button" className="layout-param-reset" disabled={!editable} onClick={resetBucketParams} {...V}>
                                                恢复本桶默认
                                            </button>
                                        ) : null}
                                    </div>
                                ) : null}
                                {bucketParams.specMismatch ? (
                                    <div className="layout-param-warn" {...V}>
                                        与备注不一致：备注 {bucketParams.specMismatch.remark}，现在 {bucketParams.specMismatch.now} → 采用排版利用率后 BOM 会偏{" "}
                                        {Number((Math.abs(bucketParams.specMismatch.bomRatio - 1) * 100).toFixed(2))}%（
                                        {bucketParams.specMismatch.bomRatio > 1 ? "偏多" : "偏少"}）。要改规格请改核对表备注。
                                    </div>
                                ) : null}
                                <div className="layout-param-hint" {...V}>
                                    边距 = 沿容器边缘额外留白（夹具、边缘缺陷）。它**叠加**在间隙上：边缘总内缩 =
                                    间隙 + 边距。
                                </div>
                                {/* 不规则轮廓 + sparrow：后端不向内缩多边形，该值不生效
                                    （源项目 App.tsx:1263 原文警告，避免用户以为设了没反应）*/}
                                {params.containerKind === "outline" && params.engine !== "nestfab" ? (
                                    <div className="layout-param-warn" {...V}>
                                        sparrow 引擎不支持沿不规则轮廓向内缩边 → 边距值会被忽略。需要用边距请切 NestFab。
                                    </div>
                                ) : null}

                                {/* ── 容器轮廓（照源项目 App.tsx:1149-1160 的导入/清空/状态）──
                                    源项目是弹窗交给父页面选；我们直接把 DXF 读进来解析。
                                    ★ GB-16 P3：皮张只属于**皮料桶**，其余桶不显示、也不生效（params.bucketParamsOf）。 */}
                                {group?.method === "hide" ? (
                                <div className="layout-containers" {...V}>
                                    <div className="layout-containers-row" {...V}>
                                        <button
                                            type="button"
                                            className="layout-containers-pick"
                                            disabled={!editable || containerBusy}
                                            onClick={() => containerInput.current?.click()}
                                            title="选一个 DXF，取里面最大的那条闭合轮廓当容器（皮张/板）"
                                            {...V}
                                        >
                                            {containerBusy ? "解析中…" : "导入容器…"}
                                        </button>
                                        <button
                                            type="button"
                                            className="layout-containers-clear"
                                            disabled={!editable || !containers.length}
                                            onClick={() => {
                                                patchContainers([]);
                                                setContainerNotice("已清空容器轮廓");
                                            }}
                                            {...V}
                                        >
                                            清空
                                        </button>
                                        <span className="layout-containers-count" {...V}>
                                            {containers.length ? `${containers.length} 张` : "无（按矩形板材排）"}
                                        </span>
                                    </div>
                                    <input
                                        ref={containerInput}
                                        type="file"
                                        accept=".dxf"
                                        hidden
                                        onChange={(e) => {
                                            const f = e.target.files?.[0];
                                            e.target.value = ""; /* 清掉才能重复选同一个文件 */
                                            if (f) void importContainer(f);
                                        }}
                                        {...V}
                                    />
                                    {containers.length > 0 ? (
                                        <div className="layout-containers-list" {...V}>
                                            {containers.map((c, i) => (
                                                <span
                                                    key={`${c.label}-${i}`}
                                                    className="layout-containers-item"
                                                    title={`${c.points.length} 个点`}
                                                    {...V}
                                                >
                                                    {c.label}
                                                    <button
                                                        type="button"
                                                        disabled={!editable}
                                                        onClick={() =>
                                                            patchContainers(containers.filter((_, k) => k !== i))
                                                        }
                                                        title="移除这张容器轮廓"
                                                        {...V}
                                                    >
                                                        ×
                                                    </button>
                                                </span>
                                            ))}
                                        </div>
                                    ) : null}
                                    {containerNotice ? (
                                        <div className="layout-containers-notice" {...V}>
                                            {containerNotice}
                                        </div>
                                    ) : null}
                                </div>
                                ) : containers.length > 0 ? (
                                    <div className="layout-param-hint" {...V}>
                                        卡上导入的 {containers.length} 张皮只用于皮料桶，本桶按{params.containerKind === "strip" ? "卷材" : "板材"}排。
                                    </div>
                                ) : null}
                            </Block>

                            <Block
                                icon={GENERATOR_ICONS.RUN}
                                title="标准"
                                extra={`${timePresetsOf(params.engine).find(([k]) => k === timePresetForKey(params))?.[1] ?? "标准"} · ${fmtClock(layoutTimeLimitSec(params))} · ${params.sets} 次`}
                                open={openStandard}
                                onToggle={() => setOpenStandard((v) => !v)}
                            >
                                {/*
                                 * ★ 2026-11-15：时档**按引擎查表**（用户口径：不同引擎同一挡用时不同，
                                 *   CLI 的"标准"就是之前的 30 秒，sparrow 的"标准"是 300 秒）。
                                 *   存的是**挡位**（用户意图），timeLimitSec 只是查表得到的派生值 ——
                                 *   这样切引擎时挡位不变、秒数自动换对，不会把 300 秒带进 CLI。
                                 */}
                                <div className="mj-mode-tabs" {...V}>
                                    {timePresetsOf(params.engine).map(([key, label, sec]) => (
                                        <button
                                            key={key}
                                            type="button"
                                            className={timePresetForKey(params) === key ? "on" : ""}
                                            disabled={!editable}
                                            onClick={() =>
                                                /*
                                                 * 只写**当前引擎**那一份时档；另一引擎自己设过的那份
                                                 * 原样保留（用户口径："两种模式，两个时间标准，可以分别设置"）。
                                                 */
                                                patch({
                                                    timePresetByEngine: {
                                                        ...params.timePresetByEngine,
                                                        [params.engine]: key as "fast" | "standard" | "deep",
                                                    },
                                                })
                                            }
                                            title={`求解时间上限 ${sec} 秒（${params.engine === "nestfab" ? "CLI 一次性求解" : "sparrow 多轮探索"}）`}
                                            {...V}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                                <div className="contour-grid" {...V}>
                                    {cell(
                                        "数量",
                                        <input
                                            type="number"
                                            min={1}
                                            value={params.sets}
                                            disabled={!editable}
                                            onChange={(e) => patch({ sets: Math.max(1, Number(e.target.value) || 1) })}
                                            {...V}
                                        />,
                                    )}
                                </div>
                            </Block>

                            <Block
                                icon={CONTOUR_ICONS.PART}
                                title="零部件"
                                /*
                                 * ★ 2026-11-15：勾选直接做在零部件列表上（用户要求"与零部件做一起"）。
                                 *   计数走 pickedRowCount（与执行侧同一判据），
                                 *   不会出现"界面显示 18 种、实际只排 3 种"。
                                 */
                                extra={
                                    pickerGroup
                                        ? isBucketFiltered(businessOf(node)?.layout?.rowSelection, pickerGroup.key)
                                            ? `已选 ${pickedRowCount(businessOf(node)?.layout?.rowSelection, pickerGroup.key, pickerGroup.parts.length)} / ${pickerGroup.parts.length} 种 · 只排这些`
                                            : `${pickerGroup.parts.length} 种 · ${pickerGroup.totalQty} 件`
                                        : "未接料"
                                }
                                open={openParts}
                                onToggle={() => setOpenParts((v) => !v)}
                            >
                                {/*
                                 * 被跳过的行（2026-11-14）：**必须显示**，不能静默丢。
                                 *   木方  → 走一维（不是丢，是换条路；切到「一维」页可看）
                                 *   非排样料 → 五金/杂项（螺丝、打孔枪钉、拉手、脚…）压根不排
                                 * 判据在 materialRules.isNestable2D（白名单），这里只显示统计。
                                 */}
                                {/*
                                 * ★ 2026-11-16（用户选「严」）：未绑定核对表行的轮廓**不进排样**，
                                 *   而且必须把条数说出来 —— 静默少零件比直接报错难查得多
                                 *   （用户只会看到"排出来的件数不对"，却不知道原因）。
                                 *   以前它们会靠「物料文本」撞名称混进排样，造成
                                 *   "看起来排了、其实身份没绑"的假成功（现在已删那条回退）。
                                 */}
                                {model.unboundContours > 0 ? (
                                    <div
                                        className="layout-skip-hint"
                                        style={{ fontSize: 12, opacity: 0.8, padding: "2px 0 6px", color: "var(--warn)" }}
                                        title={
                                            `轮廓卡里有 ${model.unboundContours} 条没有绑定核对表/用料表的行（partRowId 为空）。\n` +
                                            "它们不知道自己是哪个零件，所以不参与排样。\n" +
                                            "修法：到轮廓卡选中那条 → 展开「部件」→「绑定行」选一行。"
                                        }
                                        {...V}
                                    >
                                        ⚠ {model.unboundContours} 条轮廓未绑定核对表行 → 不参与排样（去轮廓卡「部件 · 绑定行」指定）
                                    </div>
                                ) : null}
                                {model.foreignContours.length > 0 ? (
                                    <div
                                        className="layout-skip-hint"
                                        style={{ fontSize: 12, opacity: 0.8, padding: "2px 0 6px", color: "var(--warn)" }}
                                        title={
                                            "这些轮廓绑的行不在本卡收到的核对表/用料表里（换了表、删了行或连线断了）。\n" +
                                            model.foreignContours
                                                .map((f) => `· ${doc.allNodes().find((n) => n.id === f.nodeId)?.title || "轮廓卡"}：${f.count} 条`)
                                                .join("\n") +
                                            "\n绑定不会被自动清掉；到轮廓卡点「接回」或在「部件 · 绑定行」改绑。"
                                        }
                                        {...V}
                                    >
                                        ⚠ {model.foreignContours.reduce((a, f) => a + f.count, 0)} 条轮廓绑的行不在本表 → 不参与排样
                                    </div>
                                ) : null}
                                {model.skippedRows.wood + model.skippedRows.unnested > 0 ? (
                                    <div
                                        className="layout-skip-hint"
                                        style={{ fontSize: 12, opacity: 0.62, padding: "2px 0 6px" }}
                                        title={
                                            "二维排样只用能排在板上的料（板材/海绵/牛皮/革布）。\n" +
                                            "· 木方：条状料，走「一维」排版（切到一维页可见）\n" +
                                            "· 五金/杂项：没有「在一张板上排」的语义，不参与任何排样"
                                        }
                                        {...V}
                                    >
                                        已跳过{" "}
                                        {model.skippedRows.wood > 0 ? `${model.skippedRows.wood} 行一维料（木方，走一维）` : ""}
                                        {model.skippedRows.wood > 0 && model.skippedRows.unnested > 0 ? "、" : ""}
                                        {model.skippedRows.unnested > 0
                                            ? `${model.skippedRows.unnested} 行非排样料（五金/杂项）`
                                            : ""}
                                    </div>
                                ) : null}
                                {pickerGroup && pickerGroup.parts.length > 0 ? (
                                    <>
                                    {/*
                                     * ★ 2026-11-15：勾选工具行（用户要求"交互与零部件做一起"）。
                                     *   全选/清空/反选产出的都是**白名单** —— 数据层不存"模式"，
                                     *   所以不会出现"两处各按一种模式判"。
                                     *   改任何勾选都会作废该桶已排结果（范围变了旧结论不成立），
                                     *   这里用一句小字说明，不弹确认框打断。
                                     */}
                                    <div className="layout-parts-tools" {...V}>
                                        <button
                                            type="button"
                                            title="全部参与（等于不限制）"
                                            onClick={() => setRows(pickerGroup.key, allPickerRids)}
                                            {...V}
                                        >
                                            全选
                                        </button>
                                        <button
                                            type="button"
                                            title="一件都不排（该桶本次不参与）"
                                            onClick={() => setRows(pickerGroup.key, [])}
                                            {...V}
                                        >
                                            清空
                                        </button>
                                        <button
                                            type="button"
                                            title="已勾的取消、没勾的勾上"
                                            onClick={() => invertRows(pickerGroup.key, allPickerRids)}
                                            {...V}
                                        >
                                            反选
                                        </button>
                                        <span {...V}>
                                            {isBucketFiltered(rowSel, pickerGroup.key)
                                                ? "改勾选会作废该桶已排结果"
                                                : "未勾选 = 全部参与"}
                                        </span>
                                    </div>
                                    {/* 长列表（方案 B）：列表限高 + 内部滚动 */}
                                    <div className="contour-layers layout-parts-list" {...V}>
                                        {pickerGroup.parts.map((part) => {
                                            const picked = isRowPicked(rowSel, pickerGroup.key, part.rid);
                                            /* ★ GB-16 几何 vs 行尺寸超出容差：标黄 + 写明差多少（照常可排）*/
                                            const sizeWarn = part.sizeCheck && !part.sizeCheck.ok ? sizeCheckText(part.sizeCheck) : "";
                                            return (
                                            <div
                                                key={part.rid}
                                                data-part-rid={part.rid}
                                                className={`layout-part-row${part.points ? "" : " is-missing"}${part.conflict ? " is-conflict" : ""}${sizeWarn ? " is-size-warn" : ""}${picked ? "" : " is-off"}${linkedRids.has(part.rid) ? " is-linked" : ""}`}
                                                /* 点行（不是点勾选框 / 下拉）= 联动高亮这个零件 */
                                                onClick={(e) => {
                                                    if ((e.target as HTMLElement).closest("input,select,button,label")) return;
                                                    pickPart(part.rid);
                                                }}
                                                title={
                                                    picked
                                                        ? part.points
                                                            ? `${part.name || "(未命名)"} · ${part.size || "无尺寸"}${sizeWarn ? ` · ${sizeWarn}（按几何排；去轮廓卡修轮廓或改行）` : ""} · 勾上=参与本次排样与反写`
                                                            : `${part.name || "(未命名)"} · 缺几何（${
                                                                  part.missingReason === "conflict"
                                                                    ? `对上 ${part.conflict?.options.length ?? 0} 份几何，在右侧选用哪一份`
                                                                    : MISSING_TEXT[part.missingReason ?? "noMatch"]
                                                              }）`
                                                        : `${part.name || "(未命名)"} · 未勾选 → 本次不排、不反写`
                                                }
                                                {...V}
                                            >
                                                {/* ★ 2026-11-15 行级参与勾选（用户要求与零部件做一起）
                                                    checked 走 isRowPicked（与执行侧同一判据），
                                                    不在这里写 includes —— 判据只有一个 owner。 */}
                                                <input
                                                    type="checkbox"
                                                    className="layout-part-check"
                                                    checked={picked}
                                                    disabled={!editable}
                                                    title="勾上 = 这行参与本次排样，反写利用率也只算它"
                                                    onChange={() => toggleRow(pickerGroup.key, part.rid, allPickerRids)}
                                                    {...V}
                                                />
                                                <span className="layout-part-thumb" {...V}>
                                                    {part.points ? (
                                                        <svg
                                                            viewBox="0 0 40 40"
                                                            preserveAspectRatio="xMidYMid meet"
                                                            aria-hidden="true"
                                                            {...V}
                                                        >
                                                            <path
                                                                d={thumbPathOf(part.points)}
                                                                fill="none"
                                                                strokeWidth={1}
                                                                strokeLinejoin="round"
                                                                vectorEffect="non-scaling-stroke"
                                                                {...V}
                                                            />
                                                        </svg>
                                                    ) : (
                                                        <i {...V} />
                                                    )}
                                                </span>
                                                <b {...V}>{part.name || "(未命名)"}</b>
                                                <em {...V}>{`${part.size || "—"}${sizeWarn ? " ⚠" : ""}`}</em>
                                                <span {...V}>×{part.qty}</span>
                                                {part.conflict ? (
                                                    <select
                                                        className="layout-part-pick"
                                                        value={part.conflict.picked ?? ""}
                                                        disabled={!editable}
                                                        title="同一零件对上多份几何：选用哪一份（同零件的拆分行一起生效；改了会作废该桶已排结果）"
                                                        onChange={(e) => pickGeometry(pickerGroup.key, part.conflict!.key, e.target.value)}
                                                        {...V}
                                                    >
                                                        <option value="" disabled>
                                                            {`冲突 ${part.conflict.options.length} 份·选一份`}
                                                        </option>
                                                        {part.conflict.options.map((o) => (
                                                            <option key={o.id} value={o.id}>
                                                                {o.label}
                                                            </option>
                                                        ))}
                                                    </select>
                                                ) : null}
                                                {/* ★ GB-16 P6 D6 单件朝向：旋转档（空 = 跟卡片）+ 镜像开关；改了旧结果标已过期 */}
                                                {part.points ? (
                                                    <>
                                                        <select
                                                            className={`layout-part-orient${part.orientation.rotations ? " is-set" : ""}`}
                                                            value={part.orientation.rotations ?? ""}
                                                            disabled={!editable}
                                                            title="这件允许怎么转（空 = 跟卡片的旋转设置；同零件的拆分行一起生效）"
                                                            onChange={(e) =>
                                                                setPartOverride(part.orientation.key, {
                                                                    rotations: (e.target.value || undefined) as BusinessLayoutRotation | undefined,
                                                                })
                                                            }
                                                            {...V}
                                                        >
                                                            <option value="">转·跟卡片</option>
                                                            <option value="free">自由</option>
                                                            <option value="quarter">90°</option>
                                                            <option value="half">180°</option>
                                                            <option value="none">不转</option>
                                                        </select>
                                                        <button
                                                            type="button"
                                                            className={`layout-part-mirror${part.orientation.mirror ? " on" : ""}`}
                                                            aria-pressed={!!part.orientation.mirror}
                                                            disabled={!editable}
                                                            title={part.orientation.mirror ? "已镜像排（再点取消）" : "镜像后再排（左右翻）"}
                                                            onClick={() => setPartOverride(part.orientation.key, { mirror: !part.orientation.mirror })}
                                                            {...V}
                                                        >
                                                            ⇋
                                                        </button>
                                                    </>
                                                ) : null}
                                            </div>
                                            );
                                        })}
                                    </div>
                                    </>
                                ) : (
                                    <div className="contour-block-empty" {...V}>
                                        还没有零件 · 连核对表（数据）与 DXF/轮廓（几何）
                                    </div>
                                )}
                            </Block>


                            </>
                            )}
                        </div>
                    </>
                }
                /* 报错 / 跳过的零件 / 过期原因 / 缺几何清单要读全：底栏折行，不截断（BizPanelShell noteWrap）*/
                noteWrap={dim === "2d" && !isRunningNow && (runState?.status === "error" || runState?.status === "notice" || !!staleNow || missing > 0)}
                note={
                    dim === "2d" ? (
                    isRunningNow
                        ? /*
                           * 实时用时（2026-11-15 用户要求）：`已用 1:23 / 时限 5:00`。
                           * 为什么带时限：sparrow 是"越算越好"，不给参照用户不知道还要等多久，
                           *   只能盲点「停止」—— 而盲点正是后面那串"结果消失"事故的起点。
                           */
                          `${running?.recovered ? "刷新前的排样仍在后台跑，已接上" : "正在排样"}：${runState?.phase || "探索中"}… ${fmtClock(elapsedSec)} / ${fmtClock(
                              layoutTimeLimitSec(params),
                          )}${running?.engine === "nestfab" ? "（NestFab 一次性求解：只能放弃，放弃后本次结果作废）" : "（可随时停止，停止时保存当前最优解）"}`
                        : isQueuedNow
                          ? "排队中：前面的桶排完就轮到这个（同一时间只排一个桶）"
                        : runState?.status === "error"
                          ? `排样失败：${runState.message}`
                        : runState?.status === "notice"
                          ? runState.message
                          : !model.hasRows
                            ? "连核对表与 DXF/轮廓后开始排版"
                            : missing > 0
                              ? missingConflict.length
                                  ? `${missingConflict.length} 种几何冲突：同一零件对上多份几何，去零件列表里选用哪一份`
                                  : `${missing} 种缺几何 · ${missingLines.join("；")}`
                              : savedResult && staleNow
                                ? `${staleText(staleNow)} · 下方仍是旧排版图，点「重排」更新（过期期间不反写利用率）`
                              : savedResult && checkingNow
                                ? `${staleText(checkingNow)} · 下方是上次的排版图`
                              : loadingCount > 0
                                ? `${loadingCount} 个零件的几何在加载（DXF 解析中），加载完就能排`
                              : savedResult
                                ? `已排：${savedResult.sheets} 张` +
                                  ((savedResult.unplaced ?? 0) > 0 ? ` · 未排 ${savedResult.unplaced ?? 0} 件` : "") +
                                  /* 容器越界（后端 sparrowNativeService.js:925-938 自检）：
                                     引擎"改善阶段"可能把零件摆到轮廓外 —— 账上算进去了、实际裁不出来，
                                     必须显式告警，不能当成功。 */
                                  ((savedResult.containerOverflow ?? 0) > 0
                                      ? ` · ⚠ ${savedResult.containerOverflow} 件落在轮廓外`
                                      : "") +
                                  "（利用率见画布逐张标注）"
                                : "准备就绪 · 下方是排版预览"
                    ) : (
                        /* 一维排版：不跑后端、没有排样图，note 只说数据状态 */
                        !model.hasRows
                            ? "连用料表 / 核对表后自动算切割方案（只处理「木方」行）"
                            : "一维切割方案实时计算 · 利用率需手动点「写回」才生效"
                    )
                }
                footerActions={
                    /*
                     * 「开始排版 / 停止 / 最佳效果」全是**二维排样**的键（跑后端引擎）。
                     * 一维排版是前端纯函数实时算的（prepareWoodLayout/layoutWood），
                     * 没有"跑一次"这个动作 → 这些键一维下不出现（出现了点了也没意义）。
                     */
                    dim === "2d" ? (
                    /* 照轮廓卡：图标 + 文字，主键用 .generation-card-graph-run（蓝底）*/
                    <span className="contour-footer-actions" {...V}>
                        {isRunningNow ? (
                            /* 排样中给两个键（照源项目 App.tsx:1287 Live search / 当前最优解）：
                               · 「当前最优解」= 把**已经搜到的最好可行解**存进节点，**不停求解**
                                 （源项目 setSolverLive(false) 只是冻结显示；这里同时落库，否则刷新就丢）
                               · 「停止」= 让前端流 + 后端求解一起停（停之前也会自动存一次最优解）*/
                            <>
                                {/* 「最佳效果」⇄「实时重排」切换（照标的 result-mode 两态 + 轮廓卡图标+文字风格）*/}
                                <button
                                    type="button"
                                    className="generation-card-run"
                                    aria-pressed={bestViewOn}
                                    disabled={!bestViewEnabled}
                                    title={
                                        bestViewOn
                                            ? "当前显示的是本次排样目前最优的可行解 · 点一下切回实时重排版画面"
                                            : "冻结并显示当前搜到的最优解（求解继续跑，不停）· 再点一下切回实时"
                                    }
                                    onClick={() => group && doc.onToggleBestView?.(node.id, group.key)}
                                    {...V}
                                >
                                    <span
                                        dangerouslySetInnerHTML={{
                                            __html: bestViewOn ? GENERATOR_ICONS.RUN : GENERATOR_ICONS.GRAPH_RUN,
                                        }}
                                        {...V}
                                    />
                                    <b {...V}>{bestViewOn ? "实时重排" : "最佳效果"}</b>
                                </button>
                                {running?.engine === "nestfab" ? (
                                    /*
                                     * NestFab（调 CLI）一次性求解：`result.csv` 只在正常退出时写
                                     *   （nestfabStreamService.js 里 kill 后 reject('已停止')），中途停 = 丢本次结果。
                                     * ★ GB-16 P5：不再灰掉 —— 给「放弃本次」，确认后作废本次、保留上一次的结果。
                                     */
                                    <button
                                        type="button"
                                        className="generation-card-run"
                                        title={`放弃本次排样：NestFab 中途停下拿不回结果，本次作废，卡片保留上一次的结果（不放弃则时限 ${fmtClock(layoutTimeLimitSec(params))} 内自动返回）`}
                                        onClick={() => {
                                            if (!group) return;
                                            if (!window.confirm("放弃本次 NestFab 排样？\n\n本次结果作废，卡片保留上一次的结果。")) return;
                                            doc.onStopNesting?.(node.id, group.key, "discard");
                                        }}
                                        {...V}
                                    >
                                        <span dangerouslySetInnerHTML={{ __html: STOP_ICON }} {...V} />
                                        <b {...V}>放弃本次</b>
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        className="generation-card-run"
                                        title="停止当前排样（停止时保存当前最优解）"
                                        onClick={() => group && doc.onStopNesting?.(node.id, group.key, "keepBest")}
                                        {...V}
                                    >
                                        <span dangerouslySetInnerHTML={{ __html: STOP_ICON }} {...V} />
                                        <b {...V}>停止</b>
                                    </button>
                                )}
                            </>
                        ) : isQueuedNow ? (
                            <button
                                type="button"
                                className="generation-card-run"
                                title="从排队里拿掉这个桶（没开始跑，不影响上一次的结果）"
                                onClick={() => group && doc.onStopNesting?.(node.id, group.key, "discard")}
                                {...V}
                            >
                                <span dangerouslySetInnerHTML={{ __html: STOP_ICON }} {...V} />
                                <b {...V}>取消排队</b>
                            </button>
                        ) : (
                        <>
                        {runState?.status === "error" || runState?.status === "notice" ? (
                            <button
                                type="button"
                                className="generation-card-run"
                                title="关掉这条提示"
                                onClick={() => group && doc.onClearNestingNotice?.(node.id, group.key)}
                                {...V}
                            >
                                <b {...V}>知道了</b>
                            </button>
                        ) : null}
                        {savedResult && group ? (
                            /* ★ GB-16 P6 D7 导出：每张板一份切割 DXF + 排版报告（ZIP）；过期结果也能导，报告里写明 */
                            <button
                                type="button"
                                className="generation-card-run"
                                title={`导出这个分类的排版：每张板一份切割 DXF（板内坐标，图层 = 零件名）+ 排版报告 CSV${staleNow ? `\n⚠ ${staleText(staleNow)}` : ""}`}
                                onClick={() => {
                                    if (staleNow && !window.confirm(`${staleText(staleNow)}\n\n仍按这份旧结果导出？（报告第一行会写明已过期）`)) return;
                                    void exportNesting({
                                        result: savedResult,
                                        params,
                                        group,
                                        containers: bucketContainers,
                                        staleText: staleNow ? staleText(staleNow) : "",
                                    }).then((r) => {
                                        if (!r.ok && !("canceled" in r && r.canceled)) window.alert(`导出失败：${"error" in r ? r.error : ""}`);
                                        else if (r.ok && r.missing > 0) window.alert(`已导出 ${r.sheets} 张板；有 ${r.missing} 件现在缺几何，没导出（见报告）`);
                                    });
                                }}
                                {...V}
                            >
                                <b {...V}>导出</b>
                            </button>
                        ) : null}
                        {model.groups.length > 1 ? (
                            <button
                                type="button"
                                className="generation-card-run"
                                disabled={!editable || anyBucketBusy}
                                title={
                                    anyBucketBusy
                                        ? "本卡还有桶在排队或在跑"
                                        : `把本卡 ${model.groups.length} 个桶排进队列，一个接一个跑（已排除的桶不排）`
                                }
                                onClick={() => {
                                    const keys = model.groups.map((g) => g.key);
                                    if (!window.confirm(`全部排：${keys.length} 个桶一个接一个跑，每个桶都按自己的参数和时限。\n\n缺几何的零件会跳过；某个桶失败不影响后面的桶。`)) return;
                                    doc.onStartNesting?.(node.id, keys);
                                }}
                                {...V}
                            >
                                <span dangerouslySetInnerHTML={{ __html: GENERATOR_ICONS.GRAPH_RUN }} {...V} />
                                <b {...V}>全部排</b>
                            </button>
                        ) : null}
                        <button
                            type="button"
                            className="generation-card-run generation-card-graph-run"
                            disabled={!canRun}
                            title={
                                !editable
                                    ? "只读画布不能排版"
                                    : !group
                                      ? "还没有可排的零件"
                                      : loadingCount > 0
                                        ? "零件几何还在加载（DXF 解析中），稍等几秒"
                                        : missing > 0
                                        ? "这组有零件缺几何（上游 DXF/轮廓没连或还没解析）"
                                        : staleNow
                                          ? `${staleText(staleNow)} · 点击按现在的输入重排这个分类`
                                          : "开始排版当前分类"
                            }
                            onClick={() => {
                                /* 方案 C：缺几何时先确认（照项目惯例用 window.confirm，无 Modal 组件）*/
                                if (missingParts.length > 0) {
                                    const ok = window.confirm(
                                        `有 ${missingParts.length} 种零件缺几何，只排其余 ${usableCount} 种？\n\n` +
                                            missingLines.map((l) => `· ${l}`).join("\n") +
                                            "\n\n（几何按行身份配对：DXF 裁片跟着它解析出的那一行，轮廓跟着「绑定行」）",
                                    );
                                    if (!ok) return;
                                }
                                /* 起排样：进服务的队列（空闲则立刻跑）；取数 → 起流 → 落库都在 layout/service */
                                if (group) doc.onStartNesting?.(node.id, [group.key]);
                            }}
                            {...V}
                        >
                            <span dangerouslySetInnerHTML={{ __html: GENERATOR_ICONS.GRAPH_RUN }} {...V} />
                            <b {...V}>{savedResult && staleNow ? "重排" : "开始排版"}</b>
                        </button>
                        </>
                        )}
                    </span>
                    ) : null
                }
            />

            {/*
              ══════ 卡片下方面板（外壳统一走 panel/DropPanel）══════
              排版卡与 BOM 卡共用同一个外壳：锚点定位、放大键、展开态遮罩都在那一个文件里，
              这里只负责"放什么内容"（排版卡放画布）。

              标的逻辑（entry.js char 2226660）：Teleport({ to: Lo || "body",
              disabled: Yo.value !== a.id }) → 默认态就地渲染在卡片 DOM 内（贴卡片下方），
              展开态才 portal 到 .stage。本项目等价实现见 DropPanel.tsx 顶部注释。

              ⚠ 显隐用"选中态"（active），不要用 editable：
                editable 含缩放门（EDITABLE_SCALE_THRESHOLD，现值 0.52），缩小时面板会整块消失。
                ★ 2026-11-20 本卡的 editable 已改绑 doc.canEdit（操作类不看缩放），
                  但这条纪律仍然成立：面板显隐看"选中态"，不看任何可写判据。
            */}
            {/* 画布面板：**二维和一维都有**（用户 2026-11-11：上设置区、下排版图）。
                二维放 LayoutStage（排样图），一维放 Wood1DStage（切割图）—— 见 stageSlot */}
            <DropPanel
                active={isActive}
                expanded={expanded}
                onExpandedChange={(next) => (next ? doc.openExpanded?.(node.id) : doc.closeExpanded?.())}
                stageEl={stageEl}
                stageW={stageW}
                stageH={stageH}
                zoom={viewScale || 1}
                panelClassName="params-nesting"
            >
                {stageSlot}
            </DropPanel>
        </>
    );
}

/**
 * 零件轮廓 → 缩略图 SVG 路径（40×40 视图，自动缩放居中）。
 * 纯显示：只做包围盒归零 + 等比缩放，不改任何业务数据。
 */
function thumbPathOf(points: ReadonlyArray<readonly [number, number]>): string {
    /* pad=5（视图 40 的 12.5%）：原来 3 时形状最低点离格子底边只有 1.35px，
       再叠 1px 描边后只剩 0.85px，视觉上就是「贴着底被切」。*/
    const pad = 5;
    const box = 40 - pad * 2;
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
    if (!Number.isFinite(minX)) return "";
    const spanX = Math.max(1e-6, maxX - minX);
    const spanY = Math.max(1e-6, maxY - minY);
    const scale = Math.min(box / spanX, box / spanY);
    /* 用户口径 2026-11-09：缩略图**左对齐**（原来 X 方向居中 → 不同宽高比的件
       左边缘参差不齐，看起来「飘在中间」）。垂直方向仍居中。*/
    const offX = pad;
    const offY = pad + (box - spanY * scale) / 2;
    let d = "";
    points.forEach(([x, y], i) => {
        const px = offX + (x - minX) * scale;
        const py = offY + (box - (y - minY) * scale);
        d += `${i === 0 ? "M" : "L"}${px.toFixed(2)} ${py.toFixed(2)} `;
    });
    return d ? `${d}Z` : "";
}

/** 停止图标（排样中按钮用；项目图标库没有 stop 键）*/
const STOP_ICON = `<svg viewBox="0 0 256 256" fill="currentColor"><path d="M200,40H56A16,16,0,0,0,40,56V200a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V56A16,16,0,0,0,200,40Zm0,160H56V56H200Z"/></svg>`;
