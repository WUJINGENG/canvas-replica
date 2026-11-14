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
 *   · 几何提取（解码图片）是异步的 → 声明 extract-contours 任务，由引擎执行
 */
import { businessOf, withBusiness } from "../../types";
import { frameIdOf, framesOf, withSources } from "../../contour/frames";
import type { BusinessContourFrame, BusinessContourSource } from "../../types";
import { baseImagePathOf } from "../queries";
import { registerDeriver, type Deriver } from "../derive";

/** 帧是否需要补提（没有几何且没在跑/没失败）*/
function frameNeedsExtract(frame: BusinessContourFrame): boolean {
    const status = String(frame.status ?? "");
    const hasGeometry = (frame.contours ?? []).length > 0;
    if (status === "done" || status === "failed" || status === "extracting") return false;
    return !hasGeometry;
}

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
     * 两种来法（都合法，用户口径 A2：不同形态的数据源由接收方统一成同一套呈现）：
     *   · 直连图片：image 来源，路径就是底图
     *   · 连核对表：它带来的是**行**（rows），但行属于某张底图 —— 那张底图记在核对表的
     *     business.sync.fromSha 上。所以穿透取它建帧（帧 nodeId 用**核对表 id**，
     *     这样同一张核对表重连时帧身份不变，已提取的轮廓不会丢）
     */
    const imageSources: BusinessContourSource[] = [];
    const seenPath = new Set<string>();
    for (const s of sources) {
        if (s.sourceKind === "image") {
            if (seenPath.has(s.identity)) continue;
            seenPath.add(s.identity);
            imageSources.push({
                nodeId: s.fromNodeId,
                path: s.identity,
                mimeType: String((s.payload as { mimeType?: string }).mimeType ?? "image/png"),
            });
            continue;
        }
        if (s.sourceKind !== "rows") continue;
        /**
         * 行来源（核对表 / 别的表）→ **穿透到上游那张图片**取底图。
         *
         * ★ 不能读核对表自己的 business.sync.fromSha：
         *   识别改写真身后，图片识别不再写核对表的 fromSha
         *   （只剩 DXF 同步会写，值是图纸哈希不是图片）→ 永远拿到空 → 帧建不出来。
         * 这样"只连核对表一条线"也能同时拿到「行 + 底图」（用户的期望）。
         */
        const path = baseImagePathOf(_ctx.nodes, _ctx.connections, s.fromNodeId);
        if (!path || seenPath.has(path)) continue;
        seenPath.add(path);
        imageSources.push({
            nodeId: s.fromNodeId, // 核对表的 id（帧身份因此稳定）
            path,
            mimeType: "image/png", // 底图 MIME 由显示端按扩展名判断；这里不猜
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
    const aliveRowIds = new Set(
        sources.filter((s) => s.sourceKind === "rows").map((s) => s.identity),
    );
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

    /* ③ 需要几何的帧 → 声明提取任务（异步解码在引擎侧执行）*/
    const tasks = framesOf(businessOf(next)?.contour)
        .filter((f) => !!f.source?.path && frameNeedsExtract(f))
        .map((f) => ({
            kind: "extract-contours" as const,
            fromNodeId: String(f.source?.nodeId ?? ""),
            imagePath: String(f.source?.path ?? ""),
            targetNodeId: node.id,
        }));

    return { node: next, ...(tasks.length ? { tasks } : {}) };
};

registerDeriver("contour", derive);

export { derive as deriveContour };
