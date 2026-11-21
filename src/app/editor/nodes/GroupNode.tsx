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

import { visualHeightOf } from "./visualHeight";
import { collapsedPreviewLayout } from "../business/groupCollapsedPreview";
import { useMemo } from "react";
import type { NodeBodyProps } from "./bodyRegistry";
import { useBodyDoc } from "./BodyContext";
import { groupBackgroundOf, groupDisplayOf, groupSummaryOf } from "../business/groupRules";
/* 业务角色判定与标签分别在自己的 owner 处（groupRules 不重复导出，避免第二份实现）*/
import { titleIconOf, titleLabelOf } from "../business/titleIcon";

const GROUP_ICON = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 256 256\" fill=\"currentColor\"><path d=\"M80,48a8,8,0,0,1-8,8H40V72a8,8,0,0,1-16,0V56A16,16,0,0,1,40,40H72A8,8,0,0,1,80,48ZM32,152a8,8,0,0,0,8-8V112a8,8,0,0,0-16,0v32A8,8,0,0,0,32,152Zm40,48H40V184a8,8,0,0,0-16,0v16a16,16,0,0,0,16,16H72a8,8,0,0,0,0-16Zm72,0H112a8,8,0,0,0,0,16h32a8,8,0,0,0,0-16Zm80-24a8,8,0,0,0-8,8v16H184a8,8,0,0,0,0,16h32a16,16,0,0,0,16-16V184A8,8,0,0,0,224,176Zm0-72a8,8,0,0,0-8,8v32a8,8,0,0,0,16,0V112A8,8,0,0,0,224,104Zm-8-64H184a8,8,0,0,0,0,16h32V72a8,8,0,0,0,16,0V56A16,16,0,0,0,216,40Zm-72,0H112a8,8,0,0,0,0,16h32a8,8,0,0,0,0-16Z\"/></svg>";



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

    /*
     * 折叠态的瀑布流布局（等价小云雀 M()，模块 860319）。
     *
     * ★ 算法不在组件里 —— 全部在 business/groupCollapsedPreview.ts（纯函数 + 断言）。
     *   组件只做两件事：把成员数据喂进去、把结果画出来。
     *   iconOf 注入的原因：图标属于业务节点定义（titleIconOf），
     *   布局算法不该反过来依赖它，所以做成回调。
     */
    const preview = useMemo(
        () =>
            collapsed
                ? collapsedPreviewLayout(
                      children.map((m) => ({
                          id: m.id,
                          w: m.w,
                          h: visualHeightOf(m, null),
                          label: titleLabelOf(m.nodeType) || m.title || "节点",
                      })),
                      node.w,
                      children.length,
                      /* iconOf：按成员 id 取它自己的卡片图标 */
                      (id) => {
                          const m = children.find((c) => c.id === id);
                          return m ? titleIconOf(m.nodeType) : "";
                      },
                  )
                : { columns: [], hiddenCount: 0 },
        [collapsed, children, node.w],
    );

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
                /*
                 * ══════════ 折叠态：瀑布流预览（等价小云雀 M()，模块 860319）══════════
                 *
                 * ★ 我上一版用「按成员数定列 + CSS grid 等高格子」，用户指出
                 *   「图标实现逻辑肯定与你写的不一样」—— 对。小云雀是：
                 *   ① 列数按**组宽**算（round(w/160)，夹 1~3）
                 *   ② 每个块按**卡片宽高比**算权重（1/比例）
                 *   ③ 逐个塞进**当前最矮**的列
                 *   ④ 列内权重**归一化到 100**，渲染时当 flexGrow
                 *   结果是**不等高瀑布流**，不是等高网格。
                 *   算法在 business/groupCollapsedPreview.ts（纯函数 + 断言）。
                 */
                <div className="group-collapsed-body" data-v-11564ed9="">
                    <div
                        className="group-collapsed-grid"
                        data-collapsed-columns={preview.columns.length}
                        data-v-11564ed9=""
                    >
                        {preview.columns.length ? (
                            preview.columns.map((col, ci) => (
                                <div key={ci} className="group-collapsed-col" data-v-11564ed9="">
                                    {col.map((item) => (
                                        <div
                                            key={item.id}
                                            className="group-collapsed-tile"
                                            data-has-icon={item.icon ? "true" : undefined}
                                            title={item.label}
                                            /* 高度按权重伸缩（小云雀同款 flexGrow 机制）*/
                                            style={{ flexGrow: item.heightWeight }}
                                            data-v-11564ed9=""
                                        >
                                            {item.icon ? (
                                                <span
                                                    className="group-collapsed-tile-icon"
                                                    dangerouslySetInnerHTML={{ __html: item.icon }}
                                                    aria-hidden="true"
                                                    data-v-11564ed9=""
                                                />
                                            ) : (
                                                <span data-v-11564ed9="">{item.label.slice(0, 1)}</span>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            ))
                        ) : (
                            /* 空组：显示组图标（等价小云雀 GroupItemsIcon）*/
                            <span
                                className="group-collapsed-empty"
                                dangerouslySetInnerHTML={{ __html: GROUP_ICON }}
                                data-v-11564ed9=""
                            />
                        )}
                        {preview.hiddenCount > 0 ? (
                            <span className="group-collapsed-overflow" data-v-11564ed9="">
                                +{preview.hiddenCount}
                            </span>
                        ) : null}
                    </div>
                    {/* 底部摘要行（等价小云雀 summaryRow）*/}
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
