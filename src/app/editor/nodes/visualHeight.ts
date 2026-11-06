/**
 * 视觉高度 `rn(t)` —— 逐行对应反编译源码 **L46252–46291 整块**（本轮重读，修正旧版自造结构）。
 *
 * 【源码原文（11 个分支，顺序不可变）】
 *   1  if (kind === "junction") return 42;
 *   2  if (Gi(t)) return Math.max(360, t.h);                        // color-restore  L52713
 *   3  if (pa(t)) return t.h;                                       // director-3d    L29051
 *   4  if (kind === "llm") {
 *        if (protocolParams?.llmManualSize === true) return t.h;    // 写于 a6 L46866
 *        return Ro.value[t.id] || t.h;                              // Ro = ResizeObserver 实测表 L40343
 *      }
 *   5  if (Ii(t) || protocolParams?.mediaFrameLocked === true) return t.h;
 *   6  if (isMidjourney(t)) {
 *        if (protocolParams?.generationManualSize === true || yl.has(t.id)) return t.h;
 *        return Fa(t, "mjTaskId") ? 670 : 470;
 *      }
 *   7  if (Nt(t) || (t.kind && t.kind !== "image" && !Nt(t))) return t.h;
 *   8  const e = Un(t);
 *   9  if (protocolParams?.mediaManualSize === true) return t.h;
 *   10 if ((e?.kind === "image" && e.w && e.h) || (e != null && e.w && e.h)) return Pl(t.w, e.w, e.h);
 *   11 return t.h;
 *
 * 【本轮修正的三处自造结构】
 *   · 旧版在函数开头加了「统一 manual 检查」(`manual?.llm || table || generation || media`) ——
 *     源码 **没有** 这个开头检查：manualSize 分散在分支 4/6/9 内，且读的是 `params.protocolParams.*ManualSize`。
 *     证据：`tableManualSize` 由 a6（L46875）写入，但 rn 里**从不读它** → 表格手动缩放不钳高度；
 *     旧版那个统一检查会让 table/generator 行为与源码不一致。
 *   · 旧版 llm 分支写 `return node.h` 并注释「Ro 未生效，原因未定位」——本轮已定位并推翻：
 *     `.llm-node` 的 CSS 规则 3 `height:auto` 覆盖规则 1 `height:100%`（内容撑高，不被 article 钳制），
 *     所以 `i_`(L46444) 量到的 offsetHeight 就是内容自然高；只有
 *     `.node.kind-llm.manual-size .llm-node` 才 `height:100%;overflow:hidden`（manual-size 由 llmManualSize 决定）。
 *     → llm 分支接 measured（与源码同语义）。
 *   · 数据口径统一到 `params.protocolParams`（真实文档 llm 卡就是这样存的，见 60-文档）；
 *     不再读我们自造的 `node.manual.*` 字段。
 *
 * 【单一口径】手动尺寸标志的唯一来源 = `params.protocolParams.{llm|generation|media}ManualSize`
 *   （a6 L46847 写、Mg L46430 清；yl 集合只是 generationManualSize 的内存镜像，不另建状态）。
 */
import { Pl } from "../resize";
import { isMidjourney, protocolParamString, Un } from "../connectionGeometry";
import type { NodeModel } from "./nodeModel";

export type VisualHeightInput = Pick<NodeModel, "kind" | "nodeType" | "w" | "h" | "params" | "appId"> & {
    mediaSize?: { w: number; h: number };
};

/** 取 protocolParams（源码 t.params.protocolParams?.X） */
function ppOf(node: VisualHeightInput): Record<string, unknown> {
    return ((node.params as { protocolParams?: Record<string, unknown> } | undefined)?.protocolParams || {}) as Record<string, unknown>;
}

/**
 * @param node     卡片数据
 * @param measured llm 卡正文的实测高（源码 Ro.value[t.id]；未测量到传 null）
 */
export function visualHeightOf(node: VisualHeightInput, measured: number | null): number {
    const pp = ppOf(node);

    // 1 junction
    if (node.kind === "junction") return 42;

    // 2 color-restore（Gi）：至少 360
    if (node.nodeType === "builtin.color-restore") return Math.max(360, node.h);

    // 3 director-3d（pa）
    if (node.nodeType === "builtin.director-3d") return node.h;

    // 4 llm：llmManualSize 用模型高，否则用实测高（Ro），实测没有再退模型高
    if (node.kind === "llm") {
        if (pp.llmManualSize === true) return node.h;
        return measured || node.h;
    }

    // 5 image-compare（Ii）或媒体框已锁定尺寸
    if (node.kind === "image-compare" || node.nodeType === "builtin.image-compare") return node.h;
    if (pp.mediaFrameLocked === true) return node.h;

    // 6 Midjourney：必须在「生成类返回 h」之前（MJ 卡 kind=generator 也会被 Nt 命中）
    //    yl（L40357）与 generationManualSize 由 a6 同时写、Mg 同时清 → 读持久化的 protocolParams 即等价
    if (isMidjourney(node as never)) {
        if (pp.generationManualSize === true) return node.h;
        return protocolParamString({ params: node.params } as never, "mjTaskId", "") ? 670 : 470;
    }

    // 7 生成类（Nt）与非 image 的其它 kind：模型高度
    if (node.kind === "generator" || (node.kind && node.kind !== "image")) return node.h;

    // 8 Un(t) L56504（共享 owner）：算比例用的媒体。
    //    注：分支 7 已排除 generator/junction/director，故此处 Un 内部四个特判全不成立，Un(t) ≡ zi(t)；
    //    仍调 Un 以保留源码语义（防止将来分支顺序变动时静默走偏）。
    const media = Un(node as never) as { w?: number; h?: number } | null;

    // 9 mediaManualSize：手动改过媒体卡尺寸 → 不再按比例（a6 L46859 写，条件 !Nt && zi 是媒体）
    if (pp.mediaManualSize === true) return node.h;

    // 10 image：媒体有原始宽高 → Pl 按比例推高（L46287）
    if (media && media.w && media.h) return Pl(node.w, media.w, media.h);

    // 11
    return node.h;
}
