/**
 * SelectionMenu —— **选中卡片后右键**弹出的菜单
 *
 * ══════════ 与「创建面板」的区别（用户 2026-11-17 纠正过的关键点）══════════
 *   我们原来：选中卡右键 → 打开的是**创建面板**（业务流程 / 分组 / 便签），
 *     只是套了个 `selection-arrange-menu` 样式类 —— 等于"右键跳去新建卡片"。
 *
 *   标的（app-deobfuscated.js L74347-74460）是**另一个菜单**，内容随选中节点变化：
 *     L74371  <b>已选择 N 个节点</b>                       ← 标题，恒显示
 *     L74372  分组（a4.value）                            → i4
 *     L74381  替换文件 / 加入资产库 / 批量下载 / 合并图片  ← 按谓词
 *     L74417  整理连接节点 / 一键整理                       ← 恒显示 → I4
 *     L74425  加入模板库                                   ← 恒显示 → $5
 *     L74433  连接生成卡片（单选）                          → Ki("generator")
 *     L74442  连接 Agent 节点（单选）                       → Ki("llm")
 *     L74451  连接 {各插件}（单选）                         → _4(type)
 *
 *   **"菜单内容由选中节点的定义决定"** 就是它和创建面板的本质区别。
 *
 * ══════════ 本版保留什么 ══════════
 *   只保留当前业务有实现的三类，其余不显示（避免"有按钮点了没反应"）：
 *     1. 已选择 N 个节点        标题
 *     2. 分组                   ≥2 张同类业务卡时可点
 *     3. 整理连接节点 / 一键整理  恒可点（文案随选中数变化，照 L74423）
 *     4. 连接 {下游节点}         单选时，按该节点的下游规则动态生成
 *
 *   第 4 项就是用户说的「下游节点」，由 `downstreamOptionsOf` 派生；
 *   规则只在 `businessFlow.allowedDownstreamOf` 一处，这里不写第二张表。
 *
 * ══════════ 样式 ══════════
 *   **完全复用创建面板那一套**（`quick-create-panel contextual` + `quick-menu-section`），
 *   不新增任何 CSS —— 两者视觉语言本来就该一致（同一个位置、同一种按钮）。
 */

import type { DownstreamOption } from "./business/downstreamOptions";
import { QUICK_MENU_ICONS } from "./quickMenuIcons";

export type SelectionMenuProps = {
    /** 当前选中数量（标题与文案用） */
    count: number;
    /** 是否可以分组（≥2 张同类业务卡） */
    canGroup: boolean;
    /** 单选时的下游节点选项；多选/无下游 → 空数组 */
    downstream: readonly DownstreamOption[];
    /** 面板定位（舞台局部坐标） */
    pos: { x: number; y: number } | null;
    onGroup: () => void;
    onOrganize: () => void;
    /** 建下游卡并自动连线 */
    onConnectDownstream: (type: string) => void;
};

export function SelectionMenu({
    count,
    canGroup,
    downstream,
    pos,
    onGroup,
    onOrganize,
    onConnectDownstream,
}: SelectionMenuProps) {
    const style = pos ? { left: `${pos.x}px`, top: `${pos.y}px`, bottom: "auto" as const } : undefined;
    return (
        <section
            className="quick-create-panel contextual selection-context-menu"
            style={style}
            // 源码 L74340-74345：面板上 pointerdown / contextmenu 都要 stop
            onPointerDown={(e) => e.stopPropagation()}
            onContextMenu={(e) => {
                e.stopPropagation();
                e.preventDefault();
            }}
            data-v-11564ed9=""
        >
            <div className="quick-menu-section" data-v-11564ed9="">
                {/* L74371：标题恒显示 */}
                <b data-v-11564ed9="">已选择 {count} 个节点</b>

                {/* L74372：「分组」只在能分组时出现 */}
                {canGroup ? (
                    <button type="button" title="把选中的同类业务卡打成一个分组" onClick={onGroup} data-v-11564ed9="">
                        <span dangerouslySetInnerHTML={{ __html: QUICK_MENU_ICONS.GROUP }} data-v-11564ed9="" />
                        <em data-v-11564ed9="">分组</em>
                    </button>
                ) : null}

                {/*
                 * L74417-74423：整理按钮**恒显示**，文案随选中数变化（照抄原文）
                 *   单选 → 「整理连接节点」；多选 → 「一键整理」
                 */}
                <button
                    type="button"
                    title={count === 1 ? "整理这个节点与它连线的节点" : "一键整理选中的节点"}
                    onClick={onOrganize}
                    data-v-11564ed9=""
                >
                    <span dangerouslySetInnerHTML={{ __html: QUICK_MENU_ICONS.ARRANGE }} data-v-11564ed9="" />
                    <em data-v-11564ed9="">{count === 1 ? "整理连接节点" : "一键整理"}</em>
                </button>

                {/*
                 * 下游节点（本项目等价能力，对应标的 L74433/L74442/L74451 那几条）
                 * 只有单选时出现 —— 照标的 `Ve.value.length === 1` 的条件。
                 */}
                {downstream.map((opt) => (
                    <button
                        key={opt.type}
                        type="button"
                        title={`新建「${opt.label}」并自动连线`}
                        onClick={() => onConnectDownstream(opt.type)}
                        data-v-11564ed9=""
                    >
                        <span dangerouslySetInnerHTML={{ __html: opt.icon }} data-v-11564ed9="" />
                        <em data-v-11564ed9="">连接 {opt.label}</em>
                    </button>
                ))}
            </div>
        </section>
    );
}
