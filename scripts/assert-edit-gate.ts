/**
 * assert-edit-gate.ts —— 「缩放门只管格内编辑，操作类只看权限」的断言
 * （用户 2026-11-20 实测"按钮要放大到一定比例才能点"查出的分工纠偏）
 *
 * 标的结构（证据）：
 *   · x1(l)（L58285，scale>=n$）→ 只出现在表格正文（L69834/69911/70157/70209）
 *   · 按钮/操作 → !je.value（权限）+ busy/running，从不含缩放门
 *     （表格卡加行按钮 L69888、图片卡上传按钮 L70277 连 disabled 都没有）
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

/* ═══ A 阈值与 owner ═══ */
{
    const ed = read("src/app/editor/state/editability.ts");
    ok("A1 阈值 = 0.52（业务决策，唯一 owner）", /export const EDITABLE_SCALE_THRESHOLD = 0\.52;/.test(ed));
    /* 别的文件不许自己写死缩放门槛（portMagnet 的 0.52 是磁吸公式常数，不是门槛）*/
    const gateUsers = ["src/app/editor/business/nodes/ImageBizNode.tsx", "src/app/editor/business/nodes/dxfNode.tsx"];
    for (const f of gateUsers) {
        ok(`A2 ${f.split("/").pop()} 不写死缩放数字`, !/scale\s*>=\s*0\.\d/.test(strip(read(f))));
    }
}

/* ═══ B 操作类卡片：判据=权限，不碰缩放门 ═══ */
{
    const opCards = [
        "src/app/editor/business/nodes/ImageBizNode.tsx",
        "src/app/editor/business/nodes/dxfNode.tsx",
        "src/app/editor/business/nodes/contourNode.tsx",
        "src/app/editor/business/nodes/layoutNode.tsx",
        "src/app/editor/business/bom/BomNode.tsx",
        "src/app/editor/nodes/GroupNode.tsx",
    ];
    for (const f of opCards) {
        const body = strip(read(f));
        const name = f.split("/").pop();
        ok(`B1 ${name} 用 doc.canEdit`, /doc\.canEdit/.test(body));
        ok(`B2 ${name} 不再绑缩放门 doc.editable`, !/doc\.editable\(/.test(body));
    }
    const tf = strip(read("src/app/editor/business/nodes/transformNode.tsx"));
    ok("B3 变换卡采纳按钮用权限", /disabled=\{!doc\.canEdit/.test(tf) && !/doc\.editable\(/.test(tf));
    const wd = strip(read("src/app/editor/business/layout/useWood1D.ts"));
    ok("B4 一维排版操作用权限", /doc\.canEdit/.test(wd) && !/doc\.editable\(/.test(wd));
}

/* ═══ C 表格正文：保留缩放门（格内编辑点不准，这才是 x1 的本职）═══ */
{
    const tableBodies = [
        "src/app/editor/business/table/TableEditorCore.tsx",
        "src/app/editor/nodes/table/TableGrid.tsx",
        "src/app/editor/business/nodes/reviewNode.tsx",
        "src/app/editor/nodes/TableNode.tsx",
        "src/app/editor/view/TableFullscreenPanel.tsx",
    ];
    for (const f of tableBodies) {
        ok(`C1 ${f.split("/").pop()} 格内编辑仍走缩放门`, /doc\.editable\(node\.id\)/.test(read(f)));
    }
    /* SheetBizNode 双判据并存：格内 editable + 操作 canOperate */
    const sh = strip(read("src/app/editor/business/nodes/SheetBizNode.tsx"));
    ok("C2 用料表格内保留缩放门", /const editable = doc\.editable\(node\.id\);/.test(sh));
    ok("C3 用料表操作按钮用权限", /const canOperate = doc\.canEdit;/.test(sh) && /disabled=\{busy !== "" \|\| !canOperate\}/.test(sh));
}

/* ═══ D 文案走常量，不写死数字 ═══ */
{
    const sp = read("src/app/editor/nodes/table/TableStaticPreview.tsx");
    ok("D1 预览提示文案引用常量（阈值改了文案自动跟）", /Math\.round\(EDITABLE_SCALE_THRESHOLD \* 100\)/.test(sp));
    const bom = strip(read("src/app/editor/business/bom/BomNode.tsx"));
    ok("D2 BOM 核算禁用文案不再提缩放", !/放大到 \d+%/.test(bom), "核算现在只看权限，提缩放会误导");
}

console.log(`[判据分工] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
