/**
 * layout/model.ts —— 排版派生模型（行 + 几何 → 桶 → 零件）的**唯一实现**（纯函数，不读连线）。
 *
 * ★ GB-16 P4 从 flow/queries.ts 移出来：排版卡（经 queries.layoutModelOf 取上游）和
 *   反写利用率的 producer（判结果是否过期要拿「现在的零件几何」）都要它。
 *   queries 依赖 producers（SOURCE_PRODUCERS），producer 不能反过来依赖 queries，
 *   所以模型本体放这里，两边各自按口取好来源再调用 —— 同一份上游、同一个算法。
 */
import { COL } from "../reviewRows";
import type { BusinessLayout, BusinessLayoutPartOverride } from "../types";
import { participatingOf } from "./buckets";
import { bucketRowsOf, rowEntriesOf, woodBucketsOf, type Bucket, type WoodBucket } from "./bucketing";
import type { BucketSpec, MaterialKind, NestMethod } from "./materialRules";
import type { FlowSource } from "../flow/source";
import { partShapeOf, type SizeCheck } from "../contour/export/geometry";
import { rowSizeRefOf } from "../contour/row-binding";
import type { ContourData } from "../contour/algo/contourPipeline";

/** 排版里的一个零件（= 核对表一行 + 匹配到的几何）*/
export type LayoutPart = {
    /** 行身份（核对表行 rid；反写利用率、画布还原都靠它）*/
    rid: string;
    /**
     * 显示名：子部件名称；没填时退回匹配到的几何名（DXF 无片名 = 「DXF 卡名 #行号」）。
     * ★ 2026-11-26 只给显示，**不参与配对**（配对按行身份）。
     */
    name: string;
    /** 尺寸（显示用，原样字串）*/
    size: string;
    /** 数量（生产套数会再乘）*/
    qty: number;
    /** 几何（mm 点集）；null = 这行没匹配到几何（不能排）*/
    points: Array<[number, number]> | null;
    /**
     * ★ 2026-12-19 挖孔的孔（mm 点集，与 points 同一个坐标系—— partShapeOf 算出来的 shape.outer/shape.holes 本来就是同一个）。
     *   只给画布显示和发给 NestFab 用，sparrow 协议没有孔的位置，发请求时不带。
     *   points 为 null 或没有孔时 undefined，不写空数组（老存档没这个字段，行为一致）。
     */
    holes?: Array<Array<[number, number]>>;
    /**
     * ★ 2026-11-24 缺几何的原因（points 为 null 时才有）—— 给红点提示用，不参与任何计算。
     *   hidden  = 有轮廓绑着这一行，但轮廓被隐藏（隐藏的轮廓不进排样）
     *   unbound = 几何来自轮廓，但没有轮廓绑定这一行
     *   noMatch = 只有 DXF，但所连 DXF 里没有这一行的裁片（行不是这份 DXF 解析出来的 / DXF 还没解析）
     *   uncalibrated = ★ GB-16 绑着轮廓，但本图没校准、行里也读不出尺寸 → 不知道多大，不能排（绝不把像素当 mm）
     *   conflict = ★ GB-16 P2 匹配到多份几何、还没选用哪一份（见 conflict）
     */
    missingReason?: "hidden" | "unbound" | "noMatch" | "uncalibrated" | "conflict";
    /**
     * ★ GB-16 几何尺寸与行尺寸的核对（只有轮廓几何才有；DXF 本身就是 mm，不核对）。
     *   超出容差只**标出来**，照常按几何排（几何是尺寸唯一来源）。
     */
    sizeCheck?: SizeCheck | null;
    /**
     * ★ GB-16 P2 几何冲突（用户 D3：标冲突，我选一条）：同一个零件匹配到多份几何
     *   （几条轮廓绑同一行 / 同零件，或两张 DXF 卡给同一行各出一片）。
     *   picked 为空 = 还没选 → 这件**不排**（missingReason = conflict，不按数组顺序偷偷挑一条）；
     *   选择存在排版卡自己的 business.layout.geometryPick[key]。
     */
    conflict?: { key: string; options: Array<{ id: string; label: string }>; picked?: string };
    /**
     * ★ GB-16 P6 D6 这件的朝向（键 = 零件身份，写回 business.layout.partOverrides[key]）。
     *   rotations 缺省 = 跟卡片旋转档；mirror = points **已经**是镜像后的（下游不再处理镜像）。
     */
    orientation: { key: string } & BusinessLayoutPartOverride;
    /**
     * ★ 2026-11-27 几何**还在加载**（刷新后 DXF 正在重新解析；points 为 null，但**不算缺几何**、不进 missingGeo）。
     *   geoDigest = 存档里这片的几何指纹（DXF 解析时存，engineGeometry.shapeDigestOf）：结果新不新鲜先按它判，
     *   几何到了再按真几何核对一次。老存档没有指纹 → 判「核对中」，不判过期。
     */
    geoLoading?: true;
    geoDigest?: string;
};

