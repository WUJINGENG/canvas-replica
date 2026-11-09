/**
 * 断言脚本 —— 证明「排版参数构造层」符合后端契约。
 *
 * 为什么必须写：项目规则要求"改完用什么断言证明它对了"，不接受"我看了一下没问题"。
 * 每条断言都对应后端源码的一行（写在 evidence 里），断言值是照那一行**推**出来的。
 *
 * 运行：npm run assert:layout（见 package.json）
 */
import {
    buildNestingRequest,
    hash32,
    modeOf,
    paramsHashOf,
    partsHashOf,
    rotationsOf,
} from "../src/app/editor/business/layout/params";
import type { BusinessLayoutParams } from "../src/app/editor/business/types";
import type { LayoutGroup, LayoutPart } from "../src/app/editor/business/flow/queries";

let pass = 0;
const failures: string[] = [];

function eq(name: string, actual: unknown, expected: unknown, evidence: string): void {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expected);
    if (a === b) pass += 1;
    else failures.push(`${name}\n    实际=${a}\n    期望=${b}\n    依据=${evidence}`);
}

function ok(name: string, cond: boolean, evidence: string): void {
    if (cond) pass += 1;
    else failures.push(`${name}\n    条件不成立\n    依据=${evidence}`);
}

/** 基准参数（用户口径 2026-11-09：间隙默认 1）*/
const P = (over: Partial<BusinessLayoutParams> = {}): BusinessLayoutParams => ({
    engine: "sparrow",
    containerKind: "sheet",
    binWidth: 1220,
    binLength: 2440,
    rotations: "free",
    spacing: 1,
    margin: 5,
    timeLimitSec: 30,
    sets: 1,
    ...over,
});

/** 造一个零件（正方形，10×10mm）*/
function part(rid: string, qty = 1, pieceKey = `k-${rid}`): LayoutPart {
    return {
        rid,
        name: rid,
        size: "10*10",
        qty,
        points: [
            [0, 0],
            [10, 0],
            [10, 10],
            [0, 10],
        ],
        pieceKey,
    };
}

function group(parts: LayoutPart[]): LayoutGroup {
    return {
        category: "板材A",
        parts,
        totalQty: parts.reduce((n, p) => n + p.qty, 0),
        missingGeo: parts.filter((p) => !p.points).length,
    };
}

/* ══════════════ ① 旋转档映射 ══════════════ */
/* 依据：sparrowNativeService.js:328-333 resolveOrientation 只认 {kind:'continuous'} 或
   {kind:'discrete', angles}；默认分支是 [0,90,180,270]。 */
eq("free → continuous", rotationsOf("free"), { kind: "continuous" }, "sparrowNativeService.js:328");
eq(
    "quarter → [0,90,180,270]",
    rotationsOf("quarter"),
    { kind: "discrete", degrees: [0, 90, 180, 270] },
    "sparrowNativeService.js:333",
);
eq(
    "half → [0,180]",
    rotationsOf("half"),
    { kind: "discrete", degrees: [0, 180] },
    "源项目 App.tsx:1242 半圈档",
);
eq("none → [0]", rotationsOf("none"), { kind: "discrete", degrees: [0] }, "源项目 App.tsx:1244 固定0°");

/* ══════════════ ② 容器形态 → mode ══════════════ */
/* 依据：nestingStreamController.js:59-60 `useNestfab = engine==='nestfab' && body.mode==='sheets'`
   —— 只有 'sheets' 才可能走 NestFab；'strip' 一定走 sparrow。 */
eq("sheet → sheets", modeOf("sheet"), "sheets", "nestingStreamController.js:59");
eq("strip → strip", modeOf("strip"), "strip", "nestingStreamController.js:59");
eq("outline → sheets", modeOf("outline"), "sheets", "容器模式也是 sheets（nestfabStreamService.js:98-101）");

