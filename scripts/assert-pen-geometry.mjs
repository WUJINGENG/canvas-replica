/**
 * assert-pen-geometry.mjs —— L1 几何层断言（40 条）
 *
 * 用法：node scripts/assert-pen-geometry.mjs
 *
 * 原则：**每条断言的期望值都来自 board.js 源码**，注释写行号。
 *      不允许出现"我觉得应该是这样"。
 *
 * 实现说明：geometry.ts 是 TypeScript，用 esbuild 现场打包成 mjs 再 import。
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const SRC = join(ROOT, "src/app/editor/business/pen/geometry.ts");
const OUT = join(HERE, "_pen-geometry.mjs");

execFileSync(
    "npx",
    ["esbuild", SRC, "--bundle", "--platform=node", "--format=esm", `--outfile=${OUT}`],
    { cwd: ROOT, stdio: "pipe", shell: true },
);
const G = await import(pathToFileURL(OUT).href);
if (existsSync(OUT) && !process.env.KEEP_PEN) unlinkSync(OUT);

const results = [];
let group = "";
const setGroup = (g) => { group = g; };
const eq = (actual, expected, label, src = "") => {
    const pass = JSON.stringify(actual) === JSON.stringify(expected);
    results.push({ group, label, pass, actual, expected, src });
};
const near = (actual, expected, label, tol = 1e-6, src = "") => {
    const pass = typeof actual === "number" && Math.abs(actual - expected) <= tol;
    results.push({ group, label, pass, actual, expected: `${expected} ±${tol}`, src });
};
const ok = (cond, label, src = "") => {
    results.push({ group, label, pass: !!cond, actual: cond, expected: true, src });
};

/* ══════════════ 一、基础判定（10 条）══════════════ */
setGroup("一、基础判定");

eq(G.isCoincident({ x: 1, y: 2 }, { x: 1, y: 2 }), true, "同点重合", "L20557");
eq(G.isCoincident({ x: 1, y: 2 }, { x: 1.00000001, y: 2 }), true, "1e-8 内视为重合", "L20557");
eq(G.isCoincident({ x: 1, y: 2 }, { x: 1.0001, y: 2 }), false, "1e-4 外不算重合", "L20557");
eq(G.isCoincident({ x: 0, y: 0 }, { x: 0, y: 0 }, 1e-3), true, "可传自定义容差", "L20557");

eq(G.isZeroVector({ x: 0, y: 0 }), true, "零向量", "L20560");
eq(G.isZeroVector({ x: 1e-9, y: 0 }), true, "1e-9 算零", "L20560");
eq(G.isZeroVector({ x: 1e-7, y: 0 }), false, "1e-7 不算零", "L20560");

eq(G.hasHandle(null), false, "空柄 → 无内容", "L26560");
eq(G.hasHandle({ x: 0, y: 0 }), false, "零长柄 → 无内容", "L26560");
eq(G.hasHandle({ x: 0.002, y: 0 }), true, "0.002 > 1e-6 → 有内容", "L26560");

eq(G.isZeroHandle(null), true, "★空柄 → true（源码 L93813 兜底）", "L93809");
eq(G.isZeroHandle(undefined), true, "★undefined → true", "L93813");
eq(G.isZeroHandle({ x: 0, y: 0 }), true, "零柄 → true", "L93809");
eq(G.isZeroHandle({ x: 1e-7, y: 0 }), false, "1e-7 不算零", "L93809");

eq(G.pathDIsClosed("M 0 0 L 1 1 Z"), true, "以 Z 结尾 → 闭合", "L26561");
eq(G.pathDIsClosed("M 0 0 L 1 1 z  "), true, "小写 z + 尾空格 → 闭合", "L26561");
eq(G.pathDIsClosed("M 0 0 L 1 1"), false, "无 Z → 不闭合", "L26561");
eq(G.pathDIsClosed(""), false, "空串 → 不闭合", "L26561");