/**
 * ★ 2026-11-26 DXF 几何源（sourceKind "dxf"）payload.parts 的一项。生产方：flow/producers.ts dxfPartsByRowOf。
 *   rid = 这片解析出的那一行的行身份（**配对键**）；label 只给显示；pieceName 原样保留（可能为空）。
 *   ★ 2026-11-27 points = null：几何还在加载（解析缓存还没有这份图纸）；digest = 存档里的几何指纹（可能缺）。
 */
export type DxfLayoutPart = { rid: string; pieceName?: string; label: string; points: Array<[number, number]> | null; digest?: string };

/**
 * 一个**桶**（= 一组待排；一组一料，不同材料不混排）。
 *
 * ★ 2026-11-11 分桶键改成 **类别 + 名称 + 物料描述**（用户定稿）。
 *   只用「类别」会把不同名称/不同板规格的行混进一个桶 —— 那不是同一种料，
 *   排出来的张数和利用率都不对。物料描述由 layout/materialRules.ts 的 materialDescOf 产出
 *   （板材 = 板规格*厚度、海绵 = 2000*v1*厚、其余 = 备注解析出的描述）。
 */
export type LayoutGroup = {
    /** 桶身份（类别|名称|描述；用作 results 的键）*/
    key: string;
    /** 分类名（核对表「类别」列；空则「未分类」）*/
    category: string;
    /** 物料名称（核对表「名称」列，如 9MM / 25D）*/
    name: string;
    /** 物料描述（备注解析出的规格，见 materialDescOf）*/
    desc: string;
    /** ★ GB-16 P3 实际排法用的料种（未识别料种 = 用户指定的，见 assigned）*/
    kind: MaterialKind;
    /** ★ GB-16 P3 料种是用户给「未识别料种」指定的（D10）*/
    assigned: boolean;
    /** ★ GB-16 P3 排法（定尺板 / 卷材 / 皮张）—— 按桶参数的料种默认值、容器是否生效都看它 */
    method: NestMethod;
    /** ★ GB-16 P3 规格（备注解析，同桶唯一；默认值时 fromDefault=true，界面标注）*/
    spec: BucketSpec;
    parts: LayoutPart[];
    /**
     * ★ 2026-11-24：这个桶的**原始 12 列行，带行身份**（按 rid 去重；一行拆成多个 part 也只收一次）。
     *
     * 为什么要它：`parts` 只留了 rid/name/size/qty，而算用量账本要全部 12 列。
     * 为什么带 rid：账本按 rid 对应（usageLedger.ts 不变量①），也用于按本次送排的行过滤（不变量②）。
     * ⚠ 这里是**整桶**的行，不随行勾选裁剪 —— 裁剪发生在 EditorStage.startNesting 里
     *   （ledgerRequestOf(group.rows, 本次送排的 rid)），保证只有"真正送排"的行进账本。
     */
    rows: { rid: string; c: string[] }[];
    /** 总件数（含数量）*/
    totalQty: number;
    /** 缺几何的件数（>0 时这组不能直接排）*/
    missingGeo: number;
};

