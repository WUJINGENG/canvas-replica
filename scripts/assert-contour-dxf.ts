/**
 * 轮廓卡「导出 DXF」断言（设计：docs/轮廓卡导出DXF-设计方案.md §9）
 *
 * 运行：npm run check:contourdxf
 * 第 3 组直接引源项目 CostPro-AI 的 buildDxfBytes 对拍（与 netusage 测试引后端同法）。
 */
import { buildDxfBytes } from "../src/app/editor/business/contour/export/dxfWrite";
import { buildDxfBytes as srcBuildDxfBytes } from "../../CostPro-AI/src/contourforge/lib/dxfWrite";
import { encodeGbk, gbkMissingChars } from "../src/app/editor/business/contour/export/gbk";
import { calibrationOf, checkSize, partShapeOf, signedArea, sizeTolMm } from "../src/app/editor/business/contour/export/geometry";
import { annotationLines, textHeightOf } from "../src/app/editor/business/contour/export/annotate";
import { fileBaseOf, layerNameOf, modelCodeOf, uniqueFileName, zipFileNameOf } from "../src/app/editor/business/contour/export/naming";
import { planContourDxf, planSummary } from "../src/app/editor/business/contour/export/exportContourDxf";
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

/* ═════ 4. 几何：摆正 → 外框 → 等比出 mm → 与参考尺寸核对（GB-16）═════ */
{
    /* mk 默认卡上 600×400；像素 300×200 → 比例 = 参考长边 600 ÷ 几何长边 300 = 2 */
    const r1 = partShapeOf(mk(rectPx(300, 200)));
    ok("4.1 轴对齐矩形成功", r1.ok);
    if (r1.ok) {
        const bb = bboxOf(r1.shape.outer);
        ok("4.2 外框 600×400", near(bb.w, 600) && near(bb.h, 400), `${bb.w}×${bb.h}`);
        ok("4.3 左下角归零", near(bb.minX, 0) && near(bb.minY, 0));
        ok("4.4 外轮廓逆时针", signedArea(r1.shape.outer) > 0);
        ok("4.5 比例来自卡上长边、核对通过", r1.shape.scaleFrom === "card" && !!r1.shape.check?.ok);
    }

    const r2 = partShapeOf(mk(rot(rectPx(300, 200), 30, { x: 250, y: 200 })));
    ok("4.6 旋转 30° 矩形成功", r2.ok);
    if (r2.ok) {
        const bb = bboxOf(r2.shape.outer);
        ok("4.7 摆正后外框 600×400", near(bb.w, 600, 1e-3) && near(bb.h, 400, 1e-3), `${bb.w}×${bb.h}`);
    }

    /* 竖放的件：像素 200×300，参考横放 600×400 → 长边沿 x */
    const r3 = partShapeOf(mk(rectPx(200, 300)));
    if (r3.ok) {
        const bb = bboxOf(r3.shape.outer);
        ok("4.8 竖放件按参考朝向出图（宽高互换）", near(bb.w, 600) && near(bb.h, 400) && !!r3.shape.check?.ok, `${bb.w}×${bb.h}`);
    } else ok("4.8 竖放件", false, r3.reason);
    const r3b = partShapeOf(mk(rectPx(300, 200)), { ref: { wMm: 400, hMm: 600, from: "row" } });
    ok("4.8b 参考竖放 → 长边沿 y（只转 90°、不镜像）", r3b.ok && near(r3b.shape.wMm, 400) && near(r3b.shape.hMm, 600) && signedArea(r3b.shape.outer) > 0);

    /* 带曲线：等比缩放，长边 = 参考长边，短边由几何决定（不再拉伸到卡上高）*/
    const curvy = mk(rectPx(300, 200), { physicalWidth: 610, physicalHeight: 400 });
    (curvy.points as unknown as Array<{ cpOut?: P; cpIn?: P }>)[0].cpOut = { x: 100, y: -60 };
    (curvy.points as unknown as Array<{ cpOut?: P; cpIn?: P }>)[1].cpIn = { x: -100, y: -60 };
    const r4 = partShapeOf(curvy);
    if (r4.ok) {
        const bb = bboxOf(r4.shape.outer);
        ok("4.9 曲线件长边 = 参考长边 610", near(Math.max(bb.w, bb.h), 610, 1e-6), `${bb.w}×${bb.h}`);
        ok("4.10 曲线被采样（点数 > 锚点）", r4.shape.outer.length > 4);
    } else ok("4.9 曲线件", false, r4.reason);

    /* 孔：顺时针、在外框内 */
    const r5 = partShapeOf(mk(rectPx(300, 200), {}, [rectPx(50, 50, 150, 150)]));
    if (r5.ok) {
        ok("4.11 孔数量", r5.shape.holes.length === 1);
        const h = r5.shape.holes[0];
        ok("4.12 孔顺时针", signedArea(h) < 0);
        const hb = bboxOf(h);
        ok("4.13 孔在外框内", hb.minX > 0 && hb.minY > 0 && hb.minX + hb.w < 600 && hb.minY + hb.h < 400);
        ok("4.14 孔按同一比例缩放（50px→100mm）", near(hb.w, 100) && near(hb.h, 100), `${hb.w}×${hb.h}`);
    } else ok("4.11 孔", false, r5.reason);

    /* 圆角：排版与导出同一份几何（旧排版路径不认圆角）*/
    const r6 = partShapeOf(mk(rectPx(300, 200), { cornerRadius: 20 }));
    ok("4.15 圆角被采样", r6.ok && r6.shape.outer.length > 8, r6.ok ? String(r6.shape.outer.length) : r6.reason);
    if (r6.ok) {
        const bb = bboxOf(r6.shape.outer);
        ok("4.16 圆角件外框 600×400", near(bb.w, 600) && near(bb.h, 400), `${bb.w}×${bb.h}`);
    }

    /* ★ 几何与参考对不上：照几何出（不拉伸），核对里标出差多少 */
    const r7 = partShapeOf(mk(rectPx(300, 200), { physicalWidth: 600, physicalHeight: 300 }));
    ok("4.17 超容差：几何 600×400 不被拉成 600×300", r7.ok && near(r7.shape.wMm, 600) && near(r7.shape.hMm, 400), r7.ok ? `${r7.shape.wMm}×${r7.shape.hMm}` : r7.reason);
    ok("4.17b 核对：短边差 +100、标不通过", r7.ok && !!r7.shape.check && !r7.shape.check.ok && r7.shape.check.longOk && near(r7.shape.check.diffShort, 100));

    /* 比例来源 */
    const f1 = partShapeOf(mk(rectPx(300, 200), { physicalWidth: 0 }));
    ok("4.18 没校准 + 没参考尺寸 → uncalibrated（绝不把像素当 mm）", !f1.ok && f1.reason === "uncalibrated");
    const c1 = partShapeOf(mk(rectPx(300, 200), { physicalWidth: 0 }), { mmPerPx: 2 });
    ok("4.18b 有本图校准 → 按校准出 600×400，无参考不核对", c1.ok && c1.shape.scaleFrom === "calibration" && near(c1.shape.wMm, 600) && c1.shape.check === null);
    const c2 = partShapeOf(mk(rectPx(300, 200)), { mmPerPx: 2.1, ref: { wMm: 600, hMm: 400, from: "row" } });
    ok("4.18c 校准优先：长短边都只核对（630 vs 600 超 ±2%/±3mm）", c2.ok && c2.shape.scaleFrom === "calibration" && near(c2.shape.wMm, 630) && !!c2.shape.check && !c2.shape.check.longOk);
    const f2 = partShapeOf(mk([{ x: 0, y: 0 }, { x: 1, y: 1 }]));
    ok("4.19 点不足", !f2.ok && f2.reason === "noGeometry");
    const f3 = partShapeOf(mk(rectPx(300, 200)), { ref: null });
    ok("4.19b ref=null 明确不用卡上 → uncalibrated", !f3.ok && f3.reason === "uncalibrated");
    const r8 = partShapeOf(mk(rectPx(300, 200)), { ref: { wMm: 800, hMm: 200, from: "row" } });
    ok("4.19c 行尺寸优先于卡上：长边 800、短边 533.3 标不通过", r8.ok && r8.shape.scaleFrom === "row" && near(r8.shape.wMm, 800) && near(r8.shape.hMm, 1600 / 3, 1e-6) && !r8.shape.check!.ok);

    /* 容差 = max(±2%, ±3mm)，长对长、短对短 */
    ok("4.20 容差：100mm → 3mm；1000mm → 20mm", near(sizeTolMm(100), 3) && near(sizeTolMm(1000), 20));
    ok("4.21 边界：短边 +3 通过、+3.1 不通过", checkSize(1000, 103, { wMm: 1000, hMm: 100, from: "row" }).ok && !checkSize(1000, 103.1, { wMm: 1000, hMm: 100, from: "row" }).ok);
    ok("4.22 长边 +20 通过（2%）", checkSize(1020, 100, { wMm: 1000, hMm: 100, from: "row" }).ok);
    ok("4.23 宽高互换算对上", checkSize(200, 800, { wMm: 800, hMm: 200, from: "row" }).ok);

    /* ★ 2026-11-25 精细版最小外接矩形：细长件旋转 0.5° 也量准 */
    const slim = mk(rot(rectPx(1000, 100), 0.5, { x: 600, y: 150 }), { physicalWidth: 1000, physicalHeight: 100 });
    const s5 = partShapeOf(slim);
    if (s5.ok) {
        const bb = bboxOf(s5.shape.outer);
        ok("4.24 ★细长件转 0.5°：外框 1000×100、核对通过", near(bb.w, 1000, 1e-3) && near(bb.h, 100, 0.05) && !!s5.shape.check?.ok, `${bb.w}×${bb.h}`);
    } else ok("4.24 细长件", false, s5.reason);
    const a7 = partShapeOf(mk(rot(rectPx(300, 200), 37.3, { x: 250, y: 200 })));
    ok("4.25 任意角度（37.3°）→ 600×400", a7.ok && near(a7.shape.wMm, 600, 1e-3) && near(a7.shape.hMm, 400, 1e-3), a7.ok ? `${a7.shape.wMm}×${a7.shape.hMm}` : a7.reason);

    /* 本图校准 = 长边实际 mm ÷ 摆正后长边 px */
    ok("4.26 calibrationOf：长边 300px = 600mm → 2", near(calibrationOf(mk(rectPx(300, 200)), 600) ?? 0, 2));
    ok("4.27 斜放同样量长边", near(calibrationOf(mk(rot(rectPx(300, 200), 30, { x: 250, y: 200 })), 600) ?? 0, 2, 1e-6));
    ok("4.28 长边 ≤0 → null", calibrationOf(mk(rectPx(300, 200)), 0) === null);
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
    const lines = annotationLines({ partName: "9MM夹板" }, "靠背", { areaMm2: 240000, wMm: 600, hMm: 400 }, 2, "m2");
    ok("6.1 四行内容", JSON.stringify(lines) === JSON.stringify(["9MM夹板", "靠背: 60.0x40.0 cm", "Qty: 2", "Area: 0.24 m2"]), JSON.stringify(lines));
    ok("6.2 无物料名 → 三行", annotationLines({}, "x", { areaMm2: 0, wMm: 1, hMm: 1 }, 1, "m2").length === 3);
    ok("6.3 字高 = min×0.04", near(textHeightOf(600, 400), 16));
    ok("6.4 ft2", annotationLines({}, "x", { areaMm2: 1e6, wMm: 1, hMm: 1 }, 1, "ft2")[2] === "Area: 10.76 sq ft");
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
    ok("7.7 超容差点名（几何 600×400 vs 卡上 600×300）", plan.sizeMismatch.length === 1 && near(plan.sizeMismatch[0].check.diffShort, 100));
    const sum = planSummary(plan);
    ok("7.8 汇总含各项", /已导出 3 个 DXF/.test(sum) && /已隐藏 1/.test(sum) && /没有尺寸（未校准、无行尺寸） 1/.test(sum) && /未绑定行 1/.test(sum) && /超出容差/.test(sum), sum);

    const single = planContourDxf([mk(rectPx(300, 200), { partName: "12MM" })], { modelNumber: "KS1" });
    ok("7.9 单桶直接 .dxf", single.downloadName === "12MM.dxf");
    const none = planContourDxf([mk(rectPx(300, 200), { visible: false })]);
    ok("7.10 全部跳过 → 无文件", none.files.length === 0 && none.downloadName === "");

    /* 复制件横向间距 1.3×件宽：第 2 件最左点 = 600×1.3 */
    const cp = planContourDxf([mk(rectPx(300, 200), { partName: "A", copyCount: 2 })]);
    const xs = [...text(cp.files[0].bytes).matchAll(/\n10\n([-\d.]+)\n/g)].map((m) => Number(m[1]));
    ok("7.11 复制件间距 1.3×宽", xs.includes(780), JSON.stringify(xs.slice(0, 12)));

    /* ★ GB-16 卡片给的 partOf：件数 = 行合计、比例 = 本图校准（与排版同口径）*/
    const po = planContourDxf([mk(rectPx(300, 200), { partName: "B", copyCount: 1, physicalWidth: 0 })], {
        partOf: () => ({ opts: { mmPerPx: 2, ref: { wMm: 600, hMm: 400, from: "row" } }, qty: 4 }),
    });
    ok("7.12 partOf：件数按行合计 4、按校准出形", po.files.length === 1 && po.files[0].pieces === 4 && po.sizeMismatch.length === 0, JSON.stringify(po.skipped));
    ok("7.13 标注写几何尺寸", /: 60\.0x40\.0 cm/.test(text(po.files[0].bytes)) && /Qty: 4/.test(text(po.files[0].bytes)));
}

const GROUP_LABEL: Record<string, string> = { "1": "字节格式", "2": "GBK", "3": "与源项目对拍", "4": "几何", "5": "命名", "6": "文字", "7": "编排" };
for (const [g, s] of [...groups].sort(([a], [b]) => Number(a) - Number(b))) {
    console.log(`  ${s.fail ? "✗" : "✓"} ${g} ${GROUP_LABEL[g] ?? ""}：${s.pass} 通过${s.fail ? ` / ${s.fail} 失败` : ""}`);
}
console.log(`\n轮廓导出 DXF：${pass} 通过 / ${fails.length} 失败`);
for (const f of fails) console.log(`  ✗ ${f}`);
if (fails.length) process.exit(1);
