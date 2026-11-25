/**
 * 轮廓卡「导出 DXF」断言（设计：docs/轮廓卡导出DXF-设计方案.md §9）
 *
 * 运行：npm run check:contourdxf
 * 第 3 组直接引源项目 CostPro-AI 的 buildDxfBytes 对拍（与 netusage 测试引后端同法）。
 */
import { buildDxfBytes } from "../src/app/editor/business/contour/export/dxfWrite";
import { buildDxfBytes as srcBuildDxfBytes } from "../../CostPro-AI/src/contourforge/lib/dxfWrite";
import { encodeGbk, gbkMissingChars } from "../src/app/editor/business/contour/export/gbk";
import { aspectCheckOf, contourToExportShape, signedArea, stretchOf } from "../src/app/editor/business/contour/export/geometry";
import { annotationLines, textHeightOf } from "../src/app/editor/business/contour/export/annotate";
import { fileBaseOf, layerNameOf, modelCodeOf, uniqueFileName, zipFileNameOf } from "../src/app/editor/business/contour/export/naming";
import { planContourDxf, planSummary, STRETCH_WARN } from "../src/app/editor/business/contour/export/exportContourDxf";
import type { ContourData } from "../src/app/editor/business/contour/algo/contourPipeline";

let pass = 0;
const fails: string[] = [];
/** 分组小计（按断言名首段数字：「4.9 …」→ 组 4）*/
const groups = new Map<string, { pass: number; fail: number }>();
const ok = (name: string, cond: boolean, detail = "") => {
    const g = name.split(".")[0];
    const s = groups.get(g) ?? { pass: 0, fail: 0 };
    groups.set(g, s);
    if (cond) { pass += 1; s.pass += 1; }
    else { s.fail += 1; fails.push(`${name}${detail ? `\n    ${detail}` : ""}`); }
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;
const text = (u8: Uint8Array) => new TextDecoder("gbk").decode(u8);

/* ── 轮廓构造 ── */
type P = { x: number; y: number };
const rot = (pts: P[], deg: number, c: P = { x: 0, y: 0 }): P[] => {
    const r = (deg * Math.PI) / 180;
    return pts.map((p) => ({
        x: c.x + (p.x - c.x) * Math.cos(r) - (p.y - c.y) * Math.sin(r),
        y: c.y + (p.x - c.x) * Math.sin(r) + (p.y - c.y) * Math.cos(r),
    }));
};
const rectPx = (w: number, h: number, x0 = 100, y0 = 100): P[] => [
    { x: x0, y: y0 },
    { x: x0 + w, y: y0 },
    { x: x0 + w, y: y0 + h },
    { x: x0, y: y0 + h },
];
let seq = 0;
const mk = (pts: P[], o: Partial<ContourData> = {}, holes: P[][] = []): ContourData =>
    ({
        id: `c${++seq}`,
        label: `片${seq}`,
        points: pts.map((p) => ({ x: p.x, y: p.y, type: "corner" })),
        holes: holes.map((h) => h.map((p) => ({ x: p.x, y: p.y, type: "corner" }))),
        pointsHistory: [],
        rect: null,
        selectedAnchorIndices: [],
        primarySelectedIdx: null,
        visible: true,
        locked: false,
        color: "",
        physicalWidth: 600,
        physicalHeight: 400,
        copyCount: 1,
        partName: "9MM夹板",
        partRowId: "r1",
        ...o,
    }) as unknown as ContourData;

const bboxOf = (pts: P[]) => {
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), minX: Math.min(...xs), minY: Math.min(...ys) };
};

/* ═════ 1. 字节格式 ═════ */
{
    const s = text(buildDxfBytes({ polylines: [{ layer: "A", points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }] }], texts: [] }));
    ok("1.1 AC1009", s.includes("$ACADVER\n1\nAC1009\n"));
    ok("1.2 ANSI_936", s.includes("$DWGCODEPAGE\n3\nANSI_936\n"));
    ok("1.3 $INSUNITS=4", s.includes("$INSUNITS\n70\n4\n"));
    ok("1.4 无 TABLES", !s.includes("TABLES"));
    ok("1.5 POLYLINE/SEQEND 配对", (s.match(/\nPOLYLINE\n/g) || []).length === (s.match(/\nSEQEND\n/g) || []).length);
    ok("1.6 EOF 结尾", s.endsWith("0\nEOF\n"));
}