/* ══════════════ 二、命令构造（4 条）══════════════ */
setGroup("二、命令构造");

eq(G.moveTo({ x: 1, y: 2 }), { command: "move-to", params: { x: 1, y: 2 } }, "moveTo 结构", "L20563");
eq(G.lineTo({ x: 3, y: 4 }), { command: "line-to", params: { x: 3, y: 4 } }, "lineTo 结构", "L20572");
eq(
    G.curveTo({ x: 3, y: 4 }, { x: 1, y: 1 }, { x: 2, y: 2 }),
    { command: "curve-to", params: { x: 3, y: 4, c1x: 1, c1y: 1, c2x: 2, c2y: 2 } },
    "★curveTo 参数顺序（终点/c1/c2）",
    "L20581",
);
eq(G.endpointOf(G.curveTo({ x: 3, y: 4 }, { x: 0, y: 0 }, { x: 0, y: 0 })), { x: 3, y: 4 }, "endpointOf 取终点", "L20594");

/* ══════════════ 三、点 → 命令流（10 条）══════════════ */
setGroup("三、点 → 命令流");

eq(G.anchorsToCommands([]), [], "空数组 → 空命令", "L21128");
eq(G.anchorsToCommands([{ x: 0, y: 0 }]), [{ command: "move-to", params: { x: 0, y: 0 } }], "单点 → 只有 move-to", "L21131");

/* 两点都无柄 → line-to（源码 L21183-21187）*/
eq(
    G.anchorsToCommands([{ x: 0, y: 0 }, { x: 10, y: 0 }]),
    [
        { command: "move-to", params: { x: 0, y: 0 } },
        { command: "line-to", params: { x: 10, y: 0 } },
    ],
    "★两点无柄 → line-to",
    "L21183",
);

/* 两点都有柄 → curve-to，控制点 = 锚点 + 柄（源码 L21142-21156）*/
eq(
    G.anchorsToCommands([
        { x: 0, y: 0, cpOut: { x: 2, y: 0 } },
        { x: 10, y: 0, cpIn: { x: -2, y: 0 } },
    ]),
    [
        { command: "move-to", params: { x: 0, y: 0 } },
        { command: "curve-to", params: { x: 10, y: 0, c1x: 2, c1y: 0, c2x: 8, c2y: 0 } },
    ],
    "★两点有柄 → curve-to（c1=A+cpOut, c2=B+cpIn）",
    "L21142",
);

/* 只有前点有柄 → c2 退化为终点（源码 L21157-21169）*/
eq(
    G.anchorsToCommands([{ x: 0, y: 0, cpOut: { x: 2, y: 0 } }, { x: 10, y: 0 }]),
    [
        { command: "move-to", params: { x: 0, y: 0 } },
        { command: "curve-to", params: { x: 10, y: 0, c1x: 2, c1y: 0, c2x: 10, c2y: 0 } },
    ],
    "只有前点有柄 → c2=终点",
    "L21157",
);

/* 只有后点有柄 → c1 退化为前点（源码 L21170-21182）*/
eq(
    G.anchorsToCommands([{ x: 0, y: 0 }, { x: 10, y: 0, cpIn: { x: -2, y: 0 } }]),
    [
        { command: "move-to", params: { x: 0, y: 0 } },
        { command: "curve-to", params: { x: 10, y: 0, c1x: 0, c1y: 0, c2x: 8, c2y: 0 } },
    ],
    "只有后点有柄 → c1=前点",
    "L21170",
);

/* 闭合（无柄）→ 补一段 line-to 回首点（源码 L21235-21240）*/
eq(
    G.anchorsToCommands([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }], true),
    [
        { command: "move-to", params: { x: 0, y: 0 } },
        { command: "line-to", params: { x: 10, y: 0 } },
        { command: "line-to", params: { x: 10, y: 10 } },
        { command: "line-to", params: { x: 0, y: 0 } },
    ],
    "★闭合 → 末尾补回首点",
    "L21235",
);

