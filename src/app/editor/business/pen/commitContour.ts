/**
 * commitContour.ts —— 钢笔 → 轮廓节点的**唯一写入口**（层 L8）
 *
 * ★铁律：只有这个文件允许构造 `ContourData`。别处一律调它。
 *   理由：一件事只有一个 owner。若允许多处构造，字段口径必然分叉
 *   （本项目已经在 `table.rows` / `rowCards` 上吃过"两份数据打架"的亏）。
 *
 * ★单出口（用户 2026-11-13 口径）：钢笔画完只产「轮廓节点」的数据，
 *   不引入第二种画布对象。以后要加"路径图层"入口时，是在这里加一个分支，
 *   而不是另起一个构造器。
 *
 * ══════════════ 坐标系约定（重要）══════════════
 *
 * `ContourData.points` 用的是**图像像素坐标**，不是画布世界坐标。
 *   证据：`render.ts:233 contourBaseWidth = imageWidth / 500` —— 描边宽度按图像像素算，
 *        说明 points 的数值空间就是图像像素。
 *
 * 所以本文件收到的 anchors 必须**已经在图像像素空间**。
 * 画布坐标 → 图像像素的换算属于装配层（usePenTool / S10）的职责，
 * 不在这里做（这里做了就变成两处都知道视口，依赖方向会乱）。
 */

import { type BezierPoint, smoothToType, toSmoothFlags } from "../contour/algo/bezier-utils";
import { type ContourData } from "../contour/algo/contourPipeline";
import { getMinAreaRect } from "../contour/algo/vision";
import { type Anchor, anchorsToCommands, hasHandle } from "./geometry";
import { initialSmoothFlags } from "./land";

/**
 * 锚点 + 平滑标记 → `BezierPoint[]`（ContourData.points 的类型）。
 *
 * 为什么要转：三种锚点形态不同（见 geometry.ts 头部说明）。
 *   · 钢笔层 Anchor：柄可选
 *   · BezierPoint：  柄可选 + **type 字段**（smooth/corner/symmetric）
 * type 由平滑标记经 `smoothToType` 得到（既有函数，不自己判）。
 */
function toBezierPoints(points: Anchor[], smoothFlags: boolean[]): BezierPoint[] {
    return points.map((p, i) => {
        const point: BezierPoint = {
            x: p.x,
            y: p.y,
            type: smoothToType(smoothFlags[i] === true),
        };
        /* 只有真有内容才写柄（零长柄不写，避免渲染层画出无意义的手柄）*/
        if (hasHandle(p.cpIn)) point.cpIn = { x: p.cpIn!.x, y: p.cpIn!.y };
        if (hasHandle(p.cpOut)) point.cpOut = { x: p.cpOut!.x, y: p.cpOut!.y };
        return point;
    });
}

/**
 * 钢笔锚点 → ContourData（★轮廓节点的正式入口）。
 *
 * ⚠ `anchors` 必须是**帧的图像像素绝对坐标**（与自动提取的轮廓同一套），
 *   直接进 `ContourData.points` / `_pathContent`。
 *
 * 为什么不能混：ContourData.points 的语义就是"本帧底图像素坐标"
 * （types.ts:272 原文；render.ts:233 的 contourBaseWidth = imageWidth/500 也印证），
 * 把局部坐标塞进去，轮廓会整体偏移到左上角。
 *
 * @param anchors 图像像素坐标下的锚点（顺序即路径顺序）
 * @param closed  是否闭合（点首点闭合=true；双击/回车结束=false）
 */
export function commitPenContour(
    anchors: Anchor[],
    closed: boolean,
    opts: {
        contourId?: string;
        label?: string;
        physicalWidth?: number;
        physicalHeight?: number;
        /* ── 以下三个是「按用料表生成矩形轮廓」需要的身份字段（2026-11-13 新增）──
         * 不传时行为与之前**完全一致**（字段不写入对象），所以老数据形状不变。
         * 为什么不另写一个构造器：ContourData 的必填项有十几个，
         * 第二个构造器必然与这个漂移（少一个 visible 就会渲染不出来）。 */
        /** 绑定到哪一条核对表/用料表行（排版靠它认零件）*/
        partRowId?: string;
        /** 零件名（表格「名称」列）*/
        partName?: string;
        /** 件数（表格「数量」列）；排版要按它复制 */
        copyCount?: number;
    } = {},
): ContourData {
    const points = anchorsToContourPoints(anchors);

    /* 主数据源：命令流也在**同一坐标空间**里生成 */
    const pathContent = anchorsToCommands(anchors, closed);

    /* rect：沿用既有最小面积外接矩形 */
    const rect = getMinAreaRect(points.map((p) => ({ x: p.x, y: p.y })));

    const contour: ContourData = {
        id: opts.contourId ?? Math.random().toString(36).substring(7),
        label: opts.label ?? "钢笔轮廓",
        origin: "pen",
        points,
        holes: [],
        _pathContent: pathContent,
        pointsHistory: [],
        rect,
        selectedAnchorIndices: [],
        primarySelectedIdx: null,
        visible: true,
        locked: false,
        color: "",
        physicalWidth: opts.physicalWidth ?? 100,
        physicalHeight: opts.physicalHeight ?? 80,
        copyCount: opts.copyCount ?? 1,
    };

    /* 身份字段按需写：只有传了才写，保证老数据形状不变 */
    if (opts.partRowId) contour.partRowId = opts.partRowId;
    if (opts.partName) contour.partName = opts.partName;

    return contour;
}

