/**
 * 分组正文 —— 三态渲染（展开 / 折叠）
 *
 * ══════════ 展开态（原有，源码 L68931-68962）══════════
 *   div.group-node
 *     div.group-node-head[title="拖动分组"]      ← 可拖动 + 可改名
 *         span(icon) + input(组名) + i.drag-space + small(摘要)
 *     div.group-node-empty                       ← 「把卡片拖到这里」接收区
 *
 * ══════════ 折叠态（2026-11-21 新增，等价小云雀模块 860319 的 M()）══════════
 *   小云雀折叠后**不是一条窄条**，而是一张「预览拼贴卡」：
 *     · 最多 6 个成员缩略图，按瀑布流分 1~3 列
 *     · 空成员显示 GroupItemsIcon
 *     · 超过 6 个显示「+N」徽章
 *     · 底部一行「包含 N 项内容」+ 图标
 *     · 背景色用 `::before` 伪元素叠 30% 透明（不是直接改卡片底色）
 *
 *   我们的等价替换点：
 *     · 小云雀按媒体类型取缩略图；我们按业务角色取**角色图标 + 标题**
 *       （成员是核对表/用料表/轮廓…，没有可当缩略图的位图）
 *     · 瀑布流的 aspectRatio 恒定（业务卡没有真实图片比例）→ 退化成等高网格
 *     · 数据仍从 doc.childrenOf 取，不新建数据源
 */

import type { NodeBodyProps } from "./bodyRegistry";
import { useBodyDoc } from "./BodyContext";
import { groupBackgroundOf, groupDisplayOf, groupSummaryOf } from "../business/groupRules";
/* 业务角色判定与标签分别在自己的 owner 处（groupRules 不重复导出，避免第二份实现）*/
import { titleIconOf, titleLabelOf } from "../business/titleIcon";

const GROUP_ICON = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 256 256\" fill=\"currentColor\"><path d=\"M80,48a8,8,0,0,1-8,8H40V72a8,8,0,0,1-16,0V56A16,16,0,0,1,40,40H72A8,8,0,0,1,80,48ZM32,152a8,8,0,0,0,8-8V112a8,8,0,0,0-16,0v32A8,8,0,0,0,32,152Zm40,48H40V184a8,8,0,0,0-16,0v16a16,16,0,0,0,16,16H72a8,8,0,0,0,0-16Zm72,0H112a8,8,0,0,0,0,16h32a8,8,0,0,0,0-16Zm80-24a8,8,0,0,0-8,8v16H184a8,8,0,0,0,0,16h32a16,16,0,0,0,16-16V184A8,8,0,0,0,224,176Zm0-72a8,8,0,0,0-8,8v32a8,8,0,0,0,16,0V112A8,8,0,0,0,224,104Zm-8-64H184a8,8,0,0,0,0,16h32V72a8,8,0,0,0,16,0V56A16,16,0,0,0,216,40Zm-72,0H112a8,8,0,0,0,0,16h32a8,8,0,0,0,0-16Z\"/></svg>";

/**
 * 折叠卡里显示的最大成员数（等价小云雀 `children.slice(0, 6)`）。
 * 超过的部分折成「+N」徽章 —— 数字必须与 badge 一致，所以提成常量。
 */
const COLLAPSED_PREVIEW_MAX = 6;

/**
 * 折叠卡瀑布流的最大列数（等价小云雀 `Math.min(3, items.length)`）。
 * 我们的卡片没有图片比例，按成员数均分：1~2 → 1 列，3~4 → 2 列，5+ → 3 列。
 */
function collapsedColumns(count: number): number {
    if (count <= 2) return 1;
    if (count <= 4) return 2;
    return 3;
}



export function GroupNode({ node }: NodeBodyProps) {
    const doc = useBodyDoc();
    /** 只读画布不给改名（改名是**操作** → 权限 canEdit，不看缩放）*/
    const editable = doc.canEdit;
    const children = doc.childrenOf(node.id);

    /**
     * 摘要走规则层 groupSummaryOf（口径与计数都在 groupRules，卡片只消费）。
     * 标的 ux(l) 按媒体类型计数；我们的组成员是业务卡，所以按**业务角色**计数。
     */
    const summary = groupSummaryOf(children);

    /**
     * ★ 2026-11-21 折叠 + 背景色（用户要求，等价小云雀）。
     *
     * 关键：颜色从 GROUP_BACKGROUND_PALETTE 查（不是便签色板）。
     *   上一版误用 STICKY_COLORS（6 个浅色纸色），已按用户第二次决策改正。
     */
    const display = groupDisplayOf(node);
    const collapsed = display.collapsed === true;
    const bgColor = groupBackgroundOf(display);

    /* 折叠态的成员切片与溢出数（与徽章数字同源，避免两处各算一次）*/
    const previewMembers = collapsed ? children.slice(0, COLLAPSED_PREVIEW_MAX) : [];
    const overflow = collapsed ? Math.max(0, children.length - COLLAPSED_PREVIEW_MAX) : 0;
    const cols = collapsed ? collapsedColumns(previewMembers.length) : 1;

    return (
        <div
            className={["group-node", collapsed ? "group-node-collapsed" : ""].filter(Boolean).join(" ")}
            /*
             * 背景色走 CSS 变量（不是内联 background）：
             *   展开态由 .group-node 用它做底色；
             *   折叠态由 .group-node-collapsed::before 用它 + 30% 透明度叠色
             *   —— 这与小云雀两态的实现差异完全一致（实测：展开态在 surface 上，
             *      折叠态在 ::before 上）。
             */
            style={bgColor ? ({ "--group-bg": bgColor } as React.CSSProperties) : undefined}
            data-v-11564ed9=""
        >
            <div className="group-node-head" title="拖动分组" data-v-11564ed9="">
                <span dangerouslySetInnerHTML={{ __html: GROUP_ICON }} data-v-11564ed9="" />
                {/*
                 * 分组改名：受控值 = node.title，写入走 doc.updateNode（与其它卡同一惯例）。
                 * onPointerDown stopPropagation —— 头部整条是拖动把手，
                 * 不挡住就会"想改名字却把组拖走了"。
                 */}
                <input
                    className="group-title-input"
                    value={node.title ?? ""}
                    readOnly={!editable}
                    title="点击修改分组名称"
                    aria-label="分组名称"
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) => {
                        if (!editable) return;
                        const next = e.target.value;
                        doc.updateNode(node.id, (cur) => ({ ...cur, title: next }));
                    }}
                    data-v-11564ed9=""
                />
                <i className="group-head-drag-space" data-v-11564ed9="" />
                <small data-v-11564ed9="">{children.length} 张 · {summary}</small>
            </div>

            {collapsed ? (
                /* ══════════ 折叠态：预览拼贴（等价小云雀 M()）══════════ */
                <div className="group-collapsed-body" data-v-11564ed9="">
                    <div
                        className="group-collapsed-grid"
                        data-collapsed-columns={cols}
                        data-v-11564ed9=""
                    >
                        {previewMembers.length ? (
                            previewMembers.map((member) => {
                                /*
                                 * ★ 用户口径：「折叠里面图标用我们直接的，每个卡片标题都有一个图标」
                                 *   icon 走 titleIconOf（= BUSINESS_NODE_SPECS 的 menu.icon，
                                 *   与创建菜单/右键「连接 X」同一张，不另画一套）。
                                 *   没有图标的类型（junction 等）→ 显示标题首字，不留空块。
                                 */
                                const icon = titleIconOf(member.nodeType);
                                const label = titleLabelOf(member.nodeType) || member.title || "节点";
                                return (
                                    <div
                                        key={member.id}
                                        className="group-collapsed-tile"
                                        data-has-icon={icon ? "true" : undefined}
                                        title={member.title || label}
                                        data-v-11564ed9=""
                                    >
                                        {icon ? (
                                            <span
                                                className="group-collapsed-tile-icon"
                                                dangerouslySetInnerHTML={{ __html: icon }}
                                                aria-hidden="true"
                                                data-v-11564ed9=""
                                            />
                                        ) : (
                                            <span data-v-11564ed9="">{label.slice(0, 1)}</span>
                                        )}
                                    </div>
                                );
                            })
                        ) : (
                            /* 空组：显示组图标（等价小云雀的 GroupItemsIcon size 40）*/
                            <span
                                className="group-collapsed-empty"
                                dangerouslySetInnerHTML={{ __html: GROUP_ICON }}
                                data-v-11564ed9=""
                            />
                        )}
                        {overflow > 0 ? (
                            <span className="group-collapsed-overflow" data-v-11564ed9="">
                                +{overflow}
                            </span>
                        ) : null}
                    </div>
                    {/* 底部摘要行（等价小云雀 summaryRow「包含 N 项内容」）*/}
                    <div className="group-collapsed-summary" data-v-11564ed9="">
                        <span dangerouslySetInnerHTML={{ __html: GROUP_ICON }} data-v-11564ed9="" />
                        <span data-v-11564ed9="">包含 {children.length} 项内容</span>
                    </div>
                </div>
            ) : (
                <div className="group-node-empty" title="拖动分组" data-v-11564ed9="">
                    把卡片拖到这里
                </div>
            )}
        </div>
    );
}
