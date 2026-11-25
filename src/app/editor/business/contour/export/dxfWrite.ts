/**
 * contour/export/dxfWrite.ts —— DXF 字节流组装（**逐字搬源项目** `CostPro-AI/src/contourforge/lib/dxfWrite.ts` 的 buildDxfBytes）
 *
 * 口径（源项目 2026-09 ~ 2026-10 用户实测定稿，一条都不改）：
 *   · R12 风格（AC1009）+ `$DWGCODEPAGE ANSI_936` + GBK 字节 —— 中文不乱码
 *   · `$INSUNITS = 4`（毫米）—— 下游排样器按声明单位解释尺寸
 *   · **不写 TABLES 段** —— 源项目实测加了 TABLES 后自家解析器读到 0 个实体
 *   · POLYLINE + VERTEX + SEQEND（不用 LWPOLYLINE）—— 用户工具链一直能打开的结构
 *   · 图层不预声明，靠 8 组码归属
 *
 * 与源项目逐字节一致由 scripts/assert-contour-dxf.ts 第 3 组断言守护（直接引源文件对拍）。
 */
import { encodeGbk } from "./gbk";

export type DxfPt = { x: number; y: number };

/** 一条 POLYLINE：外轮廓或孔洞（孔洞绕向由调用方反转成顺时针）*/
export type DxfPolyline = { layer: string; points: DxfPt[] };

/** 一条 TEXT：件内标注 */
export type DxfText = { layer: string; x: number; y: number; height: number; text: string };

type DxfInput = {
    polylines?: DxfPolyline[];
    texts?: DxfText[];
    acadVer?: string;
    codepage?: string;
};

const num = (v: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return "0";
    return n.toFixed(6).replace(/\.?0+$/, "") || "0"; // 0.000000 → 0
};

const pushTag = (out: number[], code: string | number, value: string | number) => {
    for (const b of encodeGbk(String(code))) out.push(b);
    out.push(0x0a);
    for (const b of encodeGbk(String(value))) out.push(b);
    out.push(0x0a);
};

/** 一条折线在 DXF 里占的实体数（POLYLINE + 顶点 + SEQEND）—— 源项目切片预算同口径 */
export const polylineEntityCount = (pl: DxfPolyline): number => 2 + (pl.points?.length ?? 0);

export function buildDxfBytes({ polylines = [], texts = [], acadVer = "AC1009", codepage = "ANSI_936" }: DxfInput = {}): Uint8Array {
    const out: number[] = [];

    // ---- HEADER ----
    pushTag(out, 0, "SECTION");
    pushTag(out, 2, "HEADER");
    pushTag(out, 9, "$ACADVER");
    pushTag(out, 1, acadVer);
    pushTag(out, 9, "$DWGCODEPAGE");
    pushTag(out, 3, codepage);
    pushTag(out, 9, "$INSUNITS");
    pushTag(out, 70, 4);
    pushTag(out, 0, "ENDSEC");

    // ---- ENTITIES（不写 TABLES，见文件头）----
    pushTag(out, 0, "SECTION");
    pushTag(out, 2, "ENTITIES");

    for (const poly of polylines) {
        const layer = String(poly.layer || "").trim() || "0";
        const pts = Array.isArray(poly.points) ? poly.points : [];
        if (pts.length < 2) continue;
        pushTag(out, 0, "POLYLINE");
        pushTag(out, 8, layer);
        pushTag(out, 66, 1); // 顶点跟随
        pushTag(out, 70, 1); // 闭合
        pushTag(out, 10, "0");
        pushTag(out, 20, "0");
        pushTag(out, 30, "0");
        for (const p of pts) {
            pushTag(out, 0, "VERTEX");
            pushTag(out, 8, layer);
            pushTag(out, 10, num(p.x));
            pushTag(out, 20, num(p.y));
            pushTag(out, 30, "0");
        }
        pushTag(out, 0, "SEQEND");
    }

    for (const t of texts) {
        const layer = String(t.layer || "").trim() || "0";
        const body = String(t.text || "").trim();
        if (!body) continue;
        pushTag(out, 0, "TEXT");
        pushTag(out, 8, layer);
        pushTag(out, 10, num(t.x));
        pushTag(out, 20, num(t.y));
        pushTag(out, 30, "0");
        pushTag(out, 40, num(t.height)); // 字高 mm
        pushTag(out, 1, body); // 文字（GBK）
        pushTag(out, 72, 1); // 水平居中 → 用对齐点 11/21/31
        pushTag(out, 11, num(t.x));
        pushTag(out, 21, num(t.y));
        pushTag(out, 31, "0");
    }

    pushTag(out, 0, "ENDSEC");
    pushTag(out, 0, "EOF");

    return Uint8Array.from(out);
}
