/**
 * 节点类型：多维表格（首个 manifest 示例）
 * 只声明"能力"：端口/手柄/菜单/状态类；正文仍由 bodyRegistry 提供。
 * 新增节点类型时照此文件写一份并注册即可。
 */
import { registerKind } from "../nodes/kindRegistry";

registerKind({
    kind: "table",
    resizeAllowed: true,
    handlesPorts: false,
    lodPlaceholder: () => "",
    flags: () => ({}),
});
