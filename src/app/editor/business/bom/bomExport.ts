/**
 * bomExport.ts —— BOM 导出 xlsx 的入口（**逐条照抄**源项目 downloadExcel）
 *
 * 来源：CostPro-AI/src/utils/export.js L352-633
 *
 * 流程：
 *   ① buildBomSheet 生成 worksheet
 *   ② XLSX.write(type:"array") 出字节（浏览器安全：不用 buffer —— 会碰 Node 的 stream）
 *   ③ fflate.unzip 拆包 → 手工改 XML：
 *        · 双语单元格（含 \n 的 t="str" → inlineStr rich text）
 *        · 空单元格清理
 *        · 嵌入产品主图（xl/drawings/drawing1.xml + rels + Content_Types + sheet <drawing>）
 *        · 页设置（A4 横向、fitToWidth、页边距）
 *   ④ fflate.zip 重新打包 → Blob → 下载
 *
 * ⚠ 不注入 <calcPr fullCalcOnLoad>（源项目 L608-610）：公式格已带 v 缓存值，
 *   打开即显示正确数字；强制全量重算反而可能覆盖缓存造成"页面与 Excel 对不上"。
 */
/*
 * ⚠ xlsx-js-style **不能静态导入**：它依赖 Node 的 stream，
 *   静态导入会让 Vite 把它塞进浏览器首包 → dev 控制台报
 *   「Module "stream" has been externalized for browser compatibility」。
 *   所以只在真正导出时动态 import（见 xlsxOf()）。
 */
import { unzipSync, zipSync, strToU8, strFromU8 } from "fflate";

import { KSS, KS } from "./bomExportStyles";
import { buildBomSheet } from "./bomExportSheet";
import type { BomExportGroup } from "./bomExportData";

/** 产品主图（页面层负责把附件路径解析成 dataUrl 后传进来）*/
export type BomExportImage = {
    dataUrl: string;
    width?: number;
    height?: number;
};

export type BomExportInput = {
    groups: readonly BomExportGroup[];
    /** 抬头四行八格（bomExportFields.resolveBomHeadFields 求值结果）*/
    headFields: readonly (readonly [string, string, string, string])[];
    /** 标题行（源项目：`${型号} ${产品类型}`）*/
    title: string;
    /** 文件名（含 .xlsx）*/
    fileName: string;
    /** 产品主图（可空）*/
    images?: readonly BomExportImage[];
};

/** 自包含 base64 解码（照抄源项目 L74-91：不依赖 atob，严格模式下可能不可用）*/
const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const B64_LOOKUP: Record<string, number> = Object.fromEntries([...B64_CHARS].map((c, i) => [c, i]));
function b64decode(b64: string): Uint8Array {
    let len = b64.length;
    let padding = 0;
    while (len > 0 && b64[len - 1] === "=") { padding += 1; len -= 1; }
    const output = new Uint8Array((len * 3) / 4 - padding);
    let pos = 0;
    let i = 0;
    while (i < len) {
        const a = B64_LOOKUP[b64[i++]];
        const b = B64_LOOKUP[b64[i++]];
        const c = B64_LOOKUP[b64[i++]];
        const d = B64_LOOKUP[b64[i++]];
        output[pos++] = (a << 2) | (b >> 4);
        if (c !== undefined) output[pos++] = ((b & 15) << 4) | (c >> 2);
        if (d !== undefined) output[pos++] = ((c & 3) << 6) | d;
    }
    return output;
}

/** 从图片字节解析原始像素宽高（PNG IHDR / JPEG SOF），照抄源项目 L471-494 */
function readImgSize(bytes: Uint8Array, ext: string, fallback = { w: 300, h: 300 }): { w: number; h: number } {
    const b = bytes;
    if (ext === "png" && b.length >= 24 && b[0] === 0x89 && b[12] === 0x49 && b[13] === 0x48) {
        const u32 = (o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
        const w = u32(16);
        const h = u32(20);
        if (w > 0 && h > 0) return { w, h };
    } else if (ext === "jpg" && b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
        let p = 2;
        while (p + 9 < b.length) {
            if (b[p] !== 0xff) { p += 1; continue; }
            const marker = b[p + 1];
            if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
                const h = (b[p + 5] << 8) | b[p + 6];
                const w = (b[p + 7] << 8) | b[p + 8];
                if (w > 0 && h > 0) return { w, h };
            }
            const len = (b[p + 2] << 8) | b[p + 3];
            if (len < 2) break;
            p += 2 + len;
        }
    }
    return fallback;
}

