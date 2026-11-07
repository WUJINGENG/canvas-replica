/**
 * upload.ts —— 画布上"选文件 → 上传附件仓 → 预览取图"的**公共口**（唯一实现）。
 *
 * 谁在用（2026-11-07 两方参考定稿）：
 *   · 模板图 / 产品主图卡：卡上「上传」按钮（手动路径）
 *   · DXF 卡：上传图纸（把原内联的 input 换到这里）
 *   · Agent 会话：附件选择后的上传/发报告（自动路径）
 * 这些入口**都必须走这里** —— 每卡自己写一份 `<input type=file>`，
 * 取消/失败/重入的边界就会各漏一个（源项目原话：复制两份迟早改一处漏一处）。
 */
import { fetchAttachmentBytes } from "../../platform/backend";

/**
 * 弹系统文件选择框。返回选中的文件（用户取消 = 空数组，不算错误）。
 * 动态创建 input：不往 DOM 里常驻隐藏 input（多卡共用会互相抢 change 事件）。
 */
export function pickFiles(accept: string, multiple = false): Promise<File[]> {
    return new Promise((resolve) => {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = accept;
        input.multiple = multiple;
        // 取消不派发 change/cancel 的浏览器也有（老 Edge），兜底：窗口重新聚焦后仍未选 = 空
        let settled = false;
        const done = (files: File[]) => {
            if (settled) return;
            settled = true;
            resolve(files);
        };
        input.addEventListener("change", () => done(Array.from(input.files ?? [])));
        input.addEventListener("cancel", () => done([]));
        input.click();
    });
}

/** 图片元数据（宽高）；src 可以是 blob:/data: URL。读失败返回 0×0（调用方自己兜底显示）。 */
export function readImageMeta(url: string): Promise<{ width: number; height: number }> {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ width: img.naturalWidth || 0, height: img.naturalHeight || 0 });
        img.onerror = () => resolve({ width: 0, height: 0 });
        img.src = url;
    });
}

/** File → dataURL（评审报告解析后的图片处理、缩略图等用） */
export function fileToDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result || ""));
        fr.onerror = () => reject(fr.error ?? new Error("读取文件失败"));
        fr.readAsDataURL(file);
    });
}

/** dataURL → File（评审报告解析出的主图 dataUrl 要再传附件仓，走这个转换） */
export function dataUrlToFile(dataUrl: string, name: string, mime: string): File {
    const comma = dataUrl.indexOf(",");
    const bin = atob(comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl);
    const buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) buf[i] = bin.charCodeAt(i);
    return new File([buf], name, { type: mime || "image/png" });
}

/**
 * 附件预览 URL：按 path 从后端取字节（**带 Bearer**）→ objectURL。
 * 标的亲读（attachment-preview 注释）：**不能用 `/uploads/...` 直连** ——
 * `<img>` 带不了 Bearer，换过账号会 403 显示空白。
 * 调用方负责 revoke（换图/卸载时）。
 */
export async function attachmentPreviewUrl(path: string, mimeType = "image/png"): Promise<string> {
    const bytes = await fetchAttachmentBytes(path);
    const buf = new Uint8Array(bytes);
    const blob = new Blob([buf], { type: mimeType || "image/png" });
    return URL.createObjectURL(blob);
}