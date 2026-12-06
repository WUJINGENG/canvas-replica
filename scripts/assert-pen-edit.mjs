/**
 * assert-pen-edit.mjs —— 钢笔编辑态的几何 / 命中 / 回写断言（GB-15，2026-11-26）
 *
 * 覆盖：
 *   一、geometry 路径编辑（插点保形、删点、尖角⇄平滑、平移）
 *   二、hitTest（全局最近、手柄优先、线段最低、隐藏手柄不可点、半径随缩放）
 *   三、commitContour（可编辑判据 editBlockReason、锚点⇄points 往返）
 *   四、编辑回写走 writeback.applyContourGeometry（四份派生数据同步、闭合态不变、身份字段不丢）
 *   五、自动提取的轮廓（用户 2026-11-26：也能编辑）—— 平滑标记以 point.type 为准、回写不改未动点的类型
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, unlinkSync, writeFileSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const ENTRY = join(HERE, "_pen-edit-entry.ts");
const OUT = join(HERE, "_pen-edit.mjs");
writeFileSync(
    ENTRY,
    [
        'export * as G from "../src/app/editor/business/pen/geometry";',
        'export * as H from "../src/app/editor/business/pen/hitTest";',
        'export * as C from "../src/app/editor/business/pen/commitContour";',
        'export * as W from "../src/app/editor/business/contour/writeback";',
        'export * as D from "../src/app/editor/business/pen/draft";',
    ].join("\n"),
);
/* 第二个入口：拉直算法（带孔刚体旋转的断言要用） */
const ENTRY2 = join(HERE, "_pen-edit-edge.ts");
const OUT2 = join(HERE, "_pen-edit-edge.mjs");
writeFileSync(ENTRY2, 'export { alignContourToEdge } from "../src/app/editor/business/contour/algo/edge";');
try {
    execFileSync("npx", ["esbuild", ENTRY2, "--bundle", "--platform=node", "--format=esm", `--outfile=${OUT2}`, "--alias:@=./src"], {
        cwd: ROOT,
        stdio: "pipe",
        shell: true,
    });
} finally {
    if (existsSync(ENTRY2)) unlinkSync(ENTRY2);
}
try {
    execFileSync("npx", ["esbuild", ENTRY, "--bundle", "--platform=node", "--format=esm", `--outfile=${OUT}`, "--alias:@=./src"], {
        cwd: ROOT,
        stdio: "pipe",
        shell: true,
    });
} finally {
    if (existsSync(ENTRY)) unlinkSync(ENTRY);
}
const { G, H, C, W, D } = await import(pathToFileURL(OUT).href);
if (existsSync(OUT) && !process.env.KEEP_PEN) unlinkSync(OUT);
/* OUT2（拉直算法）在第六组用到后再删，见文件末尾 */

const results = [];
let group = "";
const setGroup = (g) => (group = g);
const eq = (a, b, label) => results.push({ group, label, pass: JSON.stringify(a) === JSON.stringify(b), actual: a, expected: b });
const ok = (c, label) => results.push({ group, label, pass: !!c, actual: c, expected: true });
const near = (a, b, label, tol = 1e-6) => results.push({ group, label, pass: Math.abs(a - b) <= tol, actual: a, expected: `${b} ±${tol}` });