/* ═════ 2. GBK ═════ */
{
    const bytes = Uint8Array.from(encodeGbk("9MM夹板 靠背"));
    ok("2.1 GBK 往返", text(bytes) === "9MM夹板 靠背", text(bytes));
    ok("2.2 emoji → ?", String.fromCharCode(...encodeGbk("A😀")) === "A?");
    ok("2.3 缺字统计", gbkMissingChars("板😀").length === 1);
}

/* ═════ 3. 与源项目逐字节一致 ═════ */
{
    const input = {
        polylines: [
            { layer: "靠背", points: [{ x: 0, y: 0 }, { x: 600.123456789, y: 0 }, { x: 600, y: 400 }, { x: 0, y: 400 }] },
            { layer: "靠背", points: [{ x: 10, y: 10 }, { x: 10, y: 20 }, { x: 20, y: 20 }] },
            { layer: "", points: [{ x: 1, y: 1 }] },
        ],
        texts: [
            { layer: "靠背", x: 300, y: 200, height: 16, text: "9MM夹板" },
            { layer: "靠背", x: 300, y: 176, height: 16, text: "靠背: 60.0x40.0 cm" },
            { layer: "靠背", x: 0, y: 0, height: 1, text: "   " },
        ],
    };
    const a = buildDxfBytes(input);
    const b = srcBuildDxfBytes(input as never);
    ok("3.1 字节完全一致", a.length === b.length && a.every((v, i) => v === b[i]), `len ${a.length} vs ${b.length}`);
}

/* ═════ 4. 几何：外框 = 宽×高 ═════ */
{
    const r1 = contourToExportShape(mk(rectPx(300, 200)));
    ok("4.1 轴对齐矩形成功", r1.ok);
    if (r1.ok) {
        const bb = bboxOf(r1.shape.outer);
        ok("4.2 外框 600×400", near(bb.w, 600) && near(bb.h, 400), `${bb.w}×${bb.h}`);
        ok("4.3 左下角归零", near(bb.minX, 0) && near(bb.minY, 0));
        ok("4.4 外轮廓逆时针", signedArea(r1.shape.outer) > 0);
        ok("4.5 等比时 stretch≈0", r1.shape.stretch < 1e-9, String(r1.shape.stretch));
    }

    const r2 = contourToExportShape(mk(rot(rectPx(300, 200), 30, { x: 250, y: 200 })));
    ok("4.6 旋转 30° 矩形成功", r2.ok);
    if (r2.ok) {
        const bb = bboxOf(r2.shape.outer);
        ok("4.7 旋正后外框 600×400", near(bb.w, 600, 1e-3) && near(bb.h, 400, 1e-3), `${bb.w}×${bb.h}`);
    }

    /* 竖放的件：像素 200×300，卡上宽 600 高 400 → x=600, y=400 */
    const r3 = contourToExportShape(mk(rectPx(200, 300)));
    if (r3.ok) {
        const bb = bboxOf(r3.shape.outer);
        ok("4.8 竖放件按卡上宽高出图", near(bb.w, 600) && near(bb.h, 400), `${bb.w}×${bb.h}`);
    } else ok("4.8 竖放件", false, r3.reason);

    /* 带曲线：锚点外接框比实际小（rect 偏小问题），外框仍须严格一致 */
    const curvy = mk(rectPx(300, 200), { physicalWidth: 610, physicalHeight: 400 });
    (curvy.points as unknown as Array<{ cpOut?: P; cpIn?: P }>)[0].cpOut = { x: 100, y: -60 };
    (curvy.points as unknown as Array<{ cpOut?: P; cpIn?: P }>)[1].cpIn = { x: -100, y: -60 };
    const r4 = contourToExportShape(curvy);
    if (r4.ok) {
        const bb = bboxOf(r4.shape.outer);
        ok("4.9 曲线件外框严格 = 宽×高", near(bb.w, 610) && near(bb.h, 400), `${bb.w}×${bb.h}`);
        ok("4.10 曲线被采样（点数 > 锚点）", r4.shape.outer.length > 4);
    } else ok("4.9 曲线件", false, r4.reason);

    /* 孔：顺时针、在外框内 */
    const r5 = contourToExportShape(mk(rectPx(300, 200), {}, [rectPx(50, 50, 150, 150)]));
    if (r5.ok) {
        ok("4.11 孔数量", r5.shape.holes.length === 1);
        const h = r5.shape.holes[0];
        ok("4.12 孔顺时针", signedArea(h) < 0);
        const hb = bboxOf(h);
        ok("4.13 孔在外框内", hb.minX > 0 && hb.minY > 0 && hb.minX + hb.w < 600 && hb.minY + hb.h < 400);
        ok("4.14 孔按比例缩放（50px→100mm）", near(hb.w, 100) && near(hb.h, 100), `${hb.w}×${hb.h}`);
    } else ok("4.11 孔", false, r5.reason);

    /* 圆角 */
    const r6 = contourToExportShape(mk(rectPx(300, 200), { cornerRadius: 20 }));
    ok("4.15 圆角被采样", r6.ok && r6.shape.outer.length > 8, r6.ok ? String(r6.shape.outer.length) : r6.reason);
    if (r6.ok) {
        const bb = bboxOf(r6.shape.outer);
        ok("4.16 圆角件外框仍 = 宽×高", near(bb.w, 600) && near(bb.h, 400), `${bb.w}×${bb.h}`);
    }

    /* 拉伸量：像素 300×200（1.5）卡上 600×300（2.0）→ scaleLong=2, scaleShort=1.5 → 33.3% */
    const r7 = contourToExportShape(mk(rectPx(300, 200), { physicalWidth: 600, physicalHeight: 300 }));
    ok("4.17 拉伸量 = |2/1.5 − 1|", r7.ok && near(r7.shape.stretch, 2 / 1.5 - 1, 1e-9), r7.ok ? String(r7.shape.stretch) : r7.reason);

    /* 失败原因 */
    const f1 = contourToExportShape(mk(rectPx(300, 200), { physicalWidth: 0 }));
    ok("4.18 未标定", !f1.ok && f1.reason === "uncalibrated");
    const f2 = contourToExportShape(mk([{ x: 0, y: 0 }, { x: 1, y: 1 }]));
    ok("4.19 点不足", !f2.ok && f2.reason === "noGeometry");
}

