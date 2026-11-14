/**
 * ErrorBoundary —— 卡片级渲染错误隔离（2026-11-14）
 *
 * 【为什么必须有】
 *   审计实测：全项目**一个 ErrorBoundary 都没有**（搜 componentDidCatch /
 *   getDerivedStateFromError → 0 命中）。后果不是"报错不好看"，而是：
 *     任何一张卡渲染时抛错 → 整棵 React 树崩 → **整个画布白屏**。
 *   这次排查 LayoutStage 的 hooks 错误就吃了这个亏：白屏后线索全断，
 *   只能靠用户手动"刷新再断"试出规律，绕了好几轮。
 *
 * 【不是静默兜底】（用户 2026-11-14 明确反对静默）
 *   这里把错误**显示出来**：哪张卡、什么错、可复制的信息，并提供「重试」。
 *   静默兜底 = 悄悄吞掉错误当没事；这里是**降级 + 明说**，两回事。
 *
 * 【为什么用 class 组件】
 *   React 目前只有 class 组件能实现错误边界（官方文档 error-boundaries），
 *   不是我们偏好 class，是框架唯一入口 —— 所以这不算"自造一层包裹"，
 *   而是用官方机制。
 *
 * 【接入位置】nodes/NodeCard.tsx 渲染正文那一处（所有业务卡共用同一个入口，
 *   只包一次，不在每张卡里各包一遍）。
 */
import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = {
    /** 出错时显示在提示里的对象名（如「排版卡的画布」）*/
    label: string;
    children: ReactNode;
};

type State = { error: Error | null };

export class ErrorBoundary extends Component<Props, State> {
    state: State = { error: null };

    /** React 官方要求的捕获入口 */
    static getDerivedStateFromError(error: Error): State {
        return { error };
    }

    /** 同时打到控制台，方便 F12 里拿完整栈（不吞错）*/
    componentDidCatch(error: Error, info: ErrorInfo): void {
        console.error(`[卡片渲染出错] ${this.props.label}`, error, info.componentStack);
    }

    /** 「重试」= 清掉错误状态重新渲染（改完代码或数据后不用刷新整页）*/
    private retry = () => this.setState({ error: null });

    render(): ReactNode {
        const { error } = this.state;
        if (!error) return this.props.children;
        return (
            <div
                style={{
                    margin: 10,
                    padding: "10px 12px",
                    border: "1px solid var(--danger)",
                    borderRadius: 10,
                    background: "var(--canvas-composer-surface)",
                    color: "var(--ink)",
                    fontSize: 12,
                    lineHeight: 1.6,
                }}
            >
                <b style={{ color: "var(--danger)" }}>「{this.props.label}」渲染出错</b>
                <div style={{ marginTop: 4 }}>
                    {error.message || "未知错误"}
                    <span style={{ opacity: 0.6 }}>（完整堆栈见浏览器控制台 F12）</span>
                </div>
                <div style={{ marginTop: 8, opacity: 0.75 }}>
                    画布其它部分仍可正常使用。若刚改过数据可点「重试」；反复出现请把上面的报错发出来定位。
                </div>
                <button
                    type="button"
                    onClick={this.retry}
                    style={{
                        marginTop: 8,
                        padding: "4px 12px",
                        borderRadius: 8,
                        border: "1px solid var(--line)",
                        background: "var(--solid)",
                        color: "var(--ink)",
                        cursor: "pointer",
                        fontSize: 12,
                    }}
                >
                    重试
                </button>
            </div>
        );
    }
}
