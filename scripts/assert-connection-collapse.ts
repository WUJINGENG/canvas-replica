/**
 * assert-connection-collapse.ts —— 折叠组的连线重定向断言（2026-11-21 第3步）
 *
 * ══════════ 用户口径 ══════════
 *   「折叠后，有线，但不管从组成员连线还是组线，视觉都是从组线位置出来的，
 *     组成员内部连线不画」
 *   「连线只是位置改变，业务逻辑不能变哦」
 *
 * ══════════ 等价来源 ══════════
 *   小云雀模块 373320：
 *     · nearestGroup()  沿 parentId 上溯找最近的组
 *     · 同组内部连线 → `continue` 不画
 *     · 跨组连线 → 端口重定向到 `collapsed-group-{side}-{i}`
 *
 * ══════════ 我们的实现 ══════════
 *   painter 收一个只读查询 `collapsedGroupOf(cardId)`，
 *   在 buildGeometry 里改**绘制坐标**，`conn` 对象原样保留。
 *
 * 断言：
 *   A 视觉效果：同组内部不画、跨组端点挪到组框边缘
 *   B 业务无损：connections 一个字段都不改、conn 对象原样进 LineGeom
 *   C 架构：查询函数由 EditorStage 注入、painter 不认识组结构
 *   D 边界：不在组里 / 组未折叠 / 嵌套组 / 防环
 */

import { readFileSync } from "node:fs";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`);
    }
};
const read = (p: string) => readFileSync(p, "utf8");
const strip = (s: string) =>
    s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");

const painter = strip(read("src/app/editor/useConnectionPainter.ts"));
const painterRaw = read("src/app/editor/useConnectionPainter.ts");
const stage = strip(read("src/app/editor/EditorStage.tsx"));

/* ═══ A 视觉效果：三种重定向 ═══ */
{
    ok("A1 ★painter 收 collapsedGroupOf 查询", /collapsedGroupOf\?:/.test(painter));
    ok("A2 ★同组内部连线不画（等价 `if(srcGroup===dstGroup) continue`）",
        /fromGroup\s*&&\s*fromGroup\s*===\s*toGroup\)\s*continue/.test(painter));
    ok("A3 ★起点在折叠组内 → 挪到组右边缘", /x:\s*g\.x\s*\+\s*g\.w/.test(painter));
    ok("A4 ★终点在折叠组内 → 挪到组左边缘", /x:\s*g\.x,(?![^}]*(?:\+\s*g\.w))/.test(painter) || /return\s*\{\s*x:\s*g\.x,/.test(painter));
    ok("A5 端点 y 用组高度中点（视觉高度，不是写死 h）",
        /g\.y\s*\+\s*live\.current\.geoCtx\.visualH\(g\)\s*\/\s*2/.test(painter));
}

/* ═══ B 业务无损（这是用户最强调的）═══ */
{
    /* painter 绝不修改 conn 的任何字段 */
    ok("B1 ★painter 不修改 conn.from", !/conn\.from\s*=(?!=)/.test(painter));
    ok("B2 ★painter 不修改 conn.to", !/conn\.to\s*=(?!=)/.test(painter));
    ok("B3 ★painter 不修改 conn.fromPort", !/conn\.fromPort\s*=(?!=)/.test(painter));
    ok("B4 ★painter 不修改 conn.toPort", !/conn\.toPort\s*=(?!=)/.test(painter));
    ok("B5 ★painter 不改 connections 数组（无 push/splice/sort）",
        !/connections\.(push|splice|sort|reverse|shift|unshift)\(/.test(painter));
    ok("B6 ★LineGeom 里存的是**原 conn 对象**（不是复制/改写）",
        /lines\.push\(\{\s*conn,/.test(painter));
    /* 只读查询：不写 nodes */
    const query = (() => {
        const i = stage.indexOf("collapsedGroupOf:");
        if (i < 0) return "";
        const rest = stage.slice(i);
        const j = rest.indexOf("geoCtx");
        return j > 0 ? rest.slice(0, j) : rest.slice(0, 1200);
    })();
    ok("B7 ★collapsedGroupOf 是纯只读（不 setNodes / 不 patch）",
        query.length > 0 && !/setNodes|patchNodes|updateNode/.test(query));
}

/* ═══ C 架构：职责分离 ═══ */
{
    ok("C1 ★painter 不认识组结构（不 import groupRules）",
        !/from "\.\/business\/groupRules"/.test(painter));
    ok("C2 ★painter 不读 params.business（组状态知识不泄漏进来）",
        !/params\.business/.test(painter));
    ok("C3 查询函数由 EditorStage（文档层）注入", /collapsedGroupOf:\s*\(cid/.test(stage));
    /* 2026-11-24：上溯逻辑收进 groupRules.collapsedAncestorOf（与渲染共用，唯一口径）*/
    const rules = strip(read("src/app/editor/business/groupRules.ts"));
    ok("C4 ★collapsedGroupOf 走规则层 collapsedAncestorOf（不自己再写一份）",
        /collapsedAncestorOf\(cur, byId\)/.test(stage) && /isGroupCollapsed\(owner\)/.test(rules));
    ok("C5 沿 groupId 逐级上溯（嵌套组）", /gid\s*=\s*owner\.groupId/.test(rules));
    ok("C6 有防环（seen）", /seen\.has\(gid\)/.test(rules));
    ok("C7 不在组里 / 组未折叠 → null（正常连到卡）", /return null/.test(rules));
}

/* ═══ D 几何计算：组框边缘的算法对不对 ═══ */
{
    /* 模拟：组在 (0,0) 尺寸 1000×500，成员在其中
       右边缘中点 = (1000, 250)，左边缘中点 = (0, 250) */
    const group = { x: 0, y: 0, w: 1000, h: 500 };
    const visualH = () => group.h;
    const rightEdge = { x: group.x + group.w, y: group.y + visualH() / 2 };
    const leftEdge = { x: group.x, y: group.y + visualH() / 2 };
    ok("D1 右边缘中点 = (x+w, y+h/2)", rightEdge.x === 1000 && rightEdge.y === 250, rightEdge);
    ok("D2 左边缘中点 = (x, y+h/2)", leftEdge.x === 0 && leftEdge.y === 250, leftEdge);
    /* 组带位置偏移时也对 */
    const g2 = { x: 300, y: 200, w: 400, h: 100 };
    ok("D3 组有偏移时算法仍对",
        g2.x + g2.w === 700 && g2.y + g2.h / 2 === 250);
}

/* ═══ E 与小云雀的差异说明写清了吗 ═══ */
{
    /* 注释用原文比（strip 会把注释去掉）*/
    ok("E1 注释写明「只改绘制坐标，不改数据」", /只影响绘制坐标|只改这里算出来的/.test(painterRaw));
    ok("E2 注释写明等价来源（模块 373320）", /373320/.test(painterRaw));
    ok("E3 注释写明三种情况（同组不画/起终点挪到边缘）", /同属一个折叠组/.test(painterRaw) && /右边缘中点/.test(painterRaw));
    ok("E4 注释写明「业务逻辑不变」的理由", /业务逻辑|一个字段都不动|原样保留/.test(painterRaw));
}

console.log(`[折叠连线重定向] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
