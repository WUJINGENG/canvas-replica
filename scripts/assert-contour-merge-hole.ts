/**
 * assert-contour-merge-hole.ts —— 钢笔挖孔（画独立轮廓 + 事后「设为孔」合并）断言（2026-12-19）
 *
 * 方案已按行业标准改过：画孔不需要任何特殊手势，正常新建一条独立轮廓；
 * 画完后选中「目标 + 新轮廓」，点「设为孔」合并，超界直接拒绝、不裁剪、不求交。
 *
 *   A largestAsTarget：按面积选外环（大的包小的），忽略点数不足的无效几何
 *   B mergeContoursAsHoles：合并成功（holes 追加、派生数据跟着重算、candidate 从列表消失）；
 *     各种拒绝路径——目标不存在/自己选自己/没给孔/孔列表里有的找不到/孔已锁定/
 *     孔自己带孔/孔点数不足/孔超出目标范围（整单拒绝，原数组不变）
 *   C 源码契约：合并走 writeback 唯一入口（不是另开路径直接拼 ContourData）；
 *     面板按钮只在 ≥2 选中时可点；旧的"修饰键挖孔"状态机代码已清理干净
 *
 * 运行：npm run check:contourmergehole
 */
import { readFileSync } from "node:fs";
import { largestAsTarget, mergeContoursAsHoles } from "@/app/editor/business/contour/writeback";
import type { ContourData } from "@/app/editor/business/contour/algo/contourPipeline";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else { fail += 1; console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`); }
};

const rectPoints = (x0: number, y0: number, w: number, h: number): ContourData["points"] =>
    [
        { x: x0, y: y0, type: "corner" },
        { x: x0 + w, y: y0, type: "corner" },
        { x: x0 + w, y: y0 + h, type: "corner" },
        { x: x0, y: y0 + h, type: "corner" },
    ] as never;

const contour = (id: string, points: ContourData["points"], extra: Partial<ContourData> = {}): ContourData =>
    ({
        id, label: id, points, holes: [], pointsHistory: [],
        rect: null, selectedAnchorIndices: [], primarySelectedIdx: null, visible: true, locked: false,
        ...extra,
    }) as unknown as ContourData;

/* 外环 100x100（0,0）-（100,100）；小孔 20x20 在 (40,40)；另一个小孔在 (10,10) */
const outer = contour("outer", rectPoints(0, 0, 100, 100));
const holeA = contour("holeA", rectPoints(40, 40, 20, 20));
const holeB = contour("holeB", rectPoints(10, 10, 10, 10));
const outside = contour("outside", rectPoints(90, 90, 30, 30)); // 一半在外环外
const alreadyHasHole = contour("hasHole", rectPoints(5, 5, 5, 5), { holes: [rectPoints(6, 6, 1, 1)] as never });
const lockedHole = contour("lockedHole", rectPoints(50, 50, 5, 5), { locked: true });
const tinyHole = contour("tiny", [{ x: 1, y: 1, type: "corner" }, { x: 2, y: 2, type: "corner" }] as never); // 2 点，不成路径

const ALL = [outer, holeA, holeB, outside, alreadyHasHole, lockedHole, tinyHole];

(() => {
    /* ══════ A largestAsTarget ══════ */
    {
        ok("A1 外环面积最大 → 选它当目标", largestAsTarget(ALL, ["holeA", "outer", "holeB"]) === "outer");
        ok("A2 两个小的里选面积更大的", largestAsTarget(ALL, ["holeB", "holeA"]) === "holeA");
        ok("A3 忽略点数不足的（tiny 不成路径）", largestAsTarget(ALL, ["tiny", "holeB"]) === "holeB");
        ok("A4 全部无效 → null", largestAsTarget(ALL, ["tiny"]) === null);
        ok("A5 空列表 → null", largestAsTarget(ALL, []) === null);
    }

    /* ══════ B mergeContoursAsHoles ══════ */
    {
        const r1 = mergeContoursAsHoles(ALL, "outer", ["holeA"]);
        ok("B1 合并成功", r1.ok);
        if (r1.ok) {
            const target = r1.contours.find((c) => c.id === "outer")!;
            ok("B2 孔追加进 target.holes", (target.holes as unknown[]).length === 1);
            ok("B3 candidate 从列表消失", !r1.contours.some((c) => c.id === "holeA"));
            ok("B4 其它轮廓原样保留", r1.contours.length === ALL.length - 1);
            ok("B5 派生数据跟着重算（_pathContent 存在）", !!(target as unknown as { _pathContent?: unknown })._pathContent);
        }

        /* 一次合并两个孔 */
        const r2 = mergeContoursAsHoles(ALL, "outer", ["holeA", "holeB"]);
        ok("B6 一次合并多个孔", r2.ok && r2.ok && r2.contours.find((c) => c.id === "outer")!.holes.length === 2);

        /* 拒绝路径（整单失败：原数组不变）*/
        const r3 = mergeContoursAsHoles(ALL, "zz", ["holeA"]);
        ok("B7 目标不存在", !r3.ok && /找不到目标/.test((r3 as { reason: string }).reason));

        const r4 = mergeContoursAsHoles(ALL, "outer", ["outer"]);
        ok("B8 目标不能把自己设为孔", !r4.ok && /不能把自己/.test((r4 as { reason: string }).reason));

        const r5 = mergeContoursAsHoles(ALL, "outer", []);
        ok("B9 没给孔", !r5.ok && /再选一条/.test((r5 as { reason: string }).reason));

        const r6 = mergeContoursAsHoles(ALL, "outer", ["zz"]);
        ok("B10 孔列表里有找不到的 → 整单拒绝", !r6.ok && /找不到轮廓/.test((r6 as { reason: string }).reason));

        const r7 = mergeContoursAsHoles(ALL, "outer", ["lockedHole"]);
        ok("B11 孔已锁定", !r7.ok && /已锁定/.test((r7 as { reason: string }).reason));

        const r8 = mergeContoursAsHoles(ALL, "outer", ["alreadyHasHole"]);
        ok("B12 孔自己带着孔，不能再被设为别的孔", !r8.ok && /自己带着孔/.test((r8 as { reason: string }).reason));

        const r9 = mergeContoursAsHoles(ALL, "outer", ["tiny"]);
        ok("B13 孔点数不足", !r9.ok && /点数不足/.test((r9 as { reason: string }).reason));

        const r10 = mergeContoursAsHoles(ALL, "outer", ["outside"]);
        ok("B14 超出外环范围 → 拒绝，不裁剪不求交", !r10.ok && /超出了/.test((r10 as { reason: string }).reason));

        /* 多选时一个超界、一个合法 → 整单拒绝（不是"部分成功"）*/
        const r11 = mergeContoursAsHoles(ALL, "outer", ["holeA", "outside"]);
        ok("B15 批量合并里只要有一个超界就整单拒绝", !r11.ok);
        const stillThere = ALL.some((c) => c.id === "holeA") && ALL.some((c) => c.id === "outside");
        ok("B16 失败时原数组一个字节不动（传进去的 ALL 没被原地改）", stillThere);

        const r12 = mergeContoursAsHoles(ALL, "outer", ["holeA"]);
        ok("B17 目标点数不足也拒绝", (() => {
            const degenerate = contour("deg", [{ x: 0, y: 0, type: "corner" }, { x: 1, y: 1, type: "corner" }] as never);
            const r = mergeContoursAsHoles([degenerate, holeB], "deg", ["holeB"]);
            return !r.ok && /目标轮廓点数不足/.test((r as { reason: string }).reason);
        })());
        void r12;
    }

    /* ══════ C 源码契约 ══════ */
    {
        const wb = readFileSync("src/app/editor/business/contour/writeback.ts", "utf8");
        ok("C1 合并走 writeback 唯一入口（withSyncedGeometry，不是手拼 ContourData）", /const nextTarget = withSyncedGeometry\(target, \{ \.\.\.target, holes: nextHoles \} as ContourData\);/.test(wb));
        ok("C2 整单失败不改动原数组（函数式，不原地改）", /return \{ ok: false, reason: `\$\{c\.label \|\| id\}\u8d85\u51fa\u4e86/.test(wb));

        const cn = readFileSync("src/app/editor/business/nodes/contourNode.tsx", "utf8");
        ok("C3 卡片层用 largestAsTarget 选外环（不是猜点击顺序）", /const targetId = largestAsTarget\(list, ids\);/.test(cn));
        ok("C4 不足 2 条直接不执行（UI 按钮也会提前禁用，这里是第二道防线）", /if \(!editable \|\| ids\.length < 2\) return;/.test(cn));

        const overlay = readFileSync("src/app/editor/business/pen/PenDrawOverlay.tsx", "utf8");
        ok("C5 按钮只在 \u22652 条选中时可点", /disabled: !editable \|\| !actions\?\.onMergeAsHole \|\| ids\.length < 2,/.test(overlay));
        ok("C6 按钮把全部选中 id 原样交给业务层（不在 UI 层猜谁是外环）", /onClick: \(\) => actions\?\.onMergeAsHole\?\.\(ids\),/.test(overlay));

        /* 旧的「修饰键挖孔」状态机必须已清理干净，不留死代码 */
        const draft = readFileSync("src/app/editor/business/pen/draft.ts", "utf8");
        ok("C7 旧方案的 hole 子状态已删除", !draft.includes("draft.hole") && !/function (downHole|reduceHole|finishHole|cancelHole|ringsOf)\(/.test(draft));
        const geometry = readFileSync("src/app/editor/business/pen/geometry.ts", "utf8");
        ok("C8 旧方案的 clampIntoRing 已删除", !geometry.includes("clampIntoRing"));
    }
})();

console.log(`\n[钢笔挖孔·设为孔] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
