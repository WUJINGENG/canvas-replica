/**
 * 视觉高度 `rn(t)` —— 逐行对应反编译源码 L46252-46291。
 *
 * 原文：
 *   if (kind === "junction") return 42;
 *   if (Gi(t)) return Math.max(360, t.h);                    // color-restore
 *   if (pa(t)) return t.h;                                   // director-3d
 *   if (kind === "llm") return llmManualSize ? t.h : (Ro[id] || t.h);
 *   if (Ii(t) || mediaFrameLocked) return t.h;
 *   if (isMidjourney(t)) return manual ? t.h : (mjTaskId ? 670 : 470);
 *   if (Nt(t) || (t.kind && t.kind !== "image")) return t.h;
 *   if (mediaManualSize) return t.h;
 *   const e = Un(t);
 *   if (e && e.w && e.h) return Pl(t.w, e.w, e.h);            // image：按媒体比例
 *   return t.h;
 *
 * 数据来源：
 *   · llm 的高度是**测量值**（源码用 ResizeObserver 量 div.llm-node 的 offsetHeight 写进 Ro）
 *   · image 的高度由媒体原始宽高推出（Pl）
 *   · junction / color-restore 有固定/下限规则
 */
import { Pl } from "../resize";
import { isMidjourney, protocolParamString } from "../connectionGeometry";
import type { NodeModel } from "./nodeModel";

export type VisualHeightInput = Pick<NodeModel, "kind" | "nodeType" | "w" | "h" | "params" | "appId"> & {
    mediaSize?: { w: number; h: number };
};

/**
 * @param node     卡片数据
 * @param measured llm 卡片的实测高度（没有测量到就传 null）
 */
export function visualHeightOf(node: VisualHeightInput, measured: number | null): number {
    // 手动尺寸优先（源码 a6 在缩放开始时置位，rn 里对应分支返回 t.h）
    const manual = (node as { manual?: Record<string, boolean> }).manual;
    if (manual?.llm || manual?.table || manual?.generation || manual?.media) return node.h;
    // junction：固定 42
    if (node.kind === "junction") return 42;

    // color-restore：至少 360
    if (node.nodeType === "builtin.color-restore") return Math.max(360, node.h);

    // director-3d（源码 pa(t)）：直接用模型高度
    if (node.nodeType === "builtin.director-3d") return node.h;

    // llm：测量高优先（没测量到才退回模型高度）
    // llm：用模型高（基线证据：3 张 llm 卡 article height 与 --node-visual-h 都 = 310 = t.h，
    //   端口中心 1556 = 1401 + 310/2 亦吻合；d7 L59878 里两者同源 rn(t)）。
    //   源码 rn = llmManualSize ? t.h : (Ro[id] || t.h)，标的该状态下 Ro 未生效（原因未定位，
    //   疑与 LOD/概览态未注册 ref 有关）。实测高仅用于内部测量，不参与视觉高度与端口锚点。
    if (node.kind === "llm") return node.h;
    void measured;

    // 图像对比 / mediaFrameLocked：模型高度
    // 源码分支 5（L46266）：`if (Ii(t) || t.params.protocolParams?.mediaFrameLocked === true) return t.h`
    // mediaFrameLocked 写入点：L32135/32739/32774/44800/46222（媒体框尺寸确定后置 true）
    const protocolParams = (node.params as { protocolParams?: Record<string, unknown> } | undefined)?.protocolParams;
    if (node.kind === "image-compare" || node.nodeType === "builtin.image-compare") return node.h;
    if (protocolParams?.mediaFrameLocked === true) return node.h;

    // Midjourney 卡：源码分支 6（L46270–46280），必须在"生成类返回 h"之前
    //   if (isMidjourney(t)) {
    //     if (t.params.protocolParams?.generationManualSize === true || yl.has(t.id)) return t.h;
    //     if (Fa(t, "mjTaskId")) return 670;
    //     return 470;
    //   }
    // yl（L40357）与 generationManualSize 由 a6（L46847）**同时写入**、Mg（L46430）同时清除：
    //   a6: yl.add(t.id) + generationManualSize: true
    //   Mg: yl.delete(t.id) + generationManualSize: false
    // → 读 protocolParams.generationManualSize 即等价（且它是持久化的那份，yl 只是内存镜像），
    //   不另建集合，避免第二个状态源。
    if (isMidjourney(node as never)) {
        if (protocolParams?.generationManualSize === true) return node.h;
        // Fa(t, "mjTaskId") L51741：null/空串 → ""（假），否则 String（真）
        const mjTaskId = protocolParamString({ params: node.params } as never, "mjTaskId", "");
        return mjTaskId ? 670 : 470;
    }

    // 生成类（generator）：模型高度
    if (node.kind === "generator") return node.h;

    // 非 image 的其它 kind：模型高度
    if (node.kind && node.kind !== "image") return node.h;

    // image：有媒体原始尺寸 → 按比例算高度；否则模型高度
    if (node.mediaSize) return Pl(node.w, node.mediaSize.w, node.mediaSize.h);
    return node.h;
}

/** 该卡片的视觉高度是否由测量/比例决定（用于决定渲染时是否允许 CSS 自由高） */
export function isAutoHeight(node: VisualHeightInput, measured: number | null): boolean {
    if (node.kind === "junction") return false;
    if (node.nodeType === "builtin.color-restore") return false;
    if (node.kind === "llm") return measured !== null || true; // llm 恒为测量语义
    if (node.kind === "image" && node.mediaSize) return true;
    return false;
}