/* ══════════════ 一、geometry 路径编辑 ══════════════ */
setGroup("一、geometry 路径编辑");
const curve = [
    { x: 0, y: 0, cpOut: { x: 30, y: -40 } },
    { x: 100, y: 0, cpIn: { x: -30, y: -40 } },
];
{
    /* 插点保形：插入前后在同一参数位置采样，最大偏差 < 1e-6 */
    const t = 0.3;
    const next = G.insertAnchorOnSegment(curve, 0, t);
    eq(next.length, 3, "插点后 3 个点");
    let maxErr = 0;
    for (let k = 0; k <= 20; k += 1) {
        const u = k / 20;
        const orig = G.pointOnSegment(curve, 0, u);
        const seg = u <= t ? 0 : 1;
        const local = u <= t ? u / t : (u - t) / (1 - t);
        const now = G.pointOnSegment(next, seg, local);
        maxErr = Math.max(maxErr, Math.hypot(orig.x - now.x, orig.y - now.y));
    }
    near(maxErr, 0, "★插点后曲线形状不变（de Casteljau，20 处采样）", 1e-6);
    ok(!!next[1].cpIn && !!next[1].cpOut, "★曲线段插点 → 新点有两侧柄");
}
{
    const line = [{ x: 0, y: 0 }, { x: 100, y: 0 }];
    const next = G.insertAnchorOnSegment(line, 0, 0.5);
    eq(next[1], { x: 50, y: 0 }, "★直线段插点 → 无柄点（不凭空造柄）");
    eq(next[0], { x: 0, y: 0 }, "直线段两端不被写上柄");
}
{
    const sq = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
    const next = G.insertAnchorOnSegment(sq, 3, 0.5);
    eq(next[4], { x: 0, y: 50 }, "闭合路径：在末点→首点那段插点");
    eq(G.removeAnchors(sq, true, [1]).length, 3, "删 1 点 → 3 点");
    eq(G.removeAnchors(sq, true, [1, 2]), null, "★闭合路径删到 < 3 → null（拒绝）");
    eq(G.removeAnchors(sq.slice(0, 2), false, [0]), null, "开放路径删到 < 2 → null");
    eq(G.translateAnchors(sq, [0, 2], 5, -5).map((p) => [p.x, p.y]), [[5, -5], [100, 0], [105, 95], [0, 100]], "平移只动选中点");
}
{
    const sq = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
    const sm = G.toggleAnchorSmooth(sq, true, 1);
    ok(G.isSmoothAnchor(sm[1]), "★尖角 → 平滑（对称柄）");
    near(Math.hypot(sm[1].cpOut.x, sm[1].cpOut.y), 100 / 3, "柄长 = 较近邻点距离的 1/3", 1e-9);
    eq(G.toggleAnchorSmooth(sm, true, 1)[1], { x: 100, y: 0 }, "★平滑 → 尖角（去柄）");
    const open = G.toggleAnchorSmooth([{ x: 0, y: 0 }, { x: 90, y: 0 }], false, 0);
    eq(open[0].cpOut, { x: 30, y: 0 }, "开放路径端点：沿唯一那段方向");
    const degenerate = [{ x: 5, y: 5 }, { x: 5, y: 5 }];
    eq(G.toggleAnchorSmooth(degenerate, false, 0), degenerate, "邻点重合（零长段）→ 原样返回");
    ok(!G.isSmoothAnchor({ x: 0, y: 0, cpIn: { x: -10, y: 0 }, cpOut: { x: 30, y: 0 } }), "反向但不等长 → 不算平滑（判据 L211339）");
}
{
    const n = G.nearestOnSegment([{ x: 0, y: 0 }, { x: 0, y: 0 }], 0, { x: 3, y: 4 });
    near(n.dist, 5, "零长度段求最近点不出 NaN");
    /* 直线段：精确投影 + 线性 t，插点正好落在鼠标投影处（不是贝塞尔参数位置）*/
    const line = [{ x: 0, y: 0 }, { x: 100, y: 0 }];
    const hit = G.nearestOnSegment(line, 0, { x: 25, y: 3 });
    near(hit.t, 0.25, "★直线段最近点 t = 线性比例 0.25");
    eq(G.insertAnchorOnSegment(line, 0, hit.t)[1], { x: 25, y: 0 }, "★直线段插点落在鼠标投影处 (25,0)");
    /* 曲线上插的点：两柄共线不等长 → 显式标成平滑（拖柄时对侧联动）*/
    const mid = G.insertAnchorOnSegment(curve, 0, 0.3)[1];
    eq(mid.smooth, true, "★曲线段插点 → smooth=true（共线柄，长度不等也算平滑）");
    ok(G.isSmoothAnchor(mid), "插出的曲线点 isSmoothAnchor = true");
}

