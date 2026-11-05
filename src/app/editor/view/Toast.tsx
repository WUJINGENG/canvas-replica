/**
 * 轻提示（占位实现）。
 * 源码 `h.notify(message)` 是**宿主**能力（画布包内无 toast 类，CSS 也没有）→ 属不可复制项。
 * 这里提供同签名的单一入口，将来宿主提供通知时只替换本文件实现。
 * 用内联样式而非 class，避免"类名存在但 CSS 作用域不匹配 → 不可见"的坑。
 */
export function Toast({ message }: { message: string | null }) {
    if (!message) return null;
    return (
        <div
            role="status"
            data-toast="1"
            aria-live="polite"
            style={{
                position: "absolute",
                left: "50%",
                bottom: "96px",
                transform: "translateX(-50%)",
                zIndex: 9000,
                maxWidth: "60vw",
                padding: "9px 14px",
                borderRadius: "10px",
                background: "rgba(28,30,36,.92)",
                color: "#fff",
                fontSize: "12px",
                lineHeight: 1.5,
                boxShadow: "0 10px 28px rgba(0,0,0,.28)",
                pointerEvents: "none",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
            }}
        >
            {message}
        </div>
    );
}