export type LayoutModel = {
    groups: LayoutGroup[];
    /**
     * 被用户排除的桶（2026-11-14）。
     * 只给卡片渲染成"灰态可恢复"；**不参与排样、不参与反推** ——
     * 那些消费方只吃 groups。"是否参与"的判定只此一处（layoutModelOf）。
     */
    excludedGroups: LayoutGroup[];
    /**
     * ★ 2026-11-15：行勾选器专用 —— 已按桶排除过滤，但**零件未裁剪**。
     *   只有勾选 UI 能读它；任何计算（排样、反推、画布）都必须吃 `groups`。
     */
    pickerGroups: LayoutGroup[];
    /**
     * 没进二维排样的行统计（2026-11-14）。
     *   wood     —— 木方走一维，二维不排（不是丢失，是换条路）
     *   unnested —— 非排样料种（五金/杂项：螺丝、枪钉、拉手、脚…），压根不排
     * 卡片必须显示它：静默丢数据比跳过滤更糟（用户只会看到"数据变少了"）。
     */
    skippedRows: { wood: number; unnested: number };
    /**
     * ★ GB-16 P3 一维（木方）桶 —— 与二维同一次分桶、同一个参与判据（participatingOf）。
     *   woodGroups = 已排除 + 已按行勾选裁过（一维计算 / 反写只吃这份）
     *   woodPickerGroups = 只排除、行未裁（勾选器用）
     */
    woodGroups: WoodBucket[];
    woodPickerGroups: WoodBucket[];
    woodExcludedGroups: WoodBucket[];
    /**
     * ★ GB-16 P3 未识别料种的桶（D10）：不排、标红，等用户在卡上指定料种（存 business.layout.materialKinds）。
     *   以前它们被当成五金计入 skippedRows.unnested，悄悄跳过。
     */
    unknownGroups: Array<Pick<Bucket, "key" | "category" | "name" | "desc"> & { rowCount: number }>;
    /**
     * ★ 2026-11-16：上游轮廓里**未绑定核对表行**的条数。
     *   口径（用户选「严」）：没有 partRowId 的轮廓不进排样 —— 它不知道自己是哪个零件，
     *   拿名称去猜会造成"看起来排了、其实身份没绑"的假成功。
     *   卡片必须显示它：静默少零件比报错难查。
     */
    unboundContours: number;
    /**
     * ★ GB-16 P2 绑的是**别的表的行**的轮廓（partRowId 非空，但不在本卡收到的行里），按轮廓卡分组。
     *   它们不参与排版；以前不计数，用户以为都进了排版。只用本卡口上收到的数据算，不穿透。
     */
    foreignContours: Array<{ nodeId: string; count: number }>;
    /** 有没有收到行数据（核对表）*/
    hasRows: boolean;
    /** 有没有收到几何（DXF 裁片 / 轮廓）*/
    hasGeometry: boolean;
    /** 几何来源类型，供卡片提示 */
    geometryFrom: "none" | "dxf" | "contour" | "mixed";
    /** ★ 2026-11-27 还在等解析的 DXF（useLayoutModel 据此触发加载，不依赖 DXF 卡是否挂载）*/
    pendingDxf: Array<{ path: string; fileName: string }>;
};

/**
 * ★ GB-16 P2 绑的是别的表的行的轮廓（按轮廓卡计数）。
 *   本卡没收到任何行时不算（那是「没接表」，卡上另有提示），避免把全部轮廓都报成外表。
 */
function foreignContoursOf(
    bound: ReadonlyArray<{ nodeId: string; rid: string }>,
    rowKeys: ReadonlySet<string>,
    hasRows: boolean,
): Array<{ nodeId: string; count: number }> {
    if (!hasRows) return [];
    const byNode = new Map<string, number>();
    for (const b of bound) if (!rowKeys.has(b.rid)) byNode.set(b.nodeId, (byNode.get(b.nodeId) ?? 0) + 1);
    return [...byNode].map(([nodeId, count]) => ({ nodeId, count }));
}

/**
 * 一行的候选几何：按行身份 rid 与零件身份 partKey 收齐（拆分行共用原行那份几何），同一份只算一次。
 * 轮廓与 DXF 走同一个（★ 2026-11-26）。
 */