/* ══════════════ 二、hitTest ══════════════ */
setGroup("二、hitTest");
{
    /* 审计原问题：点 0 的柄离鼠标 6、点 1 的锚点离鼠标 1 —— 旧版按顺序返回点 0 的柄 */
    const pts = [{ x: 0, y: 0, cpOut: { x: 50, y: 0 } }, { x: 55, y: 0 }];
    const hit = H.hitTest(pts, false, { x: 56, y: 0 }, 7);
    eq([hit.kind, hit.index], ["anchor", 1], "★取全局最近（不是按点顺序第一个）");
}
{
    const pts = [{ x: 0, y: 0, cpOut: { x: 4, y: 0 } }, { x: 100, y: 0 }];
    const hit = H.hitTest(pts, false, { x: 2, y: 0 }, 7);
    eq(hit.kind, "handle", "★手柄与锚点等距 → 手柄优先（画在上层）");
    const seg = H.hitTest([{ x: 0, y: 0 }, { x: 100, y: 0 }], false, { x: 50, y: 3 }, 7, { segments: true });
    eq([seg.kind, seg.index], ["segment", 0], "都没命中才看线段");
    near(seg.t, 0.5, "线段命中带参数 t", 1e-3);
    eq(H.hitTest([{ x: 0, y: 0 }, { x: 100, y: 0 }], false, { x: 50, y: 3 }, 7), null, "不传 segments → 不命中线段（绘制态）");
    const hidden = H.hitTest(pts, false, { x: 4, y: 0 }, 1.5, { handleVisible: () => false });
    eq(hidden, null, "★看不见的手柄点不中");
}
{
    near(H.hitRadius(1), 7, "zoom 1 → 7");
    near(H.hitRadius(4), 1.75, "★zoom 4 → 1.75 图像单位（屏幕上仍是 7px）");
    const cands = [
        { id: "a", points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], closed: false },
        { id: "b", points: [{ x: 0, y: 10 }, { x: 100, y: 10 }], closed: false },
    ];
    eq(H.pickContourAt(cands, { x: 50, y: 8 }, 7), "b", "点轮廓 → 取最近那条");
    eq(H.pickContourAt(cands, { x: 50, y: 60 }, 7), null, "离得远 → 不选");
    eq(H.anchorsInRect(cands[0].points, { x: 110, y: 5 }, { x: 50, y: -5 }), [1], "框选（两角任意顺序）");
}