/**
 * 钢笔锚点 → ContourData.points（带 type）。新建与编辑回写共用这一份。
 * type 来自 land.initialSmoothFlags：编辑已有轮廓时锚点带着原 type 换来的显式 smooth，
 * 原样写回（自动提取的尖角点仍是 corner，不会因为"回写一次"被改成 smooth）。
 */
export function anchorsToContourPoints(anchors: Anchor[]): BezierPoint[] {
    return toBezierPoints(anchors, initialSmoothFlags(anchors));
}

/**
 * 这条轮廓为什么**不能**进钢笔编辑态；能编辑返回 null。
 *
 * 用户 2026-11-26：钢笔画的与自动提取的轮廓**都能**编辑锚点。
 * 以下形态编辑态不处理 —— 明确拒绝并说原因，不猜着改：
 *   · 已锁定（锁定的语义就是"别动它"）
 *   · 带孔（孔的锚点第一期不编辑；只改外轮廓会让孔和外轮廓对不上）
 *   · 布尔组 / 组内子轮廓（几何由布尔运算派生，改子路径要走布尔重算）
 *   · 少于 2 个点（不成路径）
 * 隐藏的轮廓画面上不出现，调用方直接不把它列为候选。
 */
/**
 * 一条轮廓（含孔）→ 编辑态候选的数据。
 * 孔也转成锚点：带孔轮廓现在可编辑（用户 2026-12-01：「孔要动啊，是同一个轮廓」）。
 */
export function penEditableGeometryOf(c: Partial<ContourData>): { points: Anchor[]; holes: Anchor[][] } {
    return {
        points: penAnchorsOf(c),
        holes: (c.holes ?? []).map((h) => anchorsOfPoints(h as BezierPoint[])),
    };
}

/** BezierPoint[] → Anchor[]（平滑标记一次算完，不逐点重算）*/
function anchorsOfPoints(pts: BezierPoint[]): Anchor[] {
    const flags = toSmoothFlags(pts);
    return pts.map((p, i) => {
        const a: Anchor = { x: p.x, y: p.y, smooth: flags[i] };
        if (hasHandle(p.cpIn)) a.cpIn = { x: p.cpIn!.x, y: p.cpIn!.y };
        if (hasHandle(p.cpOut)) a.cpOut = { x: p.cpOut!.x, y: p.cpOut!.y };
        return a;
    });
}

/** 删掉"带孔不能编辑"的拒绝：孔现在是可编辑的一等子路径 */
export function editBlockReason(c: Partial<ContourData> | null | undefined): string | null {
    if (!c || !c.id) return "没有可编辑的轮廓";
    if (c.locked) return "这条轮廓已锁定，解锁后才能编辑锚点";
    if (c.isBoolGroup || c.parentGroupId) return "布尔组里的轮廓暂不能编辑锚点";
    if ((c.points?.length ?? 0) < 2) return "这条轮廓点数不足，不能编辑";
    return null;
}

/**
 * ContourData.points → 钢笔锚点。
 * 柄只带有内容的；平滑标记取自 point.type（bezier-utils.toSmoothFlags，与 writeback 不变量 2 同源），
 * 作为显式 smooth 带进编辑态：平滑点拖柄时对侧联动（长度各自保留），尖角点各自独立。
 */
export function penAnchorsOf(c: Partial<ContourData>): Anchor[] {
    const pts = (c.points ?? []) as BezierPoint[];
    const flags = toSmoothFlags(pts);
    return pts.map((p, i) => {
        const a: Anchor = { x: p.x, y: p.y, smooth: flags[i] };
        if (hasHandle(p.cpIn)) a.cpIn = { x: p.cpIn!.x, y: p.cpIn!.y };
        if (hasHandle(p.cpOut)) a.cpOut = { x: p.cpOut!.x, y: p.cpOut!.y };
        return a;
    });
}