/* ══════════════ ③ 正常路径：字段名必须与后端一致 ══════════════ */
{
    const built = buildNestingRequest({ params: P(), group: group([part("r1", 2), part("r2", 1)]) });
    ok("正常构造成功", built.ok, "应无校验错误");
    if (built.ok) {
        const req = built.request as unknown as Record<string, unknown>;
        /* ★ 后端两个引擎的边距字段都叫 edgeSpacingMm（sparrowNativeService.js:372 / nestfabStreamService.js:87）*/
        eq("边距字段名 = edgeSpacingMm", typeof req.edgeSpacingMm, "number", "nestfabStreamService.js:87");
        ok("不出现 margin 字段", !("margin" in req), "后端 stream 版没有 margin 字段");
        eq("spacing 传原值", req.spacing, 1, "用户口径 2026-11-09：间隙默认 1");
        /* 边距值映射（UI 的「边距（mm）」= params.margin → 请求 edgeSpacingMm）*/
        eq("边距值映射", req.edgeSpacingMm, 5, "params.margin=5 → edgeSpacingMm=5（params.ts:255）");
        eq("mode = sheets", req.mode, "sheets", "nestingStreamController.js:59");
        /* 零件按 rid 排序（后端返回入参下标，顺序必须可复现）*/
        eq(
            "parts 按 rid 排序",
            (req.parts as { name: string }[]).map((p) => p.name),
            ["r1", "r2"],
            "结果身份 = 入参下标（sparrowNativeService.js:183）",
        );
        eq("ridByIndex 与 parts 同序", built.ridByIndex, ["r1", "r2"], "反查表必须同序");
        /* sets=1 时 qty 原样 */
        eq(
            "sets=1 时 qty 不放大",
            (req.parts as { qty: number }[]).map((p) => p.qty),
            [2, 1],
            "源项目 applyBatches = 数量 × 套数（App.tsx:1223）",
        );
    }
}

/* ══════════════ ④ sets 放大件数 ══════════════ */
{
    const built = buildNestingRequest({ params: P({ sets: 3 }), group: group([part("r1", 2)]) });
    if (built.ok) {
        eq(
            "sets=3 时 qty = 2×3",
            (built.request.parts[0] as { qty: number }).qty,
            6,
            "源项目 App.tsx:1223「套数 = 每个零件的数量 × N」",
        );
    }
}

/* ══════════════ ⑤ 校验：后国会 throw 的输入必须提前拦 ══════════════ */
/* A3 板材尺寸：sparrowNativeService.js:371 */
{
    const built = buildNestingRequest({ params: P({ binWidth: 0 }), group: group([part("r1")]) });
    ok("A3 板宽=0 被拦", !built.ok, "sparrowNativeService.js:371 板材尺寸无效");
}
/* A1 边距过大：sparrowNativeService.js:373 */
{
    const built = buildNestingRequest({ params: P({ margin: 700 }), group: group([part("r1")]) });
    ok("A1 边距过大被拦", !built.ok, "sparrowNativeService.js:373 binWidth-2*edge>0");
}
/* A2 间隙过大：同上口径 */
{
    const built = buildNestingRequest({ params: P({ spacing: 700 }), group: group([part("r1")]) });
    ok("A2 间隙过大被拦", !built.ok, "sparrowNativeService.js:346 spacing 兼作到边缘距离");
}
/* A6 没零件 */
{
    const built = buildNestingRequest({ params: P(), group: null });
    ok("A6 无零件被拦", !built.ok, "sparrowNativeService.js:397 没有可排样的零件");
}
/* A5 零件比板大：sparrowNativeService.js:437 */
{
    const big: LayoutPart = {
        ...part("r1"),
        points: [
            [0, 0],
            [9999, 0],
            [9999, 9999],
            [0, 9999],
        ],
    };
    const built = buildNestingRequest({ params: P(), group: group([big]) });
    ok("A5 零件超板被拦", !built.ok, "sparrowNativeService.js:437 sparrow 未产出可行解");
}
/* A10 总件数上限 */
{
    const built = buildNestingRequest({ params: P(), group: group([part("r1", 600)]) });
    ok("A10 总件数>500 被拦", !built.ok, "源项目 App.tsx:1219-1223 总副本数不能超过 500");
}
/* nestfab + strip 必须拒绝（不能静默降级）*/
{
    const built = buildNestingRequest({
        params: P({ engine: "nestfab", containerKind: "strip" }),
        group: group([part("r1")]),
    });
    ok("nestfab+strip 被拒绝", !built.ok, "nestingStreamController.js:61-63 会静默回退 sparrow");
}
/* outline 但没容器 */
{
    const built = buildNestingRequest({ params: P({ containerKind: "outline" }), group: group([part("r1")]) });
    ok("outline 无容器被拦", !built.ok, "nestfabStreamService.js:98-101 需要 containers");
}