/* ══════════════ 三、commitContour ══════════════ */
setGroup("三、commitContour");
{
    const drawn = C.commitPenContour([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }], true);
    eq(C.editBlockReason(drawn), null, "★钢笔新建的轮廓 → 可编辑");
    eq(C.editBlockReason({ id: "x", label: "轮廓 1", points: [{ x: 0, y: 0 }, { x: 1, y: 1 }], holes: [] }), null, "★自动提取的轮廓 → 可编辑（用户 2026-11-26）");
    const synth = C.commitPenContour([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }], true, { label: "侧板", partRowId: "r1" });
    eq(C.editBlockReason(synth), null, "用料表生成的矩形 → 也可编辑");
    ok(/锁定/.test(C.editBlockReason({ ...drawn, locked: true })), "★锁定 → 拒绝并说原因");
    /* 带孔：2026-12-01 起**可编辑**（用户：「孔要动啊，是同一个轮廓」）——
       孔作为独立子路径进编辑态，见第六组。这里锁住"不再拒绝"。 */
    eq(C.editBlockReason({ ...drawn, holes: [[{ x: 1, y: 1 }]] }), null, "★带孔 → 可编辑（不再拒绝）");
    ok(/布尔/.test(C.editBlockReason({ ...drawn, isBoolGroup: true })), "布尔组 → 拒绝");
    ok(/布尔/.test(C.editBlockReason({ ...drawn, parentGroupId: "g1" })), "布尔组内子轮廓 → 拒绝");
    /* ★ GB-16 P6：轮廓的 rotation / flip 死字段已删（从来没人写），零件朝向归排版卡（D6 partOverrides）→ 不再据此拦编辑 */
    eq(C.editBlockReason({ ...drawn, rotation: 30, flipX: true }), null, "★P6 旋转 / 翻转不是轮廓字段 → 不拦编辑");
    ok(!!C.editBlockReason({ id: "p", points: [{ x: 0, y: 0 }], holes: [] }), "少于 2 点 → 拒绝");
    const anchors = [{ x: 0, y: 0, cpOut: { x: 10, y: 0 } }, { x: 50, y: 0, cpIn: { x: -10, y: 0 }, cpOut: { x: 10, y: 0 } }, { x: 100, y: 0 }];
    const pts = C.anchorsToContourPoints(anchors);
    eq(pts.map((p) => p.type), ["corner", "smooth", "corner"], "草稿点：对称柄 → smooth，其余 corner");
    eq(
        C.penAnchorsOf({ points: pts }),
        [
            { x: 0, y: 0, smooth: false, cpOut: { x: 10, y: 0 } },
            { x: 50, y: 0, smooth: true, cpIn: { x: -10, y: 0 }, cpOut: { x: 10, y: 0 } },
            { x: 100, y: 0, smooth: false },
        ],
        "★points → 锚点：带上 point.type 换来的显式 smooth",
    );
    eq(C.anchorsToContourPoints(C.penAnchorsOf({ points: pts })), pts, "★锚点 ⇄ points 往返不丢不增（type 原样）");
}

/* ══════════════ 四、编辑回写（writeback）══════════════ */
setGroup("四、编辑回写");
{
    const base = C.commitPenContour([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }], true, { partName: "后片", copyCount: 2 });
    const moved = C.penAnchorsOf(base).map((a, i) => (i === 1 ? { ...a, x: 120 } : a));
    const [out] = W.applyContourGeometry([base], base.id, { points: C.anchorsToContourPoints(moved) });
    eq(out.points.map((p) => [p.x, p.y]), [[0, 0], [120, 0], [100, 100]], "points 已更新");
    ok(JSON.stringify(out._pathContent).includes("120"), "★_pathContent 同步重算（排版/导出读它）");
    eq(out._penSmoothPoints.length, 3, "平滑标记与 points 等长");
    ok(out.rect && out.rect.width !== base.rect.width, "rect 重算");
    eq(W.contourIsClosed(out), true, "闭合态不变");
    eq([out.id, out.partName, out.copyCount], [base.id, "后片", 2], "★身份字段（id/名称/件数）不丢");
}