/* ═════ 5. 命名 ═════ */
{
    /* 先补 4.x：卡片比例对比与导出拉伸同口径 */
    const c1 = mk(rectPx(300, 200), { physicalWidth: 600, physicalHeight: 300 });
    const a1 = aspectCheckOf(c1);
    const e1 = contourToExportShape(c1);
    ok("4.20 比例对比：图形 1.50 / 卡上 2.00", !!a1 && near(a1.shapeRatio, 1.5) && near(a1.cardRatio ?? 0, 2));
    ok("4.21 卡片拉伸 = 导出拉伸", !!a1 && e1.ok && near(a1.stretch ?? -1, e1.shape.stretch, 1e-12), `${a1?.stretch} vs ${e1.ok ? e1.shape.stretch : "-"}`);
    const a2 = aspectCheckOf(mk(rectPx(200, 300)));
    ok("4.22 竖放件不误报（只看长短比）", !!a2 && (a2.stretch ?? 1) < 1e-9, String(a2?.stretch));
    const a3 = aspectCheckOf(mk(rectPx(300, 200), { physicalWidth: 0 }));
    ok("4.23 未填宽/高 → cardRatio=null", !!a3 && a3.cardRatio === null && a3.stretch === null);
    ok("4.24 stretchOf 对称", near(stretchOf(300, 200, 600, 300), stretchOf(200, 300, 300, 600)));
}

{
    ok("5.1 非法字符", fileBaseOf("a/b:c") === "abc");
    ok("5.2 空 → parts", fileBaseOf("  ") === "parts" && fileBaseOf("///") === "parts");
    ok("5.3 保留名", fileBaseOf("CON") === "_CON" && fileBaseOf("com1") === "_com1");
    const used = new Set<string>();
    const n1 = uniqueFileName(used, "9MM");
    const n2 = uniqueFileName(used, "9MM");
    const n3 = uniqueFileName(used, "9mm");
    ok("5.4 重名 -2/-3（不区分大小写）", n1 === "9MM.dxf" && n2 === "9MM-2.dxf" && n3 === "9mm-3.dxf", `${n1},${n2},${n3}`);
    ok("5.5 型号编码", modelCodeOf("ks1234 · 功能沙发 · 3.2米") === "KS1234");
    ok("5.6 ZIP 名", zipFileNameOf("KS1234-B · 高箱床") === "KS1234-B.zip" && zipFileNameOf("") === "DXF.zip");
    ok("5.7 图层名兜底", layerNameOf({ label: "", partName: "" }, 2) === "轮廓 3" && layerNameOf({ label: "a=b" }, 0) === "ab");
}