function candidatesOf<T>(index: ReadonlyMap<string, T[]>, rid: string, partKey: string, idOf: (g: T) => string): T[] {
    const all = [...(index.get(rid) ?? []), ...(partKey && partKey !== rid ? index.get(partKey) ?? [] : [])];
    return all.filter((g, i) => all.findIndex((x) => idOf(x) === idOf(g)) === i);
}

/**
 * 排版派生模型：**分类 → 零件列表**。
 *
 * 口径（用户 2026-11-09）：
 *   · 数据（分类/名称/尺寸/数量/行身份）来自**核对表**的行 —— 线只传数据
 *   · 几何（点集 mm）来自 **DXF 节点**（parts）或**轮廓节点**（parts）
 *   · 匹配键 = **行身份**（rid / 零件身份 partKey）：DXF 裁片跟着它解析出的那一行，轮廓跟着它绑定的行（partRowId）。
 *     ★ 2026-11-26 不再按「子部件名称 = DXF 片名」配对 —— DXF 不一定有片名，名字也会被改。
 *
 * ★ 全部是派生数据，**不写节点**：断线后自然消失，不需要任何清理代码。
 */
export function layoutModelFromSources(
    rowSources: readonly FlowSource[],
    geoSources: readonly FlowSource[],
    selfBiz: BusinessLayout | undefined,
): LayoutModel {
    /* ① 几何索引：**行身份** → 几何（DXF 与轮廓同一个键；轮廓的像素坐标暂不换算，见下）*/
    /** ★ GB-16 P2：同一行身份多份都收（不再第一条胜出），多于一份 = 冲突，由用户选 */
    /** points = null：还在加载（★ 2026-11-27），digest = 存档几何指纹 */
    type DxfGeo = { id: string; label: string; points: Array<[number, number]> | null; digest?: string };
    /**
     * ★ 2026-11-26 DXF 也按行身份（不再按片名 pieceName）：
     *   无片名的片以前在这里被直接丢掉、同名片互相冲突、核对表改个名就断 → 排版「缺几何」。
     *   生产方给每片带上它那一行的 rid（flow/producers.ts dxfPartsByRowOf）。
     */
    const dxfByRid = new Map<string, DxfGeo[]>();
    /**
     * ★ 行身份 → 几何（轮廓专用，2026-11-11）。
     *
     * 为什么需要第二张索引：轮廓的 label 默认是"轮廓 1/2/…"、partName 常为空，
     *   按名称匹配 100% 对不上核对表 → 全部 missingGeo。
     *   而每条轮廓都记着它绑定的**核对表行身份**（partRowId，见 contour/row-binding.ts），
     *   用它匹配才是可靠的。★ GB-16 P2：断线不再清 partRowId —— 指向本卡没有的行的轮廓记进 foreignContours。
     *   同一行身份的轮廓**全收**（不再第一条胜出），多于一条 = 冲突，由用户选。
     */
    type ContourGeo = { contour: ContourData; mmPerPx: number };
    const geoByRid = new Map<string, ContourGeo[]>();
    /** 绑了行身份的轮廓（按轮廓卡），行收齐后用来数「绑的是别的表的行」*/
    const boundContours: Array<{ nodeId: string; rid: string }> = [];
    let sawDxf = false;
    let sawContour = false;
    /** ★ 2026-11-16：未绑定行身份的轮廓条数（它们不参与排样，必须报给界面）*/
    let unboundContours = 0;
    /** ★ 2026-11-24：被**隐藏**但绑着行的轮廓的行身份（只用于说明缺几何的原因）*/
    const hiddenRids = new Set<string>();
    /** ★ 2026-11-27 还在等解析的 DXF */
    const pendingDxf: LayoutModel["pendingDxf"] = [];
    for (const s of geoSources) {
        if (s.sourceKind === "dxf") {
            const payload = s.payload as { parts?: Array<Partial<DxfLayoutPart> | null>; path?: string; fileName?: string };
            let waiting = false;
            for (const part of payload.parts ?? []) {
                const rid = String(part?.rid ?? "").trim();
                const points = part?.points;
                const loading = points === null;
                if (!rid || (!loading && (!Array.isArray(points) || points.length < 3))) continue;
                if (loading) waiting = true;
                const list = dxfByRid.get(rid) ?? [];
                list.push({
                    id: `dxf:${s.fromNodeId}:${s.identity}:${rid}`,
                    label: String(part?.label ?? "").trim() || rid,
                    points: loading ? null : (points as Array<[number, number]>),
                    ...(part?.digest ? { digest: String(part.digest) } : {}),
                });
                dxfByRid.set(rid, list);
            }
            if (waiting && payload.path) pendingDxf.push({ path: String(payload.path), fileName: String(payload.fileName ?? "") });
            if ((payload.parts ?? []).length) sawDxf = true;
        } else if (s.sourceKind === "parts") {
            /*
             * ★ GB-16 轮廓 → 零件：这里**只建索引**（行身份 → 轮廓 + 本图校准），
             *   真实 mm 形状在下面按行算 —— 不校准时比例要用**这一行的尺寸**定（contour/export/geometry.partShapeOf，
             *   与导出 DXF、轮廓卡核对同一个函数；旧的 layout/contourParts 按宽缩放那套已删）。
             */
            const payload = s.payload as { mmPerPx?: number; contours?: ContourData[] };
            const mmPerPx = Number(payload.mmPerPx) || 0;
            let unboundHere = 0;
            let seen = 0;
            for (const c of payload.contours ?? []) {
                if (!c) continue;
                const rid = String(c.partRowId ?? "").trim();
                if (c.visible === false) {
                    if (rid) hiddenRids.add(rid);
                    continue; // 页面上隐藏的不参与排样
                }
                if (!Array.isArray(c.points) || c.points.length < 3) continue;
                seen += 1;
                /* 行身份索引：核对表行的 rid → 这条轮廓（唯一可靠匹配）*/
                if (rid) {
                    const list = geoByRid.get(rid) ?? [];
                    list.push({ contour: c, mmPerPx });
                    geoByRid.set(rid, list);
                    boundContours.push({ nodeId: s.fromNodeId, rid });
                }
                /*
                 * ★ 2026-11-16 口径定稿（用户选「严」）：**轮廓不按名称回退进排样。**
                 *   按名称撞上会"看起来绑好了，实际没绑"（aiRead.ts:513：改名后反查就断）。
                 *   只认行身份：没绑定 = 不参与排样，并且把条数报给界面（不静默少东西）。
                 *   ★ 2026-11-26 DXF 也一样只认行身份（见上 dxfByRid）。
                 */
                if (!rid) unboundHere += 1;
            }
            unboundContours += unboundHere;
            if (seen) sawContour = true;
        }
    }

    /*
     * ② 行来源 → 按 **类别 + 名称 + 物料描述** 分桶（用户 2026-11-11 定稿）。
     *
     * 为什么不是只按类别：同一类别下不同名称（9MM / 12MM）或不同板规格
     *   是**不同种料**，混在一个桶里排出来的张数与利用率都会失真。
     * 物料描述由 materialDescOf 产出（它按类别走不同规则：板材看板规格+厚度、
     *   海绵看 2000*v1*厚、其余取备注解析结果）—— 那是引擎的口径，搬自后端。
     */
    /* 本卡自己的用户设定（排除桶 / 行勾选 / ★ GB-16 P2 冲突时选用哪份几何）*/
    const geometryPick = selfBiz?.geometryPick ?? {};
    const partOverrides = selfBiz?.partOverrides ?? {};
    /** 本卡收到的行身份（rid ∪ partKey）—— 数「绑的是别的表的行」的轮廓用 */
    const rowKeys = new Set<string>();
    /*
     * ★ GB-16 P3 行 → 桶：唯一实现 layout/bucketing.bucketRowsOf（反写利用率的 producer 调同一个）。
     *   未识别料种按本卡的用户指定（materialKinds）路由；指定前单独成桶、不排。
     */
    const entries = rowEntriesOf(rowSources);
    const hasRows = entries.length > 0;
    for (const e of entries) {
        rowKeys.add(e.rid);
        if (e.partKey) rowKeys.add(e.partKey);
    }
    const bucketing = bucketRowsOf(entries, selfBiz?.materialKinds);
    const groups = new Map<string, LayoutGroup>();
    for (const bucket of bucketing.nest2d)
    for (const entry of bucket.entries) {
        const cells = entry.c;
        const rid = entry.rid;
        /* ★ 2026-11-24 零件身份：拆分出来的行（4+2）共用原行那条轮廓的几何，数量各算各的 */
        const partKey = entry.partKey ?? "";
        const key = bucket.key;
        /* 子部件名称：**只做显示**（配对按行身份，见下）*/
        const partName = String(cells[COL.subPart] ?? "").trim();
        const size = String(cells[COL.size] ?? "").trim();
        const qty = Math.max(1, Math.round(Number(cells[COL.qty]) || 1));

        /*
         * 几何匹配（★ 2026-11-26 定稿：只认身份，不认名字）：
         *   ① 轮廓：绑定的**行身份**（rid）；①' **零件身份**（partKey）—— 拆分行兄弟按它拿原行那份几何
         *   ② 没有轮廓 → DXF：这一行解析出的那片（同样按 rid / partKey）
         * 都没有 → 该行算缺几何（不猜）
         */
        /*
         * ★ GB-16 P2 候选几何：轮廓按 rid 与 partKey 收齐（同一条轮廓只算一次），没有轮廓才找 DXF（同样按 rid 与 partKey）。
         *   多于一份 = 冲突：用户选过（geometryPick[零件身份]）就用选中的，没选就**不排**（不按顺序偷偷挑）。
         *   拆分行共用零件身份做键 → 选一次，同零件的几行一起生效。
         */
        const contourCands = candidatesOf(geoByRid, rid, partKey, (g) => g.contour.id);
        const dxfCands = contourCands.length ? [] : candidatesOf(dxfByRid, rid, partKey, (g) => g.id);
        const options = contourCands.length
            ? contourCands.map((g) => ({ id: `contour:${g.contour.id}`, label: String(g.contour.label || g.contour.partName || g.contour.id) }))
            : dxfCands.map((g) => ({ id: g.id, label: g.label }));
        const pickKey = partKey || rid;
        const pickedId = options.length > 1 ? options.find((o) => o.id === geometryPick[pickKey])?.id : options[0]?.id;
        const conflict = options.length > 1 ? { key: pickKey, options, ...(pickedId ? { picked: pickedId } : {}) } : undefined;
        const byRid = contourCands.find((g) => `contour:${g.contour.id}` === pickedId);
        const byDxf = dxfCands.find((g) => g.id === pickedId);
        /* 轮廓 → 真实形状：本图校准优先，否则按**这一行**的尺寸长边定比例，再核对短边 */
        const shaped = byRid ? partShapeOf(byRid.contour, { mmPerPx: byRid.mmPerPx, ref: rowSizeRefOf(cells) }) : null;
        /**
         * ★ 2026-12-19 孔只来自轮廓来源（partShapeOf 的 shape.holes）—— DXF 来源（byDxf）从不解析孔，
         *   DxfLayoutPart 本来就没这个字段，不是这里漏接。
         */
        const found: { points: Array<[number, number]>; holes?: Array<Array<[number, number]>> } | undefined = shaped
            ? shaped.ok
                ? {
                      points: shaped.shape.outer.map((p) => [p.x, p.y] as [number, number]),
                      ...(shaped.shape.holes.length ? { holes: shaped.shape.holes.map((h) => h.map((p) => [p.x, p.y] as [number, number])) } : {}),
                  }
                : undefined
            : byDxf?.points
              ? { points: byDxf.points }
              : undefined;
        /* ★ 2026-11-27 DXF 还在解析：不算缺几何，带上存档几何指纹（判新鲜用）*/
        const loading = !shaped && !!byDxf && !byDxf.points;
        /*
         * ★ GB-16 P6 D6 单件朝向：镜像在这里一次翻好（左右翻），之后求解 / 画图 / 导出 / 指纹全吃这份点。
         * 孔跟着外轮廓一起翻（左右镜像只改 x 符号，不改绕向）—— 不翻孔就是孔跟着零件一起被镜像了但孔自己没动，位置就错了。
         */
        const override: BusinessLayoutPartOverride = partOverrides[pickKey] ?? {};
        const mirrorRing = (ring: Array<[number, number]>) => ring.map(([x, y]) => [-x, y] as [number, number]);
        const hit = found && override.mirror
            ? { points: mirrorRing(found.points), ...(found.holes ? { holes: found.holes.map(mirrorRing) } : {}) }
            : found;

        let group = groups.get(key);
        if (!group) {
            /* 原始 12 列行（按 rid 去重）由分桶给出 —— 一行因多条来源展开成多个 part 时只收一次 */
            const { category, desc, kind, assigned, method, spec, rows } = bucket;
            group = { key, category, name: bucket.name, desc, kind, assigned, method, spec, parts: [], rows, totalQty: 0, missingGeo: 0 };
            groups.set(key, group);
        }
        group.parts.push({
            rid,
            name: partName || options.find((o) => o.id === pickedId)?.label || "",
            size,
            qty,
            points: hit ? hit.points : null,
            ...(hit?.holes ? { holes: hit.holes } : {}),
            ...(shaped?.ok ? { sizeCheck: shaped.shape.check } : {}),
            ...(conflict ? { conflict } : {}),
            ...(loading ? { geoLoading: true as const, ...(byDxf?.digest ? { geoDigest: byDxf.digest } : {}) } : {}),
            orientation: {
                key: pickKey,
                ...(override.rotations ? { rotations: override.rotations } : {}),
                ...(override.mirror ? { mirror: true } : {}),
            },
            ...(hit || loading
                ? {}
                : {
                      missingReason:
                          conflict && !conflict.picked
                            ? ("conflict" as const)
                            : shaped && !shaped.ok && shaped.reason === "uncalibrated"
                            ? ("uncalibrated" as const)
                            : hiddenRids.has(rid) || (partKey && hiddenRids.has(partKey))
                              ? ("hidden" as const)
                              : sawContour
                                ? ("unbound" as const)
                                : ("noMatch" as const),
                  }),
        });
        group.totalQty += qty;
        if (!hit && !loading) group.missingGeo += 1;
    }

    const geometryFrom: LayoutModel["geometryFrom"] =
        sawDxf && sawContour ? "mixed" : sawDxf ? "dxf" : sawContour ? "contour" : "none";

    /*
     * 用户排除的桶（2026-11-14）+ 行级参与选择（2026-11-15）：唯一判据 layout/buckets.participatingOf。
     *   顺序固定：先按桶排除（整桶不要）→ 再按行选择（桶里留哪几件）。
     *   ★ GB-16 P3 一维木方走同一个判据（以前 useWood1D 自己读行、producer 的一维不吃勾选）。
     */
    const twoD = participatingOf([...groups.values()], selfBiz);
    const oneD = participatingOf(woodBucketsOf(bucketing.wood), selfBiz);

    return {
        groups: twoD.picked,
        /**
         * ★ 2026-11-15：给"行勾选器"用的桶 —— 已按桶排除过滤，但**行没裁**。
         *   ⚠ 除了勾选器，任何计算都不许消费这个字段（否则行级选择形同虚设）。
         */
        pickerGroups: twoD.visible,
        excludedGroups: twoD.excluded,
        woodGroups: oneD.picked,
        woodPickerGroups: oneD.visible,
        woodExcludedGroups: oneD.excluded,
        unknownGroups: bucketing.unknown.map((b) => ({ key: b.key, category: b.category, name: b.name, desc: b.desc, rowCount: b.rows.length })),
        skippedRows: { wood: bucketing.wood.reduce((n, b) => n + b.rows.length, 0), unnested: bucketing.generic },
        unboundContours,
        foreignContours: foreignContoursOf(boundContours, rowKeys, hasRows),
        hasRows,
        hasGeometry: sawDxf || sawContour,
        geometryFrom,
        pendingDxf,
    };
}