/* ══════════════ 五、自动提取的轮廓 ══════════════ */
setGroup("五、自动提取的轮廓");
{
    /* 自动提取的形态：convertToBezierPoints(ext, false) —— 全是无柄 corner 点；绑了行、有物理尺寸 */
    const poly = [
        { x: 10, y: 10 },
        { x: 210, y: 10 },
        { x: 210, y: 110 },
        { x: 110, y: 160 },
        { x: 10, y: 110 },
    ].map((p) => ({ ...p, type: "corner" }));
    const [ex] = W.applyContourGeometry(
        [{ id: "ex1", label: "轮廓 1", points: poly, holes: [], partRowId: "r9", partName: "前片", physicalWidth: 300, physicalHeight: 200, copyCount: 3, visible: true, locked: false, color: "" }],
        "ex1",
        { points: poly },
    );
    eq(C.editBlockReason(ex), null, "★自动提取的轮廓可编辑");
    const anchors = C.penAnchorsOf(ex);
    ok(anchors.every((a) => a.smooth === false && !a.cpIn && !a.cpOut), "提取轮廓 → 全是显式尖角、无柄");
    eq(C.anchorsToContourPoints(anchors), ex.points, "★不改动直接回写 → points 与 type 完全不变");

    /* 拖一个点 → 只有它变，其余点类型不变；派生数据重算；身份/尺寸字段不丢 */
    const moved = G.translateAnchors(anchors, [3], 0, 20);
    const [out] = W.applyContourGeometry([ex], ex.id, { points: C.anchorsToContourPoints(moved) });
    eq(out.points[3], { x: 110, y: 180, type: "corner" }, "★被拖的点移到 (110,180)，仍是 corner");
    eq(out.points.map((p) => p.type), ["corner", "corner", "corner", "corner", "corner"], "★未动的点类型全不变");
    eq(out._penSmoothPoints, [false, false, false, false, false], "_penSmoothPoints 全 false（与 type 同源）");
    ok(JSON.stringify(out._pathContent).includes("180"), "★_pathContent 同步重算");
    ok(out.rect && out.rect.height > ex.rect.height, "★rect 重算（变高了）");
    eq(W.contourIsClosed(out), true, "闭合态保持");
    eq(
        [out.id, out.label, out.partRowId, out.partName, out.physicalWidth, out.physicalHeight, out.copyCount, out.holes],
        ["ex1", "轮廓 1", "r9", "前片", 300, 200, 3, []],
        "★绑定行 / 名称 / 物理尺寸 / 件数 / holes 都不丢（mm 不自动重算）",
    );

    /* 在提取轮廓的直线边上插点：线性位置、尖角、形状不变 */
    const hit = H.hitTest(anchors, true, { x: 60, y: 12 }, 7, { segments: true });
    eq([hit.kind, hit.index], ["segment", 0], "点在第 0 条边上 → 命中线段");
    const ins = G.insertAnchorOnSegment(anchors, hit.index, hit.t);
    eq(ins[1], { x: 60, y: 10, smooth: false }, "★插点落在鼠标投影 (60,10)，显式尖角");
    eq(C.anchorsToContourPoints(ins)[1].type, "corner", "插的点写回 type=corner");

    /* 双击切平滑 → 写回 smooth；再切回 → corner */
    const sm = G.toggleAnchorSmooth(anchors, true, 3);
    eq(sm[3].smooth, true, "★尖角 → 平滑：显式标记跟着变");
    eq(C.anchorsToContourPoints(sm)[3].type, "smooth", "写回 type=smooth");
    eq(G.toggleAnchorSmooth(sm, true, 3)[3], { x: 110, y: 160, smooth: false }, "平滑 → 尖角：去柄 + 标记 false");
}
{
    /* 数据里的平滑点：两柄共线但不等长（type=smooth）→ 拖一侧柄，对侧反向联动、保持自己的长度 */
    const smoothPt = { x: 50, y: 0, type: "smooth", cpIn: { x: -10, y: 0 }, cpOut: { x: 30, y: 0 } };
    const [a] = C.penAnchorsOf({ points: [smoothPt] });
    eq(a.smooth, true, "★type=smooth 的不等长柄 → 显式平滑（几何判据会误判成尖角）");
    const dragged = D.moveHandle(a, "cpOut", { x: 50, y: 30 }, { shift: false, alt: false });
    near(dragged.cpIn.x, 0, "★对侧柄反向联动：x → 0", 1e-9);
    near(dragged.cpIn.y, -10, "★对侧柄保持自己的长度 10", 1e-9);
    const alt = D.moveHandle(a, "cpOut", { x: 50, y: 30 }, { shift: false, alt: true });
    eq([alt.cpIn, alt.smooth], [{ x: -10, y: 0 }, false], "★Alt 拖柄：对侧不动，点转尖角（标记 false）");
    eq(C.anchorsToContourPoints([alt])[0].type, "corner", "Alt 断开后写回 type=corner");

    /* 数据里的尖角点：两柄对称但 type=corner（例如断开后又摆回来）→ 不联动，类型不被改成 smooth */
    const cornerPt = { x: 0, y: 0, type: "corner", cpIn: { x: -10, y: 0 }, cpOut: { x: 10, y: 0 } };
    const [b] = C.penAnchorsOf({ points: [cornerPt] });
    eq(b.smooth, false, "type=corner 的对称柄 → 显式尖角");
    eq(D.moveHandle(b, "cpOut", { x: 0, y: 10 }, { shift: false, alt: false }).cpIn, { x: -10, y: 0 }, "★尖角点拖柄：对侧不动");
    eq(C.anchorsToContourPoints([b])[0].type, "corner", "★回写仍是 corner（不按几何改成 smooth）");
}

