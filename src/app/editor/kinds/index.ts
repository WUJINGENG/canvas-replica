/**
 * 节点类型注册入口 —— 新增节点类型只需在 KINDS 里加一项（或拆到 kinds/<name>.ts 后在此 import）。
 * 调用一次 registerAllKinds() 即可（由入口/编辑器挂载时调用）。
 *
 * 现状说明：这些 manifest 只声明"能力"，正文仍由 bodyRegistry 提供；
 * 未声明的字段 = 不启用该能力（不写默认值，避免"猜测"）。
 */
import { registerKind } from "../nodes/kindRegistry";
// 表格 manifest（独立文件，import 即注册）
import "./table";

const BASIC_KINDS = [
    "llm",
    "group",
    "image",
    "video",
    "audio",
    "sticky",
    "prompt",
    "generator",
    "asset",
    "image-compare",
    "mosaic",
    "color-restore",
    /**
     * 设置面板卡（本项目新增，2026-11-06）。
     * 与其它 kind 一样按 kind 注册能力；正文不在这里注册 ——
     * panel 卡的正文按 **nodeType** 注册（同一种卡在不同业务节点内容完全不同），
     * 由 business/register.ts 的 registerBusinessNodes 统一登记。
     */
    "panel",
] as const;

export function registerAllKinds(): void {
    // 表格已有独立 manifest（kinds/table.ts）
    for (const kind of BASIC_KINDS) {
        registerKind({
            kind,
            resizeAllowed: true,
            handlesPorts: kind === "asset",
        });
    }
    // junction（转接点）：无手柄（源码 l.kind !== "junction"）
    registerKind({ kind: "junction", resizeAllowed: false });
}
