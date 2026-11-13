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
import { type Anchor, type PathCommand, hasHandle } from "./geometry";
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
 * 钢笔快照 → ContourData（唯一写入口）。
 *
 * 字段口径**完全跟随既有构造惯例**（`contourPipeline.ts:388-411`）：
 *   id / label / points / holes / _pathContent / pointsHistory / rect /
 *   selectedAnchorIndices / primarySelectedIdx / visible / locked / color /
 *   physicalWidth / physicalHeight / copyCount
 *
 * ★两个沿用既有决定的地方（不是随手写的）：
 *   · `color: ""` —— 空串表示"用令牌默认色"。用户 2026-11-08 明确要求
 *     「初始状态颜色对齐我们令牌，不要搞花里胡哨的」（当时否掉了彩虹色分配）。
 *     写死 hex 会把令牌值复制进数据，改令牌就不生效了。
 *   · `physicalWidth/Height = 100/80` —— 与自动提取一致的占位值，用户在界面改。
 *     这里不猜物理尺寸：钢笔只画形状，毫米数得用户填。
 *
 * ★主数据源是 `_pathContent`（与既有代码同一优先级，源码 Eu L26698）。
 *   `points` 是它的可读形式；两者必须来自同一次落库，不能各算各的。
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
       这样自动提取的轮廓、以及没旋转的钢笔轮廓，数据里不会多出一堆 0/false。 */
    const t = input.transform;
    if (t?.rotation) contour.rotation = t.rotation;
    if (t?.flipX) contour.flipX = true;
    if (t?.flipY) contour.flipY = true;
    if (t?.originalWidth) contour.originalWidth = t.originalWidth;
    if (t?.originalHeight) contour.originalHeight = t.originalHeight;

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