/* 闭合且有柄 → 补一段 curve-to（源码 L21194-21208）*/
eq(
    G.anchorsToCommands(
        [
            { x: 0, y: 0, cpIn: { x: -2, y: 0 } },
            { x: 10, y: 0 },
            { x: 10, y: 10, cpOut: { x: 2, y: 0 } },
        ],
        true,
    ).length,
    4,
    "闭合有柄 → 共 4 条命令（1 move + 2 段 + 1 闭合段）",
    "L21194",
);

/* isZeroVector 的柄视为无柄（源码 L21140 用 Q5 判）*/
eq(
    G.anchorsToCommands([{ x: 0, y: 0, cpOut: { x: 0, y: 0 } }, { x: 10, y: 0 }]),
    [
        { command: "move-to", params: { x: 0, y: 0 } },
        { command: "line-to", params: { x: 10, y: 0 } },
    ],
    "★零向量柄 → 当无柄处理",
    "L21140",
);

/* ══════════════ 四、命令流 → 点（6 条）══════════════ */
setGroup("四、命令流 → 点");

eq(G.commandsToAnchors([]), [], "空命令 → 空锚点", "L20986");
eq(
    G.commandsToAnchors([
        { command: "move-to", params: { x: 0, y: 0 } },
        { command: "line-to", params: { x: 10, y: 0 } },
        { command: "line-to", params: { x: 10, y: 10 } },
    ]),
    [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }],
    "直线三角 → 3 个锚点无柄",
    "L21059",
);

/* 往返一致：点 → 命令 → 点（无柄情形）*/
{
    const pts = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
    const back = G.commandsToAnchors(G.anchorsToCommands(pts, true));
    eq(back.length, 4, "★往返：4 点闭合 → 命令 → 仍 4 点（末点不重复）", "L21071");
    near(back[0].x, 0, "往返：首点 x 保持", 1e-9, "L21071");
    near(back[2].y, 10, "往返：第 3 点 y 保持", 1e-9, "L21071");
}

/* 柄往返：curve 的 c1/c2 能反推回 cpOut/cpIn */
{
    const src = [
        { x: 0, y: 0, cpOut: { x: 2, y: 0 } },
        { x: 10, y: 0, cpIn: { x: -2, y: 0 } },
    ];
    const back = G.commandsToAnchors(G.anchorsToCommands(src));
    near(back[0].cpOut?.x, 2, "★往返：cpOut 还原", 1e-9, "L21107");
    near(back[1].cpIn?.x, -2, "★往返：cpIn 还原", 1e-9, "L21113");
}

/* ══════════════ 五、命令流 → path d（5 条）══════════════ */
setGroup("五、命令流 → path d");

/* ★★ 已知偏离说明（2026-11-13，S8 期间发现）
 *   源码 cs（board.js L21548）有两处特征：
 *     ① 坐标一律 toFixed(2)（L21556-21562）
 *     ② 闭合时要求 parts.length > 1 才追加 Z（L21566）
 *   但项目里**早就有** pathModel.commandsToPathD（contour/render.ts 正在用它渲染），
 *   它的行为是：全精度输出 + 只要 closed 就加 Z。
 *   钢笔层选择**复用 pathModel**（单一 owner），因此这里的期望值是
 *   **项目实际行为**，不是源码行为 —— 两条差异都单独钉住，
 *   以后若有人改 pathModel 去贴源码，这几条会立刻报出来，不会静默漂移。
 */
