/**
 * flow/derivers/contour.ts —— 轮廓：底图 → 帧/几何，核对表的行 → 部件绑定。
 *
 * ══════════ 它接什么 ══════════
 *   image（底图）→ 每份底图一帧：身份 `f-<来源节点>-<hash(图路径)>`
 *                  换图 = 换身份 = 旧帧自动作废（不是特判，是身份规则）
 *   rows（行）  → 用于给轮廓绑定 parts：partRowId = 来源行 rid
 *
 * ══════════ 断线怎么清（不写清理代码）══════════
 *   · 底图线断 → 该来源的 identity 不在 sources 里 → 帧不在结果里 → 几何消失
 *   · 核对表线断 → 它的行 identity 不在 sources 里 → 绑定的 partRowId 不在活行集合里 → 绑定清掉
 *   · **几何提取不再自动**（2026-11-16 口径定稿）：本派生只建帧与清绑定，
 *     不声明 extract-contours 任务 —— 提取由用户在轮廓卡上点「提取轮廓」触发。
 */
import { businessOf, withBusiness } from "../../types";
import { frameIdOf, framesOf, withSources } from "../../contour/frames";
import type { BusinessContourSource } from "../../types";
import { registerDeriver, type Deriver } from "../derive";

const derive: Deriver = (node, sources, _ctx) => {
    /**
     * ★ 没有 contour 数据时**不能直接返回**（这是自锁）：
     *   轮廓的 frames 只能由本派生生成，如果"没数据就不干活"，
     *   那它永远等不到初始化 —— 卡片就永远显示"上游没有图片"（实测踩过）。
     *   所以把"没初始化"当成空轮廓，让下面的来源逻辑自己长出来。
     */
    const contour = businessOf(node)?.contour ?? ({} as NonNullable<ReturnType<typeof businessOf>>["contour"]);
    void contour;

    /**
     * ① 底图来源 → 帧集合（身份决定保留/新建/丢弃）
     *
     * ★ 2026-11-16 口径定稿（用户）：**底图只是底图，不穿透。**
     *   原来这里对 `rows` 来源还做一次"穿透到上游图片"（baseImagePathOf），
     *   理由是"只连核对表一条线也能同时拿到行+底图"（旧口径 A2）。实测暴露两个问题：
     *
     *   ① 穿透沿 rows 链往上找，会找到**图纸文件**而不是图片。
     *      DB 实测（5 张画布）：dxf→review→sheet→（rows 口）→轮廓卡，
     *      于是 KS1077/KS1075/KS1076/KS1271 各被建出一个 path=`….dxf`、
     *      mimeType 硬写 `image/png` 的**空壳帧**（轮廓 0 条、imageWidth×Height=0×0）。
     *      而连线表里 `dxf → 轮廓卡` 是 **0 条** —— 这帧根本不是用户连出来的，是算出来的。
     *   ② 它让"有没有底图"这个问题出现两个答案（image 口说没有、穿透说有），
     *      于是"有底图就不该生成矩形"这条规则无法成立。
     *
     *   现在只认一条：**轮廓卡的 image 口连了什么，底图就是什么。**
     *   行数据（rows 口）只提供行，永远不再带出底图。
     *   副作用是正向的：上面那 4 个空壳帧不再被声明 → 按既有身份规则自动消失，无需清理代码。
     */
    const imageSources: BusinessContourSource[] = [];
    const seenPath = new Set<string>();
    for (const s of sources) {
        if (s.sourceKind !== "image") continue;
        if (seenPath.has(s.identity)) continue;
        seenPath.add(s.identity);
        imageSources.push({
            nodeId: s.fromNodeId,
            path: s.identity,
            mimeType: String((s.payload as { mimeType?: string }).mimeType ?? "image/png"),
        });
    }
    /**
     * ①-b **合成帧的寿命**（S13，2026-11-13）：
     *   合成帧（没有底图、按用料表行生成矩形）不由图片派生，
     *   而 `withSources` 只按 sources 重建帧集合 → 不处理就会被整帧丢掉。
     *
     *   规则：**只要上游还有 rows 来源，就把已存在的合成帧来源重新声明一次**。
     *     · 用料表还在  → 帧还在（轮廓与用户手改全部保留）
     *     · 用料表线断开 → 不再声明 → 帧按既有身份规则自动消失（不写清理代码）
     *   ★注意：这里只是"重新声明身份"，**不生成任何轮廓** ——
     *     矩形由卡片上的按钮生成（用户选 B：按钮触发，不自动改数据）。
     */
    const hasRowSource = sources.some((s) => s.sourceKind === "rows");
    if (hasRowSource) {
        for (const frame of framesOf(businessOf(node)?.contour)) {
            const src = frame.source;
            if (!src?.synthetic) continue;
            /* 已经因为图片来源而存在的就别重复加 */
            if (!imageSources.some((s) => frameIdOf(s) === frame.id)) imageSources.push(src);
        }
    }

    const adopted = withSources(node, imageSources);

    /* ② 行来源 → 绑定：partRowId 必须来自"当前活着的来源行"，否则清掉 */
    /**
     * ★2026-11-14：这里原来还带 `|| s.sourceKind === "dxf"`，**已删**。
     *
     * 它是空转：dxf 的 identity 是整张图纸的 sha（producers.ts:106），
     * 而轮廓绑定的 partRowId 是行级 rid（review.ts:74 用 ridOfTaskRow(sha, index) 生成），
     * 两者永远对不上 → 加不加这句，清理结果一样。
     *
     * 为什么要删而不留：它害我误判过一次（以为"轮廓卡支持 DXF"，
     * 于是给 accepts 和连线菜单补了 DXF 入口，实际那条路什么都不干）。
     * 无用的分支就是误导源 —— 本项目原则：多余就删，不留"能跑但没用"的结构。
     */
    /*
     * ★ 2026-11-24 活着的身份 = 行 rid ∪ 零件身份（partKey）。
     *   拆分行合件后轮廓绑的是零件身份（= 原行 rid）；用户删掉原行、留下拆出来的行时，
     *   这个零件还在 → 绑定必须保留（用户口径「删掉其中一行，剩下的照样合计」）。
     */
    const aliveRowIds = new Set<string>();
    for (const s of sources) {
        if (s.sourceKind !== "rows") continue;
        aliveRowIds.add(s.identity);
        const partKey = String((s.payload as { partKey?: string } | undefined)?.partKey ?? "");
        if (partKey) aliveRowIds.add(partKey);
    }
    let next = adopted.node;
    const frames = framesOf(businessOf(next)?.contour);
    let bindingsChanged = false;
    const framesAfter = frames.map((frame) => {
        const contours = (frame.contours ?? []).map((c) => {
            const partRowId = String((c as { partRowId?: string }).partRowId ?? "");
            if (!partRowId || aliveRowIds.has(partRowId)) return c;
            // 来源行已不在 → 这一格绑定随来源消失（几何本身不动，它来自底图那条线）
            bindingsChanged = true;
            const { partRowId: _drop, ...rest } = c as { partRowId?: string } & Record<string, unknown>;
            void _drop;
            return rest as typeof c;
        });
        return { ...frame, contours };
    });
    if (bindingsChanged) {
        next = withBusiness(next, {
            contour: { ...(businessOf(next)?.contour ?? {}), frames: framesAfter } as never,
        });
    }

    /*
     * ③ ★ 2026-11-16 口径定稿（用户：「提取轮廓也改为用户手动点击，语义统一」）
     *   原来这里会为"有底图但还没有几何"的帧声明 extract-contours 任务，
     *   引擎拿去异步解码 → 表现为"连上模板图片，轮廓自己就出来了"。
     *
     *   现在不声明了。轮廓卡底部两颗按钮都是**纯手动**，语义一致：
     *     「提取轮廓」= 用户点一下，才从底图提取（contourNode.onReExtract → extractContoursIntoNode）
     *     「生成轮廓」= 用户点一下，才按行生成（无底图时）
     *   系统不再自己长数据 —— 与"删掉自动生成矩形"是同一条规矩，不是特例。
     *
     *   手动那条路不依赖任务系统（直接调 extractContoursIntoNode），所以删除后功能完整。
     */
    return { node: next };
};

registerDeriver("contour", derive);

export { derive as deriveContour };