/* ══════════════ ⑥ 指纹（加固 2/3）══════════════ */
{
    const g = group([part("r1", 1), part("r2", 2)]);
    const a = partsHashOf(g);
    /* 顺序打乱，指纹必须相同（排序后算）*/
    const b = partsHashOf(group([part("r2", 2), part("r1", 1)]));
    eq("零件指纹与顺序无关", a, b, "partsHashOf 内部 slice().sort()");
    /* 数量变了，指纹必须变 */
    const c = partsHashOf(group([part("r1", 5), part("r2", 2)]));
    ok("件数变化 → 指纹变化", a !== c, "加固 3：上游变更要能识别");
    /* 几何身份变了，指纹必须变 */
    const d = partsHashOf(group([part("r1", 1, "newkey"), part("r2", 2)]));
    ok("几何身份变化 → 指纹变化", a !== d, "pieceKey 进指纹");
}
{
    const h1 = paramsHashOf(P(), "sheets", 0);
    const h2 = paramsHashOf(P({ spacing: 2 }), "sheets", 0);
    ok("参数变化 → 参数指纹变化", h1 !== h2, "加固 2：参数改了要能识别结果过期");
    eq("同参数 → 指纹稳定", h1, paramsHashOf(P(), "sheets", 0), "指纹必须可复现");
}
eq("hash32 稳定", hash32("abc"), hash32("abc"), "FNV-1a 纯函数");

/* ══════════════ ⑦ 不规则容器透传 ══════════════ */
{
    const container = {
        label: "皮1",
        path: "uploads/hide1.dxf",
        points: [
            [0, 0],
            [500, 0],
            [500, 800],
            [0, 800],
        ] as [number, number][],
    };
    const built = buildNestingRequest({
        params: P({ engine: "nestfab", containerKind: "outline" }),
        group: group([part("r1")]),
        containers: [container],
    });
    ok("outline+nestfab 构造成功", built.ok, "走 NFB 路径");
    if (built.ok) {
        eq("containers 已透传", built.request.containers?.length, 1, "nestfabStreamService.js:98");
        eq("容器轮廓点数", built.request.containers?.[0]?.length, 4, "点串原样传");
    }
}

/* 多张容器（多张牛皮）：数组原样透传，顺序不变 */
{
    const c1 = { label: "皮1", path: "a.dxf", points: [[0, 0], [10, 0], [10, 10]] as [number, number][] };
    const c2 = { label: "皮2", path: "b.dxf", points: [[0, 0], [20, 0], [20, 20], [0, 20]] as [number, number][] };
    const built = buildNestingRequest({
        params: P({ engine: "nestfab", containerKind: "outline" }),
        group: group([part("r1")]),
        containers: [c1, c2],
    });
    ok("多张容器构造成功", built.ok, "数组透传");
    if (built.ok) {
        eq("多张容器都传了", built.request.containers?.length, 2, "顺序不变");
        eq("第2张点数", built.request.containers?.[1]?.length, 4, "各张独立");
    }
}

/* ══════════════ ⑧ 不规则容器：尺寸与边距口径（后端 override）══════════════ */
{
    const poly = {
        label: "皮1",
        path: "hide.dxf",
        points: [
            [100, 200],
            [3100, 200],
            [3100, 1700],
            [100, 1700],
        ] as [number, number][],
    };
    /* 用户填的板尺寸故意给错值（2440×1220），容器实际 bbox = 3000×1500
       → 请求里的 binLength/binWidth 必须是 3000/1500（后端 :573-574 同口径）*/
    const built = buildNestingRequest({
        params: P({ engine: "nestfab", containerKind: "outline", binWidth: 1220, binLength: 2440, margin: 5 }),
        group: group([part("r1")]),
        containers: [poly],
    });
    ok("容器模式构造成功", built.ok, "有容器即可");
    if (built.ok) {
        eq("binLength = 容器宽 3000", built.request.binLength, 3000, "sparrowNativeService.js:573 容器 w 覆盖");
        eq("binWidth = 容器高 1500", built.request.binWidth, 1500, "sparrowNativeService.js:574 容器 h 覆盖");
        eq("容器模式边距照传（A 方案）", built.request.edgeSpacingMm, 5, "用户 2026-11-09 选 A：与源项目 worker:626 一致");
    }
}

/* 多张容器：取各容器 w/h 的**最大值**（后端 :573-574 max）*/
{
    const a = { label: "皮1", path: "a.dxf", points: [[0, 0], [1000, 0], [1000, 500], [0, 500]] as [number, number][] };
    const b = { label: "皮2", path: "b.dxf", points: [[0, 0], [2000, 0], [2000, 900], [0, 900]] as [number, number][] };
    const built = buildNestingRequest({
        params: P({ engine: "nestfab", containerKind: "outline" }),
        group: group([part("r1")]),
        containers: [a, b],
    });
    if (built.ok) {
        eq("多张取最大宽 2000", built.request.binLength, 2000, "max(w)");
        eq("多张取最大高 900", built.request.binWidth, 900, "max(h)");
    } else {
        ok("多张容器应构造成功", false, built.error);
    }
}