/** dataUrl → { bytes, ext }（按文件头判真实格式，照抄源项目 L445-459）*/
function resolveImgBytes(dataUrl: string): { bytes: Uint8Array; ext: "png" | "jpg" } | null {
    if (!dataUrl) return null;
    const m = String(dataUrl).match(/^data:image\/[\w.+-]+;base64,(.+)$/i);
    if (!m) return null;
    const bytes = b64decode(m[1]);
    const isJpg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    return { bytes, ext: isJpg ? "jpg" : "png" };
}

/**
 * 生成 xlsx 的 Blob（不触发下载 —— 便于单测/复用）
 */
/**
 * 惰性加载 xlsx-js-style（**唯一入口**）。
 * 为什么会话内只加载一次：模块缓存由打包器保证，这里不自己再存一份。
 */
async function xlsxOf(): Promise<typeof import("xlsx-js-style")> {
    const mod = await import("xlsx-js-style");
    /* 该库是 CJS，打包后可能挂在 default 上 */
    return ((mod as unknown as { default?: typeof import("xlsx-js-style") }).default ?? mod) as typeof import("xlsx-js-style");
}

export async function buildBomXlsxBlob(input: BomExportInput): Promise<Blob> {
    const XLSX = await xlsxOf();
    const { ws, imgGeom } = buildBomSheet(XLSX, input.groups, input.headFields, input.title);

    const wb = XLSX.utils.book_new();
    /* sheet 名：源项目 `${型号} BOM清单`；我们没有型号时回退 'BOM清单' */
    const sheetName = input.fileName.replace(/\.xlsx$/i, "") || "BOM清单";
    XLSX.utils.book_append_sheet(wb, ws, `${sheetName}`);

    const buf = XLSX.write(wb, { type: "array" }) as ArrayBuffer;
    const files: Record<string, Uint8Array> = unzipSync(new Uint8Array(buf)) as Record<string, Uint8Array>;
    const decoder = new TextDecoder();
    const encoder = new TextEncoder();

    /* ── 双语单元格 rich text + 空单元格清理（源项目 L388-439）── */
    const stylesXml = decoder.decode(files["xl/styles.xml"] ?? new Uint8Array());
    const fonts: { bold: boolean; rgb: string; sz: number }[] = [];
    {
        const fontRegex = /<font>([\s\S]*?)<\/font>/g;
        let fMatch: RegExpExecArray | null;
        while ((fMatch = fontRegex.exec(stylesXml)) !== null) {
            const fxml = fMatch[1];
            fonts.push({
                bold: /<b\s*\/>/.test(fxml),
                rgb: (fxml.match(/<color[^>]*rgb="([^"]+)"/) ?? [])[1] ?? "",
                sz: parseInt((fxml.match(/<sz val="(\d+)"/) ?? [])[1] ?? "11", 10),
            });
        }
    }
    const styleFontIds: number[] = [];
    {
        const cellXfsXml = (stylesXml.match(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/) ?? [])[1] ?? "";
        const xfReg = /<xf[\s\S]*?(?:\/>|<\/xf>)/g;
        let xfMatch: RegExpExecArray | null;
        while ((xfMatch = xfReg.exec(cellXfsXml)) !== null) {
            styleFontIds.push(parseInt((xfMatch[0].match(/fontId="(\d+)"/) ?? [])[1] ?? "0", 10));
        }
    }

    Object.keys(files)
        .filter((k) => k.startsWith("xl/worksheets/"))
        .forEach((key) => {
            let xml = decoder.decode(files[key]);
            xml = xml.replace(
                /<c\s([^>]*t="str"[^>]*)>\s*<v[^>]*>([^<]*\n[^<]*)<\/v>\s*<\/c>/g,
                (match, attrs: string, text: string) => {
                    const parts = text.split("\n");
                    const cn = parts[0];
                    const en = parts.slice(1).join("\n");
                    if (cn.length === 0 || en.length === 0) return match;
                    const enNl = en.replace(/&#10;/g, "\n").replace(/\n/g, "&#10;");
                    const styleId = parseInt((attrs.match(/s="(\d+)"/) ?? [])[1] ?? "0", 10);
                    const fontRgb = fonts[styleFontIds[styleId]]?.rgb ?? "";
                    const cnColor = fontRgb ? `<color rgb="FF${fontRgb}"/>` : "";
                    const enRgb = fontRgb === "FFFFFF" ? "FFD0D0D0" : "FF666666";
                    return `<c ${attrs.replace('t="str"', 't="inlineStr"')}><is><r><rPr><b/><sz val="11"/><rFont val="微软雅黑"/>${cnColor}</rPr><t xml:space="preserve">${cn}&#10;</t></r><r><rPr><sz val="8"/><color rgb="${enRgb}"/><rFont val="微软雅黑"/></rPr><t>${enNl}</t></r></is></c>`;
                },
            );
            xml = xml.replace(
                /<c\s([^>]*)t="str"\s*([^>]*)>\s*<v>\s*<\/v>\s*<\/c>/g,
                (_, a1: string, a2: string) => {
                    const attrs = `${a1} ${a2}`.replace(/\s+/g, " ").trim();
                    return `<c ${attrs}/>`;
                },
            );
            files[key] = encoder.encode(xml);
        });

    /* ── 嵌入产品主图（源项目 L441-583）── */
    const imgs = (input.images ?? [])
        .map((img, i) => {
            const r = resolveImgBytes(img.dataUrl);
            if (!r) return null;
            const size = readImgSize(r.bytes, r.ext, { w: Number(img.width) || 300, h: Number(img.height) || 300 });
            return { idx: i, bytes: r.bytes, ext: r.ext, w: size.w, h: size.h };
        })
        .filter((x): x is { idx: number; bytes: Uint8Array; ext: "png" | "jpg"; w: number; h: number } => x !== null);

    if (imgs.length > 0) {
        const sheetFile = "xl/worksheets/sheet1.xml";
        imgs.forEach(({ idx, bytes, ext }) => { files[`xl/media/product${idx + 1}.${ext}`] = bytes; });

        const relsPath = "xl/worksheets/_rels/sheet1.xml.rels";
        let relsXml = files[relsPath] ? decoder.decode(files[relsPath]) : "";
        const existing = [...relsXml.matchAll(/Id="rId(\d+)"/g)].map((m) => parseInt(m[1], 10));
        const nextRelsId = existing.length > 0 ? Math.max(...existing) + 1 : 1;

        const boxWpx = imgGeom.boxWpx;
        const boxHpx = imgGeom.boxHpx;
        const EMU = 9525;
        const anchors = imgs.map(({ idx, w, h }) => {
            /* 等比 contain：四周留白居中，杜绝拉伸（源项目 L516-521）*/
            const scale = Math.min(boxWpx / w, boxHpx / h);
            const dw = Math.round(w * scale);
            const dh = Math.round(h * scale);
            const offX = Math.round((boxWpx - dw) / 2);
            const offY = Math.round((boxHpx - dh) / 2);
            const fromCol = imgGeom.imgCol0;
            const fromRow = imgGeom.imgTopIdx;
            return `<xdr:oneCellAnchor>
    <xdr:from><xdr:col>${fromCol}</xdr:col><xdr:colOff>${offX * EMU}</xdr:colOff><xdr:row>${fromRow}</xdr:row><xdr:rowOff>${offY * EMU}</xdr:rowOff></xdr:from>
    <xdr:ext cx="${dw * EMU}" cy="${dh * EMU}"/>
    <xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${1 + idx}" name="Product${1 + idx}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId${1 + idx}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${dw * EMU}" cy="${dh * EMU}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`;
        });

        files["xl/drawings/drawing1.xml"] = encoder.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
${anchors.join("\n")}
</xdr:wsDr>`);

        files["xl/drawings/_rels/drawing1.xml.rels"] = encoder.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${imgs.map(({ idx, ext }) => `  <Relationship Id="rId${1 + idx}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/product${1 + idx}.${ext}"/>`).join("\n")}
</Relationships>`);

        /* Content_Types 注册 drawing 与图片扩展名 */
        const ctPath = "[Content_Types].xml";
        let ctXml = files[ctPath] ? decoder.decode(files[ctPath]) : "";
        if (!ctXml.includes("drawing1.xml")) {
            ctXml = ctXml.replace(
                "</Types>",
                '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>\n</Types>',
            );
            [...new Set(imgs.map((e) => e.ext))].forEach((ext) => {
                if (!ctXml.includes(`Extension="${ext}"`)) {
                    ctXml = ctXml.replace(
                        "</Types>",
                        `<Default Extension="${ext}" ContentType="image/${ext === "jpg" ? "jpeg" : "png"}"/>\n</Types>`,
                    );
                }
            });
            files[ctPath] = encoder.encode(ctXml);
        }

        /* sheet rels 引用 drawing */
        if (!relsXml.includes("drawing1.xml")) {
            const newRel = `  <Relationship Id="rId${nextRelsId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>`;
            relsXml = relsXml.includes("</Relationships>")
                ? relsXml.replace("</Relationships>", `${newRel}\n</Relationships>`)
                : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${newRel}
</Relationships>`;
            files[relsPath] = encoder.encode(relsXml);
        }

        /* sheet XML 里加 <drawing> */
        let sheetXml = files[sheetFile] ? decoder.decode(files[sheetFile]) : "";
        if (!sheetXml.includes("<drawing ")) {
            const pos = sheetXml.lastIndexOf("</worksheet>");
            if (pos !== -1) {
                files[sheetFile] = encoder.encode(
                    `${sheetXml.slice(0, pos)}<drawing r:id="rId${nextRelsId}"/>\n${sheetXml.slice(pos)}`,
                );
            }
        }
    }

    /* ── 页设置（源项目 L585-606）：A4 横向 + fitToWidth ── */
    {
        const sheetPath = "xl/worksheets/sheet1.xml";
        let xml = decoder.decode(files[sheetPath]);
        if (!/<\s*sheetPr/.test(xml)) {
            xml = xml.replace("<dimension", '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension');
        } else if (!/pageSetUpPr/.test(xml)) {
            xml = xml.replace(/(<sheetPr[^>]*>)/, '$1<pageSetUpPr fitToPage="1"/>');
        }
        const pageBlock =
            '<printOptions headings="false" gridLines="false" gridLinesSet="true" horizontalCentered="false" verticalCentered="false"/>' +
            '<pageMargins left="0.6" right="0.6" top="0.7" bottom="0.7" header="0.511811023622047" footer="0.511811023622047"/>' +
            '<pageSetup orientation="landscape" paperSize="9" fitToWidth="1" fitToHeight="0"/>';
        xml = xml.includes("<drawing ")
            ? xml.replace("<drawing ", `${pageBlock}<drawing `)
            : xml.replace("</worksheet>", `${pageBlock}</worksheet>`);
        files[sheetPath] = encoder.encode(xml);
    }

    const newBuf = zipSync(files as Parameters<typeof zipSync>[0], { level: 9 });
    return new Blob([newBuf as BlobPart], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
}

/** 生成并触发浏览器下载（源项目 L619-625）*/
export async function downloadBomXlsx(input: BomExportInput): Promise<void> {
    const blob = await buildBomXlsxBlob(input);
    const url = URL.createObjectURL(blob);
    try {
        const a = document.createElement("a");
        a.href = url;
        a.download = input.fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    } finally {
        URL.revokeObjectURL(url);
    }
}

/* 供断言脚本引用（样式常量已单独成文件，这里只透出 sheet 名规则用到的常量，避免重复定义）*/
export { KS, KSS };
export { strToU8, strFromU8 };
