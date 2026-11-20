/**
 * 分组正文 —— 源码 L68931-68962 逐项取证：
 *   div.group-node
 *     div.group-node-head[title="拖动分组", onPointerdown → Ai(_,l)]   ← 头部可拖动移动分组
 *         span(icon `Ic`) + input(值=l.title，改名) + i.group-head-drag-space
 *         small  →  `${子卡数} 张 · ${ux(l)}`
 *     div.group-node-empty → 文案「把卡片拖到这里」（拖动接收区，onPointerdown → Ai）
 * 依赖：子卡数需要文档层（cards 过滤 groupId===id）；正文当前拿不到文档 → 先留空，
 *       等"正文上下文"结构（把 doc 能力注入 bodies）做好再补，不糊假数字。
 */
import type { NodeBodyProps } from "./bodyRegistry";
import { useBodyDoc } from "./BodyContext";
import { groupSummaryOf } from "../business/groupRules";

const GROUP_ICON = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 256 256\" fill=\"currentColor\"><path d=\"M80,48a8,8,0,0,1-8,8H40V72a8,8,0,0,1-16,0V56A16,16,0,0,1,40,40H72A8,8,0,0,1,80,48ZM32,152a8,8,0,0,0,8-8V112a8,8,0,0,0-16,0v32A8,8,0,0,0,32,152Zm40,48H40V184a8,8,0,0,0-16,0v16a16,16,0,0,0,16,16H72a8,8,0,0,0,0-16Zm72,0H112a8,8,0,0,0,0,16h32a8,8,0,0,0,0-16Zm80-24a8,8,0,0,0-8,8v16H184a8,8,0,0,0,0,16h32a16,16,0,0,0,16-16V184A8,8,0,0,0,224,176Zm0-72a8,8,0,0,0-8,8v32a8,8,0,0,0,16,0V112A8,8,0,0,0,224,104Zm-8-64H184a8,8,0,0,0,0,16h32V72a8,8,0,0,0,16,0V56A16,16,0,0,0,216,40Zm-72,0H112a8,8,0,0,0,0,16h32a8,8,0,0,0,0-16Z\"/></svg>";

export function GroupNode({ node }: NodeBodyProps) {
    // 子卡数与内容摘要依赖文档（源码 L68958 `${count} 张 · ${ux(l)}`）
    const doc = useBodyDoc();
    /** 只读画布不给改名（★ 2026-11-20 判据分工：改名是**操作** → 权限 canEdit，不看缩放）*/
    const editable = doc.canEdit;
    const children = doc.childrenOf(node.id);
    /**
     * ★ 2026-11-17：摘要改走规则层 groupSummaryOf。
     *   原来这里写死字符串「暂无可输出内容」—— 于是界面会出现
     *   「3 张 · 暂无可输出内容」这种自相矛盾的假数据。
     *   标的 ux(l)（L60782-60795）按媒体类型计数；我们的组成员是业务卡，
     *   所以按**业务角色**计数：「核对表 3 · 轮廓 2」。
     *   口径与计数都在 groupRules.ts，卡片只消费，不自己拼。
     */
    const summary = groupSummaryOf(children);
    return (
        <div className="group-node" data-v-11564ed9="">
            <div className="group-node-head" title="拖动分组" data-v-11564ed9="">
                <span dangerouslySetInnerHTML={{ __html: GROUP_ICON }} data-v-11564ed9="" />
                {/*
                 * ★ 2026-11-17（S4-c）：去掉 readOnly —— 原来分组名**根本改不了**。
                 *   照标的 L68938-68951 四个行为逐条对应：
                 *     ① 受控值 = node.title（标的 v-model=l.title）
                 *     ② 写入走 doc.updateNode（与 ImageBizNode.tsx:214 同一惯例，不自造入口）
                 *     ③ title="点击修改分组名称"（标的同名提示）
                 *     ④ onPointerDown stopPropagation —— 头部整条是"拖动分组"的把手，
                 *        不挡住这里就会"想改名字却把组拖走了"（标的 L68942 就是这个 stop）
                 *   只读判断用 doc.editable：只读画布上不给改（与卡片其它写入口一致）。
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
            <div className="group-node-empty" title="拖动分组" data-v-11564ed9="">
                把卡片拖到这里
            </div>
        </div>
    );
}