eq(G.commandsToPathD([]), "", "空命令 → 空串", "L21549");
eq(
    G.commandsToPathD([{ command: "move-to", params: { x: 0, y: 0 } }, { command: "line-to", params: { x: 10, y: 0 } }]),
    "M 0 0 L 10 0",
    "move + line 格式（★项目行为：全精度，源码是 toFixed(2)）",
    "pathModel L223 / 偏离源码 L21556",
);
eq(
    G.commandsToPathD([{ command: "move-to", params: { x: 0, y: 0 } }], true),
    "M 0 0 Z",
    "★单条命令 + closed 也会加 Z（源码要求 parts.length>1 才加，pathModel 无此判断）",
    "pathModel L233 / 偏离源码 L21566",
);
eq(
    G.commandsToPathD(
        [{ command: "move-to", params: { x: 0, y: 0 } }, { command: "line-to", params: { x: 10, y: 0 } }],
        true,
    ),
    "M 0 0 L 10 0 Z",
    "闭合时加 Z",
    "L21566",
);
eq(
    G.commandsToPathD([{ command: "move-to", params: { x: 12.3456, y: 0 } }]),
    "M 12.3456 0",
    "★精度不取整（源码是 12.35；这里钉住项目既有行为，防止被误当成 bug 改掉）",
    "pathModel L226 / 偏离源码 L21556",
);

/* ══════════════ 六、平移（2 条）══════════════ */
setGroup("六、平移");

eq(
    G.translateCommands([{ command: "move-to", params: { x: 1, y: 2 } }], 10, 20),
    [{ command: "move-to", params: { x: 11, y: 22 } }],
    "move-to 平移",
    "L20945",
);
{
    const t = G.translateCommands(
        [{ command: "curve-to", params: { x: 1, y: 1, c1x: 2, c1y: 3, c2x: 4, c2y: 5 } }],
        10,
        100,
    );
    eq(
        t[0].params,
        { x: 11, y: 101, c1x: 12, c1y: 103, c2x: 14, c2y: 105 },
        "★curve-to 的 c1/c2 一起偏移",
        "L20945",
    );
}

/* ══════════════ 七、包围盒（4 条）══════════════ */
setGroup("七、包围盒");

{
    const box = G.bboxOfAnchors([{ x: 0, y: 0 }, { x: 10, y: 20 }]);
    eq([box.minX, box.minY, box.maxX, box.maxY], [0, 0, 10, 20], "无柄 → 就是点范围", "L62217");
}
{
    /* ★关键断言：明显鼓起的曲线，采样盒必须 < 控制点盒 */
    const pts = [
        { x: 0, y: 0, cpOut: { x: 0, y: -100 } },
        { x: 100, y: 0, cpIn: { x: 0, y: -100 } },
    ];
    const box = G.bboxOfAnchors(pts);
    const ctrlMinY = -100;
    ok(box.minY > ctrlMinY, `★曲线采样盒 minY(${box.minY.toFixed(2)}) 高于控制点(${ctrlMinY}) → 证明用采样不是取控制点`, "L62236");
    near(box.minY, -75, "鼓起曲线真实最低点 ≈ -75（三次贝塞尔 t=0.5：3/4 × -100）", 0.5, "L62239");
}
{
    const cmds = [
        { command: "move-to", params: { x: 0, y: 0 } },
        { command: "line-to", params: { x: 10, y: 10 } },
    ];
    const box = G.bboxOfCommands(cmds);
    eq([box.minX, box.minY, box.maxX, box.maxY], [0, 0, 10, 10], "命令流包围盒（直线）", "L20887");
}
eq(G.bboxOfCommands([]), null, "空命令 → null", "L20888");

/* ══════════════ 输出 ══════════════ */
const failed = results.filter((r) => !r.pass);
let last = "";
for (const r of results) {
    if (r.group !== last) { console.log(`\n── ${r.group} ──`); last = r.group; }
    const mark = r.pass ? "✅" : "❌";
    const d = r.pass ? "" : `\n      期望：${JSON.stringify(r.expected)}\n      实际：${JSON.stringify(r.actual)}`;
    console.log(`  ${mark} ${r.label}${r.src ? `  [${r.src}]` : ""}${d}`);
}
console.log(`\n[钢笔·几何] ${results.length} 条断言，通过 ${results.length - failed.length} 条${failed.length ? `，❌ ${failed.length} 条` : "，全部通过 ✅"}`);
if (failed.length) process.exit(1);
