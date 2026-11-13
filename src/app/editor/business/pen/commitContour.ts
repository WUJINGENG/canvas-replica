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

import { type BezierPoint, smoothToType } from "../contour/algo/bezier-utils";
import { type ContourData } from "../contour/algo/contourPipeline";
import { getMinAreaRect } from "../contour/algo/vision";
import { type Anchor, type PathCommand, anchorsToCommands, hasHandle } from "./geometry";
import { type BrushSnapshot, initialSmoothFlags } from "./land";

/** 提交入参 */
export type PenCommitInput = {
    /** 落库快照（land.ts 产出）*/
    snapshot: BrushSnapshot;
    /** 归属轮廓 id；不传 = 新建一条 */
    contourId?: string;
    /** 显示名；不传按既有惯例给「轮廓 N」风格的默认值 */
    label?: string;
    /**
     * 变换六件套（编辑已有轮廓时把原值带进来）。
     * 不传 = 无变换（老数据一致）。
     */
    transform?: {
        rotation?: number;
        flipX?: boolean;
        flipY?: boolean;
        originalWidth?: number;
        originalHeight?: number;
    };
    /** 物理尺寸（毫米）。缺省沿用自动提取的占位值 100×80，用户在界面里改 */
    physicalWidth?: number;
    physicalHeight?: number;
};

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
 * ⚠ 与 `commitPenToContour`（吃快照）的区别 —— 这条很容易搞错，写清楚：
 *   · **本函数**：`anchors` 必须是**帧的图像像素绝对坐标**（与自动提取的轮廓同一套），
 *     直接进 `ContourData.points` / `_pathContent`。往轮廓节点的某一帧里画，用这个。
 *   · `commitPenToContour`：吃 land.ts 的快照，用的是**相对包围盒的局部坐标**
 *     （研森 brush 图层那种"对象自带坐标系"的形态）。将来做独立路径节点才用它。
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
        transform?: PenCommitInput["transform"];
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
    /* 平滑标记：与 land.ts 首次落库同一判据（源码 L211339），不另立规则 */
    const smoothFlags = initialSmoothFlags(anchors);
    const points = toBezierPoints(anchors, smoothFlags);

    /* 主数据源：命令流也在**同一坐标空间**里生成 */
    const pathContent = anchorsToCommands(anchors, closed);

    /* rect：沿用既有最小面积外接矩形 */
    const rect = getMinAreaRect(points.map((p) => ({ x: p.x, y: p.y })));

    const contour: ContourData = {
        id: opts.contourId ?? Math.random().toString(36).substring(7),
        label: opts.label ?? "钢笔轮廓",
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

    applyTransform(contour, opts.transform);
    return contour;
}

/** 变换六件套按需写（只在真有值时才写字段，保证与老数据同构）*/
function applyTransform(contour: ContourData, t?: PenCommitInput["transform"]): void {
    if (t?.rotation) contour.rotation = t.rotation;
    if (t?.flipX) contour.flipX = true;
    if (t?.flipY) contour.flipY = true;
    if (t?.originalWidth) contour.originalWidth = t.originalWidth;
    if (t?.originalHeight) contour.originalHeight = t.originalHeight;
}

/**
 * 钢笔快照 → ContourData（**独立路径/brush 图层**形态，非轮廓节点入口）。
 *
 * 用的是快照里的局部坐标（相对包围盒左上），对应研森 brush 图层
 * "对象自带坐标系"的口径（fyt L211327 `_brushOriginalWidth = maxX-minX`）。
 * 往轮廓节点的帧里画请用 `commitPenContour`。
 *
 * 字段口径**完全跟随既有构造惯例**（`contourPipeline.ts:388-411`）：
 *   id / label / points / holes / _pathContent / pointsHistory / rect /
 *   selectedAnchorIndices / primarySelectedIdx / visible / locked / color /
 *   physicalWidth / physicalHeight / copyCount
 *
 * ★两个沿用既有决定的地方（不是随手写的）：
 *   · `color: ""` —— 空串表示"用令牌默认色"。用户 2026-11-08 明确要求
 *     「初始状态颜色对齐我们令牌，不要搞花里胡哨的」（当时否掉了彩虹色分配）。
 *   · `physicalWidth/Height = 100/80` —— 与自动提取一致的占位值，用户在界面改。
 */
export function commitPenToContour(input: PenCommitInput): ContourData {
    const { snapshot } = input;

    /* 平滑标记：快照里已有就用快照的（land.ts 按源码 L211339 算的），
       没有则现算 —— 两条路径必须同源，不能一份数据里混两种判据 */
    const smoothFlags =
        snapshot.smoothPoints && snapshot.smoothPoints.length === snapshot.penPoints.length
            ? snapshot.smoothPoints
            : initialSmoothFlags(snapshot.penPoints);

    const points = toBezierPoints(snapshot.penPoints, smoothFlags);

    /* rect：沿用既有的"最小面积外接矩形"算法（vision.getMinAreaRect）。
       它需要 ≥3 个点，少于 3 个返回 null —— 与既有 ContourData.rect 可为 null 一致 */
    const rect = getMinAreaRect(points.map((p) => ({ x: p.x, y: p.y })));

    const contour: ContourData = {
        id: input.contourId ?? Math.random().toString(36).substring(7),
        label: input.label ?? "钢笔轮廓",
        points,
        /* 钢笔一期只画单条外轮廓；孔洞留给布尔运算/编辑态（源码 holes 是平行数组）*/
        holes: [],
        /** ★主数据源（源码 `_pathContent`，fyt L211340）*/
        _pathContent: snapshot.pathContent as PathCommand[],
        pointsHistory: [],
        rect,
        selectedAnchorIndices: [],
        primarySelectedIdx: null,
        visible: true,
        locked: false,
        color: "",
        physicalWidth: input.physicalWidth ?? 100,
        physicalHeight: input.physicalHeight ?? 80,
        copyCount: 1,
    };

    /* ── 变换六件套：只在真的有值时才写（不写 = 与老数据完全一致）──
       这样自动提取的轮廓、以及没旋转的钢笔轮廓，数据里不会多出一堆 0/false。
       与 commitPenContour 共用 applyTransform，避免两处各写一遍。 */
    applyTransform(contour, input.transform);

    /* 世界坐标锚点：与 points（局部）并存，对应源码 `_brushPoints`（L211329）。
       快照里没有世界点时不写这个字段（避免存一份和 points 重复的数据）。 */
    if (snapshot.brushPoints && snapshot.brushPoints.length > 0) {
        contour.worldPoints = snapshot.brushPoints.map((p) => ({
            x: p.x,
            y: p.y,
            type: "corner" as const,
        }));
    }

    return contour;
}
