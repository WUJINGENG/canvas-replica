/**
 * 画布持久化接缝 —— 对应源码 ke()（L50359）：
 *   je = (access !== "read")           → canEdit
 *   保存：Zl="saving" + setTimeout(…,600) → 防抖后提交
 *
 * 为什么单独成 hook：将来接后端只改 platform/backend.ts，本文件与视图都不动。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { getBackend, type CanvasAccess, type CanvasDocData } from "../../platform/backend";

export function useCanvasPersistence(canvasId: string, doc: CanvasDocData | null) {
    const [access, setAccess] = useState<CanvasAccess>("owner");
    const [saving, setSaving] = useState(false);
    const timer = useRef<number | null>(null);

    useEffect(() => {
        let alive = true;
        void getBackend()
            .loadCanvas(canvasId)
            .then((d) => {
                if (alive) setAccess(d.access ?? "owner");
            })
            .catch(() => {
                // 加载失败按可写（owner）处理，避免整块画布不可用；接后端后这里要接错误 UI
            });
        return () => {
            alive = false;
        };
    }, [canvasId]);

    /** 防抖存档（源码 600ms），调用即排队 */
    const requestSave = useCallback(
        (next?: CanvasDocData) => {
            if (access === "read") return;
            if (timer.current) window.clearTimeout(timer.current);
            setSaving(true);
            timer.current = window.setTimeout(() => {
                const data = next ?? doc;
                if (!data) { setSaving(false); return; }
                void getBackend()
                    .saveCanvas({ id: canvasId, projectId: "p1", title: "", access, data })
                    .catch(() => {})
                    .finally(() => setSaving(false));
            }, 600);
        },
        [access, canvasId, doc],
    );

    return { access, canEdit: access !== "read", saving, requestSave };
}
