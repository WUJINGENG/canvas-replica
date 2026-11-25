/**
 * contour/export/saveBlobAs.ts —— 另存为（逐字搬源项目 utils/saveBlobAs.js）
 *
 *   · 支持 File System Access API（Chrome/Edge）→ showSaveFilePicker 弹系统另存为（可选目录、可改名）
 *   · 用户主动取消 → { ok:false, canceled:true }：调用方**不报错**（取消是正常操作）
 *   · 其它异常 → 回退 <a download>，别让用户白丢一次导出
 */
export type SaveResult = { ok: true } | { ok: false; canceled: true } | { ok: false; canceled?: false; error: string };

export async function saveBlobAs(blob: Blob, defaultName: string): Promise<SaveResult> {
    const w = typeof window !== "undefined" ? (window as unknown as { showSaveFilePicker?: (o: unknown) => Promise<{ createWritable: () => Promise<{ write: (b: Blob) => Promise<void>; close: () => Promise<void> }> }> }) : null;
    if (w?.showSaveFilePicker) {
        try {
            const handle = await w.showSaveFilePicker({ suggestedName: defaultName });
            const writable = await handle.createWritable();
            await writable.write(blob);
            await writable.close();
            return { ok: true };
        } catch (err) {
            if ((err as { name?: string })?.name === "AbortError") return { ok: false, canceled: true };
            // 其它错误 → 走下载兜底
        }
    }
    try {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = defaultName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        return { ok: true };
    } catch (e) {
        return { ok: false, error: String((e as Error)?.message || e) };
    }
}
