/**
 * scripts/lib/stampFingerprint.ts —— 测试专用：给图里排版卡的每份结果盖上「按现在的输入刚排完」的输入指纹。
 *
 * ★ GB-16 P4：结果没有输入指纹 = 改造前排的 = 过期（producer 不反写）。
 *   测试 fixture 里的结果都是老格式，要测反写的数值就先按 EditorStage.startNesting 同一套构造盖章：
 *   参数 / 皮张 = bucketParamsOf(本卡, 本桶)；送排零件 = 结果的 selectedRids（缺 = 整桶）中有几何的。
 *   老结果缺 selectedRids（= 当时整桶都排了）的补成整桶的行：现在的结果两样总是一起落库，producer 只按 selectedRids 取行。
 *   只用相对路径 import —— 不依赖 esbuild 的 @ 别名，.ts 与手写 .mjs 测试都能打包它。
 */
import { layoutModelOf } from "../../src/app/editor/business/flow/queries";
import { bucketParamsOf } from "../../src/app/editor/business/layout/params";
import { nestFingerprintOf } from "../../src/app/editor/business/layout/freshness";
import { businessOf, type BusinessLayoutResult } from "../../src/app/editor/business/types";
import type { NodeModel } from "../../src/app/editor/nodes/nodeModel";
import type { ConnectionModel } from "../../src/app/editor/nodes/demoConnections";

export function stampFingerprints(nodes: NodeModel[], connections: ConnectionModel[]): void {
    for (const node of nodes) {
        const layout = businessOf(node)?.layout;
        const results = layout?.results as Record<string, BusinessLayoutResult> | undefined;
        if (!layout || !results) continue;
        const model = layoutModelOf(nodes, connections, node.id);
        for (const [key, result] of Object.entries(results)) {
            const group = model.groups.find((g) => g.key === key);
            if (!group) continue;
            const { params, containers } = bucketParamsOf(layout, group);
            const sel = Array.isArray(result.selectedRids) ? new Set(result.selectedRids.map(String)) : null;
            const sentRids = group.parts.filter((p) => p.points && (!sel || sel.has(p.rid))).map((p) => p.rid);
            if (!sel) result.selectedRids = group.rows.map((r) => r.rid);
            result.inputFingerprint = nestFingerprintOf({ params, containers, group, sentRids });
        }
    }
}
