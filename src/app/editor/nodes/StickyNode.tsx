/**
 * 便签正文（2026-11-17 打通：原来只读、无法输入）
 *
 * 标的逐项取证（app-deobfuscated.js）：
 *   L70559  条件 `l.kind === "sticky"` → div.simple-node
 *   L70562  style = Rt(n9(l))        n9（L54204）= 取 stickyColor 的 background/foreground
 *   L70563  onWheel → stop           滚轮不冒泡（便签内部滚动自己的，不平移画布）
 *   L70566  onPointerdown → Ai(_, l) 整卡按下 = 拖动卡（不是编辑）
 *   L70568  div.simple-node-head → span「便签」
 *   L70573  textarea：
 *             onUpdate:modelValue: (_) => l.params.prompt = _     ← 双向绑定
 *             readonly: !je.value                                  ← 只读 = 画布未就绪
 *             placeholder: "写点什么…"
 *             onPointerdown → stop                                 ← 点进输入框不触发拖卡
 *             onInput: (_) => Hp(l, l.params.prompt)               ← 输入后处理
 *
 * Hp（L59884-59901）对便签实际只做三件事：
 *   t.params.prompt = e    写回数据
 *   Io(t, …)               同步下游（便签的 @引用 增删）
 *   ke()                   落库
 *   —— 其中 `@引用` 那段（inputs 增删）是 prompt 卡的能力，便签没有 inputs，自然为空；
 *      我们的大架构不存 inputs（现算），所以这段等价于「让下游重算」。
 *
 * 原实现的问题（用户报「便签功能没打通」）：
 *   `readOnly` 恒为 true + 用 `defaultValue` 且没有 onInput
 *   → 便签**完全无法输入**，点了没反应。
 *
 * 现在的做法：
 *   · 受控输入（value + onChange），输入即写回 params.prompt
 *   · readOnly 取 `doc.canEdit`（对应标的的 je.value：只读画布下不可编辑）
 *   · onPointerDown stop —— 点进文本不触发拖卡（照标的 L70577）
 *   · 内容变化后走 doc.updateNode（唯一写入口），历史/落库由既有管线负责
 */
import { useBodyDocLite } from "./BodyContext";
import type { NodeModel } from "./nodeModel";
import type { NodeBodyProps } from "./bodyRegistry";

/** 与快捷菜单共用同一张六色表（源码 eb，L54163） */
import { STICKY_COLORS } from "./CardQuickMenu";

export function StickyNode({ node }: NodeBodyProps) {
    const doc = useBodyDocLite();
    const params = (node.params ?? {}) as Record<string, unknown>;
    const colorId = String(params.stickyColor ?? "yellow");
    const color = STICKY_COLORS.find((c) => c.id === colorId) ?? STICKY_COLORS[0];
    const text = String(params.prompt ?? "");

    /*
     * ★ 标的 `readonly: !je.value`，而 `je = (C.value?.access !== "read")`（L40370）——
     *   即**只取决于文档权限**，与视口缩放无关。
     *
     * 我第一版误用了 `doc.editable(node.id)`（那是标的 `x1(l)`：全屏编辑 或 scale>=0.72），
     * 于是缩放 <0.72 时便签被判只读 —— 用户实测"连文字都输入不了"。
     * 正确来源是 `doc.canEdit`。
     */
    const readOnly = !doc.canEdit;

    return (
        <div
            className="simple-node sticky-simple-node"
            style={{ background: color.background, color: color.foreground }}
            // 源码 L70563：滚轮不冒泡（便签内部滚动自己的，不平移画布）
            onWheel={(e) => e.stopPropagation()}
            data-v-11564ed9=""
        >
            <div className="simple-node-head" data-v-11564ed9="">
                <span data-v-11564ed9="">便签</span>
            </div>
            <textarea
                className="sticky-textarea"
                /**
                 * 受控：value 来自 params.prompt。
                 * （原来用 defaultValue + readOnly，等于永远只读 —— 这就是"没打通"）
                 */
                value={text}
                readOnly={readOnly}
                placeholder="写点什么…"
                // 源码 L70577：点进 textarea 不冒泡到卡片（否则一点就变成拖卡）
                onPointerDown={(e) => e.stopPropagation()}
                /**
                 * 源码 L70574 + L70580：
                 *   onUpdate:modelValue → l.params.prompt = _
                 *   onInput → Hp(l, l.params.prompt) → 写回 + 下游同步 + 落库
                 * 这里合成一处：受控写回（updateNode 是唯一写入口，历史/落库由管线负责）。
                 */
                onChange={(e) => {
                    const next = e.currentTarget.value;
                    doc.updateNode(node.id, (cur: NodeModel) => ({
                        ...cur,
                        params: { ...(cur.params ?? {}), prompt: next },
                        updatedAt: Date.now(),
                    }));
                }}
                data-v-11564ed9=""
            />
        </div>
    );
}