/* 板材模式仍然用用户填的尺寸（不能被容器逻辑污染）*/
{
    const built = buildNestingRequest({
        params: P({ engine: "nestfab", containerKind: "sheet", binWidth: 1220, binLength: 2440, margin: 5 }),
        group: group([part("r1")]),
    });
    if (built.ok) {
        eq("板材模式 长=2440", built.request.binLength, 2440, "用户填的值；长边放 x");
        eq("板材模式 宽=1220", built.request.binWidth, 1220, "用户填的值");
        eq("板材模式边距照传", built.request.edgeSpacingMm, 5, "非容器模式不被清零");
    }
}

/* ══════════════ ⑧ 容器存在 → 强制走容器（源项目 solver.worker.ts:363-364）══════════════ */
{
    const poly = {
        label: "皮1",
        path: "hide.dxf",
        points: [[0, 0], [3000, 0], [3000, 1500], [0, 1500]] as [number, number][],
    };
    /* 关键：下拉还是「板材」（containerKind="sheet"），但已经导入了容器
       → 必须照源项目 `isSheets = NESTING_MODE==='sheets' || useContainer` 强制成容器口径。
       不这样做就是源项目 bridge.ts:106-111 记过的现象：后端按矩形排、画布画轮廓 → 零件飘在轮廓外。*/
    const built = buildNestingRequest({
        params: P({ containerKind: "sheet", binWidth: 1000, binLength: 2000, margin: 5 }),
        group: group([part("r1")]),
        containers: [poly],
    });
    ok("容器存在就强制（不报错）", built.ok, "抽屉选板材也走容器");
    if (built.ok) {
        eq("mode 强制 sheets", built.request.mode, "sheets", "worker:364");
        eq("containers 必发", built.request.containers?.length, 1, "worker:650");
        eq("尺寸取容器 bbox 宽", built.request.binLength, 3000, "worker:573 同口径");
        eq("尺寸取容器 bbox 高", built.request.binWidth, 1500, "worker:574 同口径");
        eq("边距照传（A 方案）", built.request.edgeSpacingMm, 5, "用户 2026-11-09 选 A：与源项目等价");
    }
}

/* ══════════════ ⑨ 坐标框统一：零件与容器都必须归零（NestFab NFB 要求）══════════════ */
{
    /* 零件故意给 DXF 绝对坐标（1200..1400），容器给中心坐标（-900..900）*/
    const absPart = {
        rid: "r1",
        qty: 1,
        points: [[1200, 800], [1400, 800], [1400, 950], [1200, 950]] as [number, number][],
    };
    const centered = {
        label: "皮1",
        path: "hide.dxf",
        points: [[-900, -1300], [900, -1300], [900, 1300], [-900, 1300]] as [number, number][],
    };
    const built = buildNestingRequest({
        params: P({ engine: "nestfab", containerKind: "outline" }),
        group: group([absPart]),
        containers: [centered],
    });
    ok("构造成功", built.ok, built.ok ? "" : "应成功");
    if (built.ok) {
        const pp = built.request.parts[0].points;
        eq("零件点已归零 minX", Math.min(...pp.map((q) => q[0])), 0, "nestfabNfbService.js:51-54 同一坐标框");
        eq("零件点已归零 minY", Math.min(...pp.map((q) => q[1])), 0, "同上");
        const cp = built.request.containers![0];
        eq("容器点已归零 minX", Math.min(...cp.map((q) => q[0])), 0, "App.tsx:135 同口径");
        eq("容器点已归零 minY", Math.min(...cp.map((q) => q[1])), 0, "同上");
        eq("容器 bbox 宽 1800", Math.max(...cp.map((q) => q[0])), 1800, "平移不改形状");
        eq("binLength = 1800", built.request.binLength, 1800, "worker:573");
        eq("binWidth = 2600", built.request.binWidth, 2600, "worker:574");
    }
}

/* ══════════════ 汇总 ══════════════ */
console.log(`\n通过 ${pass} 条`);
if (failures.length) {
    console.error(`失败 ${failures.length} 条：\n`);
    for (const f of failures) console.error(`  ✗ ${f}\n`);
    process.exit(1);
}
console.log("全部断言通过 ✅");
