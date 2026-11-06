/**
 * 端口类型兼容性 —— 逐条照抄标的 `shared/canvasPortCompatibility.ts`。
 *
 * 【为什么必须有这一层】连线合法性**只应该有一个判据**。
 * 以前本项目连线不校验类型，于是「DXF 输出 artifact → 核对表输入 table」这种
 * **永远读不到数据**的连线也能连上，等于把错误留到运行期才暴露。
 *
 * 【原文口径】`canvasPortCompatibility(source, target)` → `{ ok, coercion, reason? }`
 * 规则（顺序即优先级）：
 *   1 同类型                              → ok，none
 *   2 target 是 artifact（source 非 event） → ok，artifact（artifact 只能做接收端！）
 *   3 target 是 file / file[]（source 是 media/file） → ok，file / wrap|flatten
 *   4 target 是 json 且 source 是 table    → ok，none
 *   5 去掉 [] 后基类型相同 → ok，wrap（单→数组）/ flatten（数组→单，仅 target.multiple）
 *   6 其它 → 不兼容
 */
import type { CanvasPortDef } from "./canvasNodeRegistry";

export type PortCompatibility = {
    ok: boolean;
    coercion: "none" | "wrap" | "flatten" | "artifact" | "file" | null;
    reason?: string;
};

function arrayBase(type: string): string {
    return type.endsWith("[]") ? type.slice(0, -2) : type;
}

function isArrayType(type: string): boolean {
    return type.endsWith("[]");
}

/** 纯函数：给一个源端口和一个目标端口，判断能不能连（与标的一致） */
export function portCompatibility(source: CanvasPortDef, target: CanvasPortDef): PortCompatibility {
    if (source.type === target.type) return { ok: true, coercion: "none" };

    // artifact 是「万能接收端」——注意只在 **target** 方向有效，不能靠它从源端乱发
    if (target.type === "artifact") {
        return source.type === "event"
            ? { ok: false, coercion: null, reason: "事件端口不能作为数据制品连接" }
            : { ok: true, coercion: "artifact" };
    }

    if (target.type === "file" && (source.type.startsWith("media.") || source.type === "file")) {
        return isArrayType(source.type) ? { ok: false, coercion: null, reason: "多值不能连接到单值 file" } : { ok: true, coercion: "file" };
    }
    if (target.type === "file[]" && (source.type.startsWith("media.") || source.type === "file" || source.type === "file[]")) {
        return { ok: true, coercion: isArrayType(source.type) ? "file" : "wrap" };
    }
    if (target.type === "json" && source.type === "table") {
        return { ok: true, coercion: "none" };
    }

    const sourceBase = arrayBase(source.type);
    const targetBase = arrayBase(target.type);
    if (sourceBase === targetBase) {
        if (!isArrayType(source.type) && isArrayType(target.type)) return { ok: true, coercion: "wrap" };
        if (isArrayType(source.type) && !isArrayType(target.type)) {
            return target.multiple ? { ok: true, coercion: "flatten" } : { ok: false, coercion: null, reason: "多值输出不能连接到单值输入" };
        }
    }
    return { ok: false, coercion: null, reason: `${source.type} 不能连接到 ${target.type}` };
}

/** 便捷判断 */
export function canConnectPorts(source: CanvasPortDef, target: CanvasPortDef): boolean {
    return portCompatibility(source, target).ok;
}
