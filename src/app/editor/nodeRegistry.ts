/**
 * 节点规范化 `Ak` + 类型推导 `QS` —— 逐行对应反编译源码。
 *
 * 【Ak】L30276-30299（24 行，括号配平完整读）
 *   if (!n.nodeType) { n.nodeType = QS(n); }
 *   const r = ud.get(n.nodeType);
 *   if (!n.nodeVersion) n.nodeVersion = r?.version || 1;
 *   if (!n.stateVersion) n.stateVersion = r?.stateVersion || 1;
 *   if (r?.owner.kind === "plugin" && !n.nodeSnapshot) n.nodeSnapshot = eP(r);
 *   if (r && lX(n, r)) { … }        // 仅 plugin 类型的状态迁移
 *
 * 【ud 注册表】`ud = nX(new aX)`（L30194），`nX` 把内置描述符数组 `tX` 全部 register（owner.kind="builtin"）。
 *   实测内置类型的 version / stateVersion **全部为 1**：
 *     builtin.prompt L29767、builtin.sticky L29897、builtin.group L29750、builtin.junction L30021、
 *     builtin.llm L29400、builtin.table L29444、builtin.image-compare L29660、
 *     builtin.image-generator L29225、builtin.image-asset L29133、builtin.mosaic L29684 —— 均 version=1 stateVersion=1
 *   → 内置节点 nodeVersion/stateVersion 恒为 1，`lX` 对内置恒返回 false（它只处理 plugin owner），
 *     所以内置节点规范化只剩"补 nodeType / 版本号"。
 *
 * 【QS】L30060-30115（56 行）推导规则，按顺序短路：
 *   nodeType 已是 builtin.* → 原样
 *   kind=group→builtin.group；mosaic→builtin.mosaic；prompt→builtin.prompt；sticky→builtin.sticky
 *   kind=junction 或 hub.kind=junction → builtin.junction
 *   kind=llm 或 appId=llm.text-generate / canvas.llm → builtin.llm
 *   kind=table → builtin.table；image-compare → builtin.image-compare
 *   kind=generator 或 appId 以 canvas.generate. 开头：
 *        appId=canvas.generate.audio → builtin.audio-generator
 *        appId=canvas.generate.video 或 params.mode ∈ {t2v,i2v,v2v,ia2v} → builtin.video-generator
 *        否则 → builtin.image-generator
 *   result/inputs[0] 的 kind：video→builtin.video-asset；audio→builtin.audio-asset；file→builtin.file-asset
 *   兜底 → builtin.image-asset
 */
import type { NodeModel } from "./nodes/nodeModel";

/** 与 QS 完全一致的推导（顺序敏感，不能调换） */
export function deriveNodeType(n: Pick<NodeModel, "kind" | "nodeType" | "appId" | "hub" | "params"> & { result?: { kind?: string } | null; inputs?: { kind?: string }[] }): string {
    if (n.nodeType && n.nodeType.startsWith("builtin.")) return n.nodeType;

    if (n.kind === "group") return "builtin.group";
    if (n.kind === "mosaic") return "builtin.mosaic";
    if (n.kind === "prompt") return "builtin.prompt";
    if (n.kind === "sticky") return "builtin.sticky";
    if (n.kind === "junction" || n.hub?.kind === "junction") return "builtin.junction";
    if (n.kind === "llm" || n.appId === "llm.text-generate" || n.appId === "canvas.llm") return "builtin.llm";
    if (n.kind === "table") return "builtin.table";
    if (n.kind === "image-compare") return "builtin.image-compare";

    const appId = n.appId;
    if (n.kind === "generator" || (appId && appId.startsWith("canvas.generate."))) {
        if (appId === "canvas.generate.audio") return "builtin.audio-generator";
        const mode = (n.params as { mode?: string } | undefined)?.mode;
        if (appId === "canvas.generate.video" || (mode && ["t2v", "i2v", "v2v", "ia2v"].includes(mode))) {
            return "builtin.video-generator";
        }
        return "builtin.image-generator";
    }

    const a = n.result || n.inputs?.[0];
    if (a?.kind === "video") return "builtin.video-asset";
    if (a?.kind === "audio") return "builtin.audio-asset";
    if (a?.kind === "file") return "builtin.file-asset";
    return "builtin.image-asset";
}

/**
 * 内置类型的 version / stateVersion（来自 tX 注册表，全部为 1，行号见文件头）。
 * 只覆盖我们创建用到的类型；其它类型缺省同样按 1（源码 `r?.version || 1`）。
 */
const BUILTIN_VERSIONS: Record<string, { version: number; stateVersion: number }> = {
    "builtin.prompt": { version: 1, stateVersion: 1 },
    "builtin.sticky": { version: 1, stateVersion: 1 },
    "builtin.group": { version: 1, stateVersion: 1 },
    "builtin.junction": { version: 1, stateVersion: 1 },
    "builtin.llm": { version: 1, stateVersion: 1 },
    "builtin.table": { version: 1, stateVersion: 1 },
    "builtin.image-compare": { version: 1, stateVersion: 1 },
    "builtin.image-generator": { version: 1, stateVersion: 1 },
    "builtin.image-asset": { version: 1, stateVersion: 1 },
    "builtin.mosaic": { version: 1, stateVersion: 1 },
};

/** 等价 Ak：补 nodeType / nodeVersion / stateVersion（plugin 分支不适用，见文件头） */
export function normalizeNode(n: NodeModel): NodeModel {
    const nodeType = n.nodeType && n.nodeType.startsWith("builtin.") ? n.nodeType : deriveNodeType(n);
    const desc = BUILTIN_VERSIONS[nodeType];
    return {
        ...n,
        nodeType,
        nodeVersion: n.nodeVersion ?? desc?.version ?? 1,
        stateVersion: n.stateVersion ?? desc?.stateVersion ?? 1,
    };
}