/* ═════ 6. 文字 ═════ */
{
    const lines = annotationLines({ partName: "9MM夹板", copyCount: 2, physicalWidth: 600, physicalHeight: 400 }, "靠背", { areaMm2: 240000 }, "m2");
    ok("6.1 四行内容", JSON.stringify(lines) === JSON.stringify(["9MM夹板", "靠背: 60.0x40.0 cm", "Qty: 2", "Area: 0.24 m2"]), JSON.stringify(lines));
    ok("6.2 无物料名 → 三行", annotationLines({ copyCount: 1, physicalWidth: 1, physicalHeight: 1 }, "x", { areaMm2: 0 }, "m2").length === 3);
    ok("6.3 字高 = min×0.04", near(textHeightOf(600, 400), 16));
    ok("6.4 ft2", annotationLines({ physicalWidth: 1, physicalHeight: 1 }, "x", { areaMm2: 1e6 }, "ft2")[2] === "Area: 10.76 sq ft");
}

/* ═════ 7. 编排：分桶 / 跳过 / 件数 / 提示 ═════ */
{
    const list = [
        mk(rectPx(300, 200), { partName: "9MM", copyCount: 3 }),
        mk(rectPx(300, 200), { partName: "9MM" }),
        mk(rectPx(300, 200), { partName: "SG304真皮", partRowId: "" }),
        mk(rectPx(300, 200), { partName: "", label: "无名" }),
        mk(rectPx(300, 200), { visible: false }),
        mk(rectPx(300, 200), { physicalHeight: 0 }),
        mk(rectPx(300, 200), { partName: "9MM", physicalWidth: 600, physicalHeight: 300 }),
    ];
    const plan = planContourDxf(list, { modelNumber: "KS1234 · 功能沙发" });
    const names = plan.files.map((f) => f.fileName).sort();
    ok("7.1 按名称分 3 桶", JSON.stringify(names) === JSON.stringify(["9MM.dxf", "SG304真皮.dxf", "parts.dxf"].sort()), JSON.stringify(names));
    ok("7.2 下载名 = 型号.zip", plan.downloadName === "KS1234.zip");
    const f9 = plan.files.find((f) => f.fileName === "9MM.dxf")!;
    ok("7.3 9MM 件数 = 3+1+1", f9.pieces === 5 && f9.contours === 3, `${f9.pieces}/${f9.contours}`);
    const s9 = text(f9.bytes);
    ok("7.4 9MM 文件里 5 条 POLYLINE", (s9.match(/\nPOLYLINE\n/g) || []).length === 5);
    ok("7.5 跳过：隐藏 + 未标定", plan.skipped.length === 2 && plan.skipped.some((s) => s.reason === "hidden") && plan.skipped.some((s) => s.reason === "uncalibrated"));
    ok("7.6 未绑定计数", plan.unbound === 1, String(plan.unbound));
    ok("7.7 拉伸点名", plan.stretched.length === 1 && plan.stretched[0].stretch > STRETCH_WARN);
    const sum = planSummary(plan);
    ok("7.8 汇总含各项", /已导出 3 个 DXF/.test(sum) && /已隐藏 1/.test(sum) && /未填物理尺寸 1/.test(sum) && /未绑定行 1/.test(sum) && /拉伸/.test(sum), sum);

    const single = planContourDxf([mk(rectPx(300, 200), { partName: "12MM" })], { modelNumber: "KS1" });
    ok("7.9 单桶直接 .dxf", single.downloadName === "12MM.dxf");
    const none = planContourDxf([mk(rectPx(300, 200), { visible: false })]);
    ok("7.10 全部跳过 → 无文件", none.files.length === 0 && none.downloadName === "");

    /* 复制件横向间距 1.3×件宽：第 2 件最左点 = 600×1.3 */
    const cp = planContourDxf([mk(rectPx(300, 200), { partName: "A", copyCount: 2 })]);
    const xs = [...text(cp.files[0].bytes).matchAll(/\n10\n([-\d.]+)\n/g)].map((m) => Number(m[1]));
    ok("7.11 复制件间距 1.3×宽", xs.includes(780), JSON.stringify(xs.slice(0, 12)));
}

const GROUP_LABEL: Record<string, string> = { "1": "字节格式", "2": "GBK", "3": "与源项目对拍", "4": "几何", "5": "命名", "6": "文字", "7": "编排" };
for (const [g, s] of [...groups].sort(([a], [b]) => Number(a) - Number(b))) {
    console.log(`  ${s.fail ? "✗" : "✓"} ${g} ${GROUP_LABEL[g] ?? ""}：${s.pass} 通过${s.fail ? ` / ${s.fail} 失败` : ""}`);
}
console.log(`\n轮廓导出 DXF：${pass} 通过 / ${fails.length} 失败`);
for (const f of fails) console.log(`  ✗ ${f}`);
if (fails.length) process.exit(1);