/* ══════════════ 六、多子路径（带孔）—— 孔可编辑、孔随外环刚体转动 ══════════════
   用户 2026-12-01：「孔要动啊，是同一个轮廓」+「不能打补丁，架构好，考虑编辑，关联，引用」。
   两条必须钉死的因果：
     · 带孔轮廓**不再被拒绝**编辑（editBlockReason 的"带孔"分支已删）；
     · 拉直/转正时孔与外环**用同一个旋转中心/角度**，孔不会留在原地（关联不脱钩）。 */
setGroup("六、多子路径（带孔）");
{
    /* 带孔轮廓：外环 4 点 + 一个孔 4 点 */
    const outer = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
    const hole = [{ x: 30, y: 30 }, { x: 70, y: 30 }, { x: 70, y: 70 }, { x: 30, y: 70 }];
    eq(C.editBlockReason({ id: "h1", points: outer, holes: [hole] }), null, "★带孔轮廓可编辑（不再整条拒绝）");

    /* 孔也能转成锚点（进编辑态的数据）*/
    const geo = C.penEditableGeometryOf({ points: outer, holes: [hole] });
    eq(geo.holes.length, 1, "★孔带进编辑态：1 个孔");
    eq(geo.holes[0].length, 4, "孔有 4 个锚点");

    /* 拉直：外环与孔同转 —— 用 edge.alignContourToEdge 的 holes 参数 */
    const E = await import(pathToFileURL(join(HERE, "_pen-edit-edge.mjs")).href);
    const aligned = E.alignContourToEdge(outer, { cx: 50, cy: 50 }, { x: 0, y: 0 }, { x: 100, y: 10 }, [hole]);
    ok(!!aligned, "拉直返回结果");
    eq(aligned.holes.length, 1, "★拉直结果里带孔（不是只有外环）");
    /* 孔的中心必须与旋转前孔的中心保持同一刚体关系：
       旋转前孔中心 (50,50) = 旋转中心 → 旋转后仍是 (50,50)。若孔没跟着转，
       它会留在原坐标，中心也恰好是 (50,50) —— 所以再取一个非中心点验证。 */
    const holeCornerBefore = hole[0]; // (30,30)
    const holeCornerAfter = aligned.holes[0][0];
    const outerCornerAfter = aligned.points[0];
    /* 刚体不变量：任一孔点到外环第 0 点的距离，旋转前后相等 */
    const dBefore = Math.hypot(holeCornerBefore.x - outer[0].x, holeCornerBefore.y - outer[0].y);
    const dAfter = Math.hypot(holeCornerAfter.x - outerCornerAfter.x, holeCornerAfter.y - outerCornerAfter.y);
    near(dBefore, dAfter, "★刚体不变量：孔点与外环点的距离旋转前后不变（孔跟着转）", 1e-6);
}

const failed = results.filter((r) => !r.pass);
if (existsSync(OUT2)) unlinkSync(OUT2);
let last = "";
for (const r of results) {
    if (r.group !== last) {
        console.log(`\n── ${r.group} ──`);
        last = r.group;
    }
    const d = r.pass ? "" : `\n      期望：${JSON.stringify(r.expected)}\n      实际：${JSON.stringify(r.actual)}`;
    console.log(`  ${r.pass ? "✅" : "❌"} ${r.label}${d}`);
}
console.log(`\n[钢笔·编辑态] ${results.length} 条断言，通过 ${results.length - failed.length} 条${failed.length ? `，❌ ${failed.length} 条` : "，全部通过 ✅"}`);
if (failed.length) process.exit(1);
