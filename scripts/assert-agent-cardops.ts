/**
 * assert-agent-cardops.ts —— 画布 Agent 补卡片剩余操作 断言（2026-12-16）
 *
 *   A BOM 切换方案：写规则收到 bomBusiness.withBomScheme（卡片与 Agent 共用）；不动旧结果；role 保留
 *   B Agent BOM set_scheme：合法值 / 同方案拒绝 / 只读拒绝 / 有旧结果提示重新核算
 *   C Agent 轮廓：list_contours / calibrate（与 calibrationOf 同口径写 frame.calibration）/ clear / 找不到 / 非法 mm
 *   D 源码契约：卡片调用 withBomScheme；排版单件朝向 / 几何选择走 layoutWrites；不开放逐条改几何
 *
 * 运行：npm run check:agentcardops
 */
import { readFileSync } from "node:fs";
import { withBomScheme, emptyBom } from "@/app/editor/business/bom/bomBusiness";
import { NODE_OP_TOOLS, NODE_OPERATIONS } from "@/app/editor/agent/tools/nodeOps";
import { businessOf } from "@/app/editor/business/types";
import { calibrationOf } from "@/app/editor/business/contour/export/geometry";
import { BUSINESS_NODE_TYPES } from "@/app/editor/business/plugin";
import type { NodeModel } from "@/app/editor/nodes/nodeModel";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else { fail += 1; console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`); }
};
const run = async (name: string, fn: () => Promise<void> | void) => {
    try { await fn(); } catch (e) { fail += 1; console.log(`  ✗ ${name} 抛错：${(e as Error).message}`); }
};
const card = (id: string, nodeType: string, biz: Record<string, unknown>): NodeModel =>
    ({ id, kind: "plugin", nodeType, title: id, x: 0, y: 0, w: 1, h: 1, visualH: 1, params: { business: biz } }) as unknown as NodeModel;

/** 一条 100×50 像素的矩形轮廓（锚点按 BezierPoint 最小形状）*/
const rectContour = (id: string) => {
    const pt = (x: number, y: number) => ({ x, y, cp1x: x, cp1y: y, cp2x: x, cp2y: y, type: "corner" });
    return {
        id, label: "前板", points: [pt(0, 0), pt(100, 0), pt(100, 50), pt(0, 50)], holes: [], pointsHistory: [],
        rect: { x: 0, y: 0, w: 100, h: 50 }, selectedAnchorIndices: [], primarySelectedIdx: null, visible: true, locked: false,
    };
};

await (async () => {
    /* ══════ A withBomScheme ══════ */
    await run("A", () => {
        const old = { scheme: "B", at: 5, sourceCount: 3, items: [{ amount: 1 }], anomalies: [], errors: [], stats: [] } as never;
        const n = card("bom1", "infinite-canvas.bom", { role: "bom", bom: old });
        const next = withBomScheme(n, "A", businessOf(n)?.bom);
        const b = businessOf(next)!.bom!;
        ok("A1 只改 scheme", b.scheme === "A" && b.at === 5 && b.items.length === 1);
        ok("A2 role 保留（businessOf 读得到）", businessOf(next)?.role === "bom");
        const fresh = withBomScheme(card("bom2", "infinite-canvas.bom", { role: "bom" }), "A", null);
        ok("A3 没核算过 → 空 BOM 底", JSON.stringify(businessOf(fresh)!.bom) === JSON.stringify({ ...emptyBom("A") }));
    });

    /* ══════ B Agent BOM ══════ */
    const op = NODE_OP_TOOLS[0];
    await run("B", async () => {
        let nodes: NodeModel[] = [card("bom1", "infinite-canvas.bom", { role: "bom", bom: { scheme: "B", at: 9, sourceCount: 1, items: [], anomalies: [], errors: [], stats: [] } })];
        const ctx = (canEdit = true) => ({ getNodes: () => nodes, getConnections: () => [] as never, getSelection: () => [] as string[], canEdit, patchNodes: (fn: (p: NodeModel[]) => NodeModel[]) => { nodes = fn(nodes); } });
        ok("B0 能力清单", (NODE_OPERATIONS.bom ?? []).map((o) => o.id).join() === "set_scheme");
        const bad = await op.run({ nodeId: "bom1", operationId: "set_scheme", input: { scheme: "C" } }, ctx());
        ok("B1 非法方案拒绝", !bad.ok && /只能是 A/.test(bad.message));
        const same = await op.run({ nodeId: "bom1", operationId: "set_scheme", input: { scheme: "B" } }, ctx());
        ok("B2 同方案拒绝", !same.ok && /已经是方案 B/.test(same.message));
        const ro = await op.run({ nodeId: "bom1", operationId: "set_scheme", input: { scheme: "A" } }, ctx(false));
        ok("B3 只读拒绝", !ro.ok && /只读/.test(ro.message));
        const r = await op.run({ nodeId: "bom1", operationId: "set_scheme", input: { scheme: "A" } }, ctx());
        ok("B4 切换成功并提示重新核算", r.ok && /需要重新核算/.test(r.message) && businessOf(nodes[0])!.bom!.scheme === "A", r);
    });

    /* ══════ C Agent 轮廓 ══════ */
    await run("C", async () => {
        const frame = { id: "f1", source: { nodeId: "img", path: "a.png", mimeType: "image/png" }, contours: [rectContour("c1")], calibration: null };
        let nodes: NodeModel[] = [card("ct1", BUSINESS_NODE_TYPES.contour, { role: "contour", contour: { frames: [frame] } })];
        const ctx = (canEdit = true) => ({ getNodes: () => nodes, getConnections: () => [] as never, getSelection: () => [] as string[], canEdit, patchNodes: (fn: (p: NodeModel[]) => NodeModel[]) => { nodes = fn(nodes); } });
        ok("C0 能力清单", (NODE_OPERATIONS.contour ?? []).map((o) => o.id).join() === "list_contours,calibrate,clear_calibration");
        const ls = await op.run({ nodeId: "ct1", operationId: "list_contours" }, ctx(false));
        const d = ls.details as { contours: { contourId: string; name: string }[] };
        ok("C1 列出轮廓（只读也能读，名称 = 卡上存的名）", ls.ok && d.contours.length === 1 && d.contours[0].contourId === "c1" && d.contours[0].name === "前板", ls);
        const nf = await op.run({ nodeId: "ct1", operationId: "calibrate", input: { contourId: "zz", longMm: 500 } }, ctx());
        ok("C2 找不到轮廓", !nf.ok && /找不到这条轮廓/.test(nf.message));
        const badMm = await op.run({ nodeId: "ct1", operationId: "calibrate", input: { contourId: "c1", longMm: 0 } }, ctx());
        ok("C3 非法 mm", !badMm.ok && /校准失败/.test(badMm.message));
        const r = await op.run({ nodeId: "ct1", operationId: "calibrate", input: { contourId: "c1", longMm: 500 } }, ctx());
        const cal = (businessOf(nodes[0])!.contour as { frames: { calibration: { mmPerPx: number; contourId: string; longMm: number } | null }[] }).frames[0].calibration;
        const expect = calibrationOf(rectContour("c1") as never, 500);
        ok("C4 校准写帧（与 calibrationOf 同口径）", r.ok && !!cal && cal.contourId === "c1" && cal.longMm === 500 && cal.mmPerPx === expect, { cal, expect });
        const clr = await op.run({ nodeId: "ct1", operationId: "clear_calibration", input: { contourId: "c1" } }, ctx());
        const after = (businessOf(nodes[0])!.contour as { frames: { calibration: unknown }[] }).frames[0].calibration;
        ok("C5 清除校准", clr.ok && after === null);
        const again = await op.run({ nodeId: "ct1", operationId: "clear_calibration", input: { frameId: "f1" } }, ctx());
        ok("C6 没校准时清除 → 如实拒绝", !again.ok && /本来就没有校准/.test(again.message));
    });

    /* ══════ D 源码契约 ══════ */
    await run("D", () => {
        const bomCard = readFileSync("src/app/editor/business/bom/BomNode.tsx", "utf8");
        ok("D1 BOM 卡调用 withBomScheme（不自己拼）", /withBomScheme\(cur, next, businessOf\(cur\)\?\.bom\)/.test(bomCard) && !/function emptyBom/.test(bomCard));
        const no = readFileSync("src/app/editor/agent/tools/nodeOps.ts", "utf8");
        ok("D2 单件朝向走 withPartOverride", /withPartOverride\(x, partKey, patch\)/.test(no));
        ok("D3 几何选择走 withGeometryPick（仅冲突零件，候选必须在列表里）", /withGeometryPick\(x, group\.key, hit\.conflict!\.key, option\)/.test(no) && /没有几何冲突/.test(no));
        ok("D4 rotations 白名单 + follow = 跟卡片", /const ROTATION_VALUES = \["free", "quarter", "half", "none"\]/.test(no) && /r === "follow"/.test(no));
        ok("D5 校准与卡片同口径", /calibrationOf\(contour, longMm\)/.test(no) && /withFramePatch\(x, frame\.id, \{ calibration: \{ mmPerPx, contourId: contour\.id, longMm \} \}\)/.test(no));
        ok("D6 不开放逐条改轮廓几何", !/applyContourGeometry|withFrameContours/.test(no));
        ok("D7 零件列表用行未裁的那份（与卡片同口径）", /model\.pickerGroups\.find\(\(g\) => g\.key === group\.key\)/.test(no));
    });
})();

console.log(`\n[画布 Agent 卡片补全] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
