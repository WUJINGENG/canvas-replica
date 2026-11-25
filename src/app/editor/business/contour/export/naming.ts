/**
 * contour/export/naming.ts —— 轮廓导出 DXF 的**命名规则唯一出口**（纯函数）
 *
 * 口径（源项目 utils/dxfNaming.js + ImageProcessor.tsx:4259-4321，用户 2026-10-05 定稿）：
 *   · DXF 名 = **只用名称**（partName）→ 9MM.dxf；型号、类别、日期都不参与
 *   · 名称为空 / 全是非法字符 → parts.dxf（绝不出 ".dxf"）
 *   · 同名 → 9MM-2.dxf、9MM-3.dxf（不覆盖）
 *   · 只有一个文件 → 直接下这个 .dxf；多个 → ZIP，ZIP 名 = **只用型号编码**（KS1234.zip），缺型号 → DXF.zip
 *   · 图层名 = 子部件名称（label）→ 物料名称 → `轮廓 n`（ET 排料按图层认片名）
 *
 * 新增边界（源项目没处理，属真实 Windows / DXF 限制，只动命名层）：
 *   · Windows 保留名（CON/PRN/AUX/NUL/COM1-9/LPT1-9）→ 前缀 `_`，否则另存为直接失败
 *   · 图层名去掉 DXF 不允许的字符 `<>/\":;?*|=\``（AutoCAD 图层命名规则），否则部分 CAD 拒绝打开
 */

/** 文件名非法字符：Windows 禁用字符 + ASCII 控制字符（源项目同一套）*/
export function safeName(s: unknown): string {
    return String(s ?? "")
        .replace(/[\\/:*?"<>|\x00-\x1F]/g, "")
        .trim();
}

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

/** 文件名主干（不含扩展名）：safeName + 去首尾 -_. 空白 + 保留名加前缀；空 → parts */
export function fileBaseOf(name: unknown): string {
    let out = safeName(name).replace(/^[-_.\s]+/, "").replace(/[-_.\s]+$/, "");
    if (!out) out = "parts";
    if (WINDOWS_RESERVED.test(out)) out = `_${out}`;
    return out;
}

/** 同名保护：base.ext → base-2.ext → base-3.ext（写入 used）*/
export function uniqueFileName(used: Set<string>, base: string, ext = "dxf"): string {
    let name = `${base}.${ext}`;
    let n = 2;
    while (used.has(name.toLowerCase())) {
        name = `${base}-${n}.${ext}`;
        n += 1;
    }
    used.add(name.toLowerCase());
    return name;
}

/**
 * 型号 → 编码段（源项目 exportNaming.exportCodeOf 同口径）：
 *   全键 `KS1311 · 功能沙发 · 3.2米` 只取第一段；去扩展名；去非法字符；大写。
 *   分隔符 ' · '（U+00B7）—— 源项目 sheetKey.js 的 KEY_SEP；解析不出就整串当编码。
 */
export function modelCodeOf(model: unknown): string {
    const first = String(model ?? "").split("\u00B7")[0] ?? "";
    return safeName(first.replace(/\.(xlsx|xls|pdf|zip|csv)$/i, "")).toUpperCase();
}

/** ZIP 名：型号编码；缺型号 → DXF */
export function zipFileNameOf(model: unknown): string {
    const code = modelCodeOf(model);
    return `${code ? fileBaseOf(code) : "DXF"}.zip`;
}

/** 图层名：label → partName → `轮廓 n`；去 DXF 非法字符；空 → 0 */
export function layerNameOf(c: { label?: string; partName?: string }, index: number): string {
    const raw = String(c.label ?? "").trim() || String(c.partName ?? "").trim() || `轮廓 ${index + 1}`;
    const cleaned = raw.replace(/[<>/\\":;?*|=`\x00-\x1F]/g, "").trim();
    return cleaned || "0";
}

/** 分桶键 = 物料名称（源项目 ImageProcessor.tsx:3984 `const key = name`）*/
export function bucketKeyOf(c: { partName?: string }): string {
    return String(c.partName ?? "").trim();
}
