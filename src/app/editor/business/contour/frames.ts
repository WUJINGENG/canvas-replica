/**
 * frames.ts —— 轮廓「帧」的读写助手（**唯一 owner**）
 *
 * ══ 为什么有帧 ══
 *   契约层铁律二：每份数据必须自带归属身份。轮廓点是"**某一张图**的像素坐标"，
 *   而不同图尺寸不同（3072² / 800×600），所以尺寸与坐标必须挂在"那张图"这一层，
 *   不能挂节点级。一帧 = 一张图 + 它的尺寸 + 它的轮廓 + 它的状态。
 *
 * ══ 契约层铁律一（线只传数据）在这里的落点 ══
 *   上游来 N 张图 → 就有 N 帧，**全部收下**。
 *   本文件只做三件事，不判断"该不该重提"（那是防漂移规则的事）：
 *     ① 从业务数据里读帧（读不到就当没有，不造空帧）
 *     ② 上游来源集合变了 → 纯函数算出"下一份帧列表"（同路径的帧保留轮廓）
 *     ③ 按帧写回轮廓 / 状态
 *
 * ══ 为什么 withSources 是纯函数 ══
 *   引擎要"先算、再写、再读回来用"。跨 React 异步 setState 读回自己刚写的东西
 *   拿到的是旧值（2026-11-08 踩过：卡片永远"未接底图"）。所以这里返回
 *   { node, changed }，调用方用返回的 node 继续干活，不回头读。
 */
import type { NodeModel } from "../../nodes/nodeModel";
import { businessOf, withBusiness, type BusinessContour, type BusinessContourFrame, type BusinessContourSource } from "../types";
import type { ContourData } from "./algo/contourPipeline";

/**
 * 帧来源指纹：路径按顺序组成 JSON 数组（顺序 = 上游解析顺序，稳定）。
 *
 * ★ 为什么不能用 "\u0000" 当分隔符（2026-11-09 实测踩坑）：
 *   PostgreSQL 的 jsonb **不接受 NUL 字符**（报"不支持的Unicode转义序列"，22P02），
 *   而这个指纹会随节点一起存进画布 graph —— 轮廓一旦有两张以上底图（路径间出现分隔符），
 *   整张画布的保存就会被数据库拒绝（400）→ 改动没落盘 → 刷新后连线消失。
 *   单张图时没有分隔符，所以问题只在多图/连轮廓时出现。
 *
 * JSON 数组既不会产生控制字符，也保序、可读、稳定。
 */
/**
 * 来源集合指纹。
 * ★合成帧也要进指纹：否则"只有合成帧、没有图片"时指纹恒为空，
 *   withSources 的 sameShape 判断会把变化当成没变（short-circuit），轮廓永远刷不进去。
 */
export function framesKeyOf(sources: readonly BusinessContourSource[]): string {
    return JSON.stringify(sources.map((s) => (s.synthetic ? `synth:${s.synthetic.category}` : s.path)));
}

/** 路径短哈希（确定性、无依赖）：用来把"图"纳入帧身份 */
function shortHash(value: string): string {
    let h = 5381;
    for (let i = 0; i < value.length; i += 1) h = ((h << 5) + h + value.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
}

/**
 * 帧 id = **上游节点 + 它给的那张图**。
 *
 * 为什么不只用 nodeId（2026-11-08 修正）：
 *   只用 nodeId 时，"同一个上游节点换了图"这一帧 id 不变，
 *   于是要额外写一条"换图就清空旧几何"的特例 —— 那是补丁。
 *   把**图**纳入身份后：换图 → 身份变了 → 旧帧因为"来源已消失"被整帧丢弃
 *   （与"删线整帧消失"走同一条规则），几何自动作废，**不需要任何特判**。
 *
 * 同一张图被两个上游节点引用 → 两个不同身份 → 两帧（两条线各给一份数据，符合"线只传数据"）。
 */
export function frameIdOf(source: BusinessContourSource): string {
    /* 合成帧没有 path，身份改用**类别**：同一节点会有多张合成帧（一类一张），
       若都用空 path 算哈希会全部撞成同一个 id → 后一张覆盖前一张。 */
    const identity = source.synthetic ? `synth:${source.synthetic.category}` : source.path;
    return `f-${source.nodeId}-${shortHash(identity)}`;
}

/** 读当前帧列表（没有就是空数组，不造空帧） */
export function framesOf(data: BusinessContour | undefined | null): BusinessContourFrame[] {
    const frames = data?.frames;
    return Array.isArray(frames) ? frames : [];
}

/** 全部帧的轮廓摊平（列表展示 / 全选 / 渲染都要） */
export function allContours(frames: readonly BusinessContourFrame[]): ContourData[] {
    return frames.flatMap((f) => (f.contours ?? []) as ContourData[]);
}

/** 某条轮廓在哪一帧（找不到返回 null —— 不猜） */
export function frameOfContour(frames: readonly BusinessContourFrame[], contourId: string | null | undefined): BusinessContourFrame | null {
    if (!contourId) return null;
    for (const frame of frames) {
        if (((frame.contours ?? []) as ContourData[]).some((c) => c.id === contourId)) return frame;
    }
    return null;
}

/** 按 id 找帧 */
export function frameById(frames: readonly BusinessContourFrame[], frameId: string | null | undefined): BusinessContourFrame | null {
    if (!frameId) return null;
    return frames.find((f) => f.id === frameId) ?? null;
}

/** 汇总所有帧的绑定/拉直统计（状态行用；真相永远是每条轮廓自己的字段） */
export function summarizeFrames(frames: readonly BusinessContourFrame[]): {
    contours: number;
    rows: number;
    /** 零件数（拆分行合件后；老摘要按 rows）*/
    parts: number;
    withBox: number;
    paired: number;
    locked: number;
    skipped: number;
    unpaired: number;
    hasBind: boolean;
    failed: number;
    pending: number;
} {
    let contours = 0;
    let rows = 0;
    let parts = 0;
    let withBox = 0;
    let paired = 0;
    let locked = 0;
    let skipped = 0;
    let unpaired = 0;
    let hasBind = false;
    let failed = 0;
    let pending = 0;
    for (const frame of frames) {
        contours += (frame.contours ?? []).length;
        if (frame.status === "failed") failed += 1;
        if (frame.status === "idle" || frame.status === "extracting") pending += 1;
        const b = frame.bindSummary;
        if (b) {
            hasBind = true;
            rows += b.rows;
            parts += typeof b.parts === "number" ? b.parts : b.rows;
            withBox += b.withBox;
            paired += b.paired;
            locked += b.locked;
            skipped += b.skipped;
            unpaired += b.unpaired;
        }
    }
    return { contours, rows, parts, withBox, paired, locked, skipped, unpaired, hasBind, failed, pending };
}

/**
 * 上游来源集合 → 下一份帧列表（**纯函数**）。
 *
 * 规则（对应防漂移的"换图才重提"）：
 *   · 同一来源节点（frameId 相同）→ **保留原帧**（几何/状态/绑定全留着）
 *   · 新出现的来源 → 新建空帧（status: idle，等提取）
 *   · 消失的来源 → 整帧丢弃（线断了，数据跟着走）
 *
 * @returns { node, changed } changed=false 表示帧集合与指纹都没变（调用方可以跳过重提）
 */
export function withSources(
    node: NodeModel,
    sources: readonly BusinessContourSource[],
): { node: NodeModel; changed: boolean } {
    const data = businessOf(node)?.contour;
    const prevFrames = framesOf(data);
    const nextKey = framesKeyOf(sources);
    const prevKey = String(data?.framesKey ?? "");

    const byId = new Map(prevFrames.map((f) => [f.id, f]));
    const nextFrames: BusinessContourFrame[] = sources.map((source) => {
        /**
         * 同一身份（同上游节点 + 同一张图）→ 原帧照旧：几何/状态/绑定全留，用户手改不被冲掉。
         * 换图会得到不同身份 → 走下面"新建空帧"，旧帧因为不在 nextFrames 里被丢弃 ——
         * 作废旧几何由身份规则自动完成，这里**没有任何特判**。
         */
        const kept = byId.get(frameIdOf(source));
        if (kept) return kept;
        return {
            id: frameIdOf(source),
            source,
            imageWidth: 0,
            imageHeight: 0,
            contours: [],
            status: "idle",
            bindSummary: null,
            alignSummary: null,
        };
    });

    const sameShape =
        nextKey === prevKey &&
        nextFrames.length === prevFrames.length &&
        nextFrames.every((f, i) => f === prevFrames[i]);

    if (sameShape) return { node, changed: false };

    return {
        node: withBusiness(node, {
            contour: {
                ...(data ?? {}),
                frames: nextFrames,
                framesKey: nextKey,
                // 选中的轮廓/帧若已消失，就地清掉（不留悬空 id）
                activeFrameId: nextFrames.some((f) => f.id === data?.activeFrameId) ? data?.activeFrameId ?? null : (nextFrames[0]?.id ?? null),
                activeId:
                    nextFrames.some((f) => ((f.contours ?? []) as ContourData[]).some((c) => c.id === data?.activeId))
                        ? data?.activeId ?? null
                        : null,
            } as BusinessContour,
        }),
        changed: true,
    };
}

/** 写某一帧的轮廓（可选带状态/绑定摘要；不动其它帧） */
export function withFrameContours(
    node: NodeModel,
    frameId: string,
    contours: ContourData[],
    patch?: Partial<Pick<BusinessContourFrame, "status" | "error" | "imageWidth" | "imageHeight" | "bindSummary" | "alignSummary">>,
): NodeModel {
    const data = businessOf(node)?.contour;
    const frames = framesOf(data).map((f) => (f.id === frameId ? { ...f, ...patch, contours } : f));
    return withBusiness(node, { contour: { ...(data ?? {}), frames } as BusinessContour });
}

/** 写某一帧的标量字段（状态/错误/尺寸等，不动轮廓） */
export function withFramePatch(node: NodeModel, frameId: string, patch: Partial<BusinessContourFrame>): NodeModel {
    const data = businessOf(node)?.contour;
    const frames = framesOf(data).map((f) => (f.id === frameId ? { ...f, ...patch } : f));
    return withBusiness(node, { contour: { ...(data ?? {}), frames } as BusinessContour });
}
/**
 * 帧的显示名 = **用户上传的文件名**（用户 2026-11-08：「名称就是用户上传文件名称」）。
 *
 * 后端附件路径形如 `attachments/<账号>/真皮 (5)_attr1_subject-7c9dfdce7507d67a.png`：
 *   末尾那串 `-<16位十六进制>` 是去重哈希（见 BusinessAttachment 注释），不是用户起的名，
 *   显示出来很脏，所以去掉；扩展名保留（用户要靠它区分 png / jpg）。
 *
 * 取不到路径 → 返回空串，由调用方退回"第 N 张图"（不猜文件名）。
 */
export function frameLabelOf(source: BusinessContourSource | null | undefined): string {
    /*
     * ★ 2026-11-16（语义定稿）：合成帧的标签用**类别名**。
     *   原来 path 为空 → 返回空串 → 调用方退回「未命名图」，
     *   于是"按核对表生成的环保板材矩形"显示成「未命名图」，
     *   用户完全看不出这张"图"不是照片、而是行数据生成的轮廓列表。
     */
    const synth = String(source?.synthetic?.category ?? "").trim();
    if (synth) return `${synth}（按行生成）`;
    const raw = String(source?.path ?? "").trim();
    if (!raw) return "";
    const file = raw.split("/").pop() ?? "";
    // 去掉 "-<16位hash>" 后再拼回扩展名：xxx-7c9dfdce7507d67a.png → xxx.png
    const stripped = file.replace(/-[0-9a-f]{16}(\.[A-Za-z0-9]+)?$/, "$1");
    return stripped || file;
}

/**
 * ★ 2026-11-16 口径定稿（用户）：**底图只是底图** —— 轮廓卡有没有底图，
 * 只由它的 **image 口连没连上图片** 决定，绝不从 rows 来源穿透去找。
 *
 * 为什么必须是单点判据（原来在三个地方各判一次，答案还不一致）：
 *   · 穿透会沿 dxf→review→sheet→(rows)→轮廓卡 找到**图纸文件**，
 *     给 4 张画布各建出一个 path=`….dxf`、轮廓 0 条的空壳帧（DB 实测）；
 *   · 于是"有没有底图"同时存在"没有"（image 口）和"有"（穿透）两个答案，
 *     「有底图就不该生成矩形」这条规则根本无法成立。
 *
 * @param sources 本节点的直接上游来源（flow/queries.sourcesOfNode 的产物）
 */
export function hasImageUnderlay(sources: readonly { sourceKind: string }[]): boolean {
    return sources.some((s) => s.sourceKind === "image");
}

/**
 * ★ 2026-11-24 某一帧**该配哪些行**（自动配对归属的唯一判定；extract.ts 调用）。
 *
 * 铁律二（数据自带归属身份）：行属于哪张图，就只配那张图的帧 —— 坐标系不同硬套必错。
 *   · 组的 imagePath（真身的底图路径）== 帧的 source.path → 归这一帧；
 *   · 组没有底图（DXF / 变换 / 表格自有行 / 真身没连到本卡 image 口）：
 *     **只有一帧**时没有歧义，照配；多帧时判不出来就如实不配（不跨图瞎配）。
 * 与旧口径（单表单图）逐位等价：单帧时组要么路径命中、要么无路径，都会配上。
 */
export function rowsOfFrame<R extends { rid: string }>(
    frame: Pick<BusinessContourFrame, "source">,
    frameCount: number,
    groups: readonly { imagePath: string; rows: readonly R[] }[],
): R[] {
    const path = String(frame.source?.path ?? "");
    const seen = new Set<string>();
    const out: R[] = [];
    for (const g of groups) {
        const mine = g.imagePath ? g.imagePath === path : frameCount === 1;
        if (!mine) continue;
        for (const r of g.rows) {
            if (seen.has(r.rid)) continue;
            seen.add(r.rid);
            out.push(r);
        }
    }
    return out;
}
