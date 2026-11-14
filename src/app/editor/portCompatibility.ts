/**
 * 端口类型兼容性 —— 判据照标的 `shared/canvasPortCompatibility.ts`，但**去掉了 coercion**。
 *
 * 【为什么必须有这一层】连线合法性**只应该有一个判据**。
 * 以前本项目连线不校验类型，于是「DXF 输出 artifact → 核对表输入 table」这种
 * **永远读不到数据**的连线也能连上，等于把错误留到运行期才暴露。
 *
 * 【★2026-11-14 用户裁定：删掉 coercion（原样保留 ok/reason）】
 *   标的的类型里有 `coercion: none|wrap|flatten|artifact|file`，表示
 *   "多值连单值口时帮你摊平、单值连多值口时帮你包一层"。
 *   但我们移植时**只搬了判定，没搬执行**：全项目搜 `.coercion` 只有这里在写、
 *   没有任何地方读（契约检查脚本 S22 实测确认）。
 *   → 纸面规则比没有规则更危险：看代码会以为"系统会自动处理形态转换"，
 *     实际数据原样流过去，形态不符时静默出错。
 *   所以删掉声明。**将来真需要转换时再加回来，且必须同时有执行方和断言。**
 *
 * 规则（顺序即优先级）：
 *   1 同类型                              → ok
 *   2 target 是 artifact（source 非 event） → ok（artifact 只能做接收端！）
 *   3 target 是 file / file[]（source 是 media/file） → ok
 *   4 target 是 json 且 source 是 table    → ok
 *   5 去掉 [] 后基类型相同                  → ok（是否真能承载由下游按 sourceKind 决定）
 *   6 其它 → 不兼容
 */
import type { CanvasPortDef } from "./canvasNodeRegistry";

export type PortCompatibility = {
    ok: boolean;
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
    if (source.type === target.type) return { ok: true };

    // artifact 是「万能接收端」——注意只在 **target** 方向有效，不能靠它从源端乱发
    if (target.type === "artifact") {
        return source.type === "event"
            ? { ok: false, reason: "事件端口不能作为数据制品连接" }
            : { ok: true };
    }

    if (target.type === "file" && (source.type.startsWith("media.") || source.type === "file")) {
        return isArrayType(source.type)
            ? { ok: false, reason: "多值不能连接到单值 file" }
            : { ok: true };
    }
    if (target.type === "file[]" && (source.type.startsWith("media.") || source.type === "file" || source.type === "file[]")) {
        return { ok: true };
    }
    if (target.type === "json" && source.type === "table") {
        return { ok: true };
    }

    const sourceBase = arrayBase(source.type);
    const targetBase = arrayBase(target.type);
    if (sourceBase === targetBase) {
        if (!isArrayType(source.type) && isArrayType(target.type)) return { ok: true };
        if (isArrayType(source.type) && !isArrayType(target.type)) {
            return target.multiple ? { ok: true } : { ok: false, reason: "多值输出不能连接到单值输入" };
        }
    }
    return { ok: false, reason: `${source.type} 不能连接到 ${target.type}` };
}

/** 便捷判断 */
export function canConnectPorts(source: CanvasPortDef, target: CanvasPortDef): boolean {
    return portCompatibility(source, target).ok;
}
