/**
 * assert-group.mjs —— 分组卡片规则层（2026-11-17 用户定稿：折叠语义 + 同角色成组）
 *
 * 【口径】
 *  ① 连线 = 标的的**折叠**：画布上 1 条线（组→下游），下游收到组内每一张卡。
 *     不选"快捷创建 N 条线"，因为那种做法下后来加进组的卡不会自动连到下游。
 *  ② 同角色才能成组 → 组的下游永远唯一。
 *  ③ 组的下游**不另写表**，直接查 BUSINESS_FLOW（否则第二个 owner 必漂移）。
 *  ④ 组角色**不存字段**，由子卡现算（存了就会有"成员变了 role 没跟着变"）。
 *  ⑤ 只有业务节点能入组。
 *
 * 【阶段】本脚本先锁 S1 规则层；S2 折叠展开、S3 解散还原、S4 UI 各自补条目。
 */
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync, readFileSync, readdirSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");

let pass = 0;
const fails = [];
const eq = (name, a, b, ev) => {
    const same = JSON.stringify(a) === JSON.stringify(b);
    if (same) {
        pass += 1;
        console.log(`  ✅ ${name}${ev ? `  [${ev}]` : ""}`);
    } else {
        fails.push(name);
        console.log(`  ❌ ${name}${ev ? `  [${ev}]` : ""}\n      期望 ${JSON.stringify(b)}\n      实际 ${JSON.stringify(a)}`);
    }
};

async function bundle(entry, out) {
    execFileSync("npx", ["esbuild", join(ROOT, entry), "--bundle", "--platform=node", "--format=esm", "--external:react", "--external:react-dom", "--loader:.css=empty", `--outfile=${out}`], { cwd: ROOT, stdio: "pipe", shell: true });
    const m = await import(pathToFileURL(out).href + "?t=" + Date.now());
    if (existsSync(out)) unlinkSync(out);
    return m;
}

const G = await bundle("src/app/editor/business/groupRules.ts", join(HERE, "_gm1.mjs"));

/* 造节点：nodeType 决定角色（BUSINESS_ROLE_OF_TYPE）*/
const T = {
    review: "infinite-canvas.review",
    sheet: "infinite-canvas.sheet",
    contour: "infinite-canvas.contour",
    nesting: "infinite-canvas.nesting",
    template: "infinite-canvas.template-image",
    image: "infinite-canvas.image",
};
const mk = (nodeType, x, y, w = 300, h = 200) => ({ id: `${nodeType}-${x}-${y}`, nodeType, kind: "card", x, y, w, h, params: {} });

console.log("\n── 一、组角色：同角色才有值，混了/含非业务卡就 null ──");
eq("三张核对表 → review", G.groupRoleOf([mk(T.review, 0, 0), mk(T.review, 400, 0), mk(T.review, 800, 0)]), "review", "");
eq("混了核对表+轮廓 → null（口径②）", G.groupRoleOf([mk(T.review, 0, 0), mk(T.contour, 400, 0)]), null, "");
eq("含非业务节点（image）→ null（口径⑤）", G.groupRoleOf([mk(T.review, 0, 0), mk(T.image, 400, 0)]), null, "");
eq("空组 → null（没成员就没角色，不猜）", G.groupRoleOf([]), null, "");

console.log("\n── 二、组对业务透明：下游 = 成员的规则（不是给组另编一套）──");
{
    /*
     * ★ 2026-11-17 用户口径纠正后重写这一节。
     *   原来这里断言「组的下游 = 查 BUSINESS_FLOW 得到的角色下游」——
     *   那仍然是在给"组"算一套下游，属于架构错误（组只是容器）。
     *   现在断言的是：**组穿透成成员后，用它自己去查**，
     *   结论必须与单卡严格相等。
     */
    const FLOW2 = await bundle("src/app/editor/business/businessFlow.ts", join(HERE, "_gmE.mjs"));
    const downstreamViaPenetration = (nodes, gid) => {
        const biz = G.businessNodesOf(nodes.find((n) => n.id === gid), nodes);
        return FLOW2.allowedDownstreamOf(biz[0]?.nodeType ?? null);
    };
    const g = (id, nodeType) => ({ id, kind: "group", nodeType: "builtin.group", x: 0, y: 0, w: 100, h: 100, params: {} });
    const m = (id, nodeType, gid) => ({ id, kind: "card", nodeType, x: 0, y: 0, w: 100, h: 100, groupId: gid, params: {} });

    eq("核对表组 ⇒ 与单张核对表相同的下游",
        [...(downstreamViaPenetration([g("g1"), m("r1", T.review, "g1")], "g1") ?? [])].sort(),
        [...(FLOW2.allowedDownstreamOf(T.review) ?? [])].sort(), "★不增不减");
    eq("模板图片组 ⇒ 与单张模板图片相同（不含用料表）",
        [...(downstreamViaPenetration([g("g2"), m("t1", T.template, "g2")], "g2") ?? [])].sort(),
        [...(FLOW2.allowedDownstreamOf(T.template) ?? [])].sort(), "用户场景 1");
    eq("空组 ⇒ null（组里没东西，没有业务语义可判）",
        downstreamViaPenetration([g("g3")], "g3"), null, "而不是「组不能连」" );
}
console.log("\n── 三、组框公式（逐条对应标的 L41646-41657）──");
{
    const kids = [mk(T.review, 100, 100, 300, 200), mk(T.review, 500, 400, 300, 200)];
    const b = G.groupBoundsOf(kids, (n) => n.h);
    eq("x = min(子卡x) − 18", b.x, 100 - 18, "");
    eq("y = min(子卡y) − 52 − 18", b.y, 100 - 52 - 18, "52 是头部高度");
    eq("w = max(280, 跨度 + 36)", b.w, 800 - 100 + 36, "");
    eq("h = max(180, 跨度 + 52 + 36)", b.h, 600 - 100 + 52 + 36, "");
    eq("空组返回 null（不给一个默认框骗人）", G.groupBoundsOf([]), null, "");
    /* 最小尺寸兜底 */
    const tiny = G.groupBoundsOf([mk(T.review, 0, 0, 50, 40)], (n) => n.h);
    eq("单张小卡也要有最小宽 280", tiny.w, 280, "");
    eq("单张小卡也要有最小高 180", tiny.h, 180, "");
}

console.log("\n── 四、±1px 不写回（防抖，标的 L41658）──");
eq("差 1px → 不写回", G.groupBoundsChanged({ x: 100, y: 100, w: 400, h: 300 }, { x: 101, y: 100, w: 400, h: 300 }), false, "");
eq("差 2px → 写回", G.groupBoundsChanged({ x: 100, y: 100, w: 400, h: 300 }, { x: 102, y: 100, w: 400, h: 300 }), true, "");
eq("只有高度变也要写回", G.groupBoundsChanged({ x: 100, y: 100, w: 400, h: 300 }, { x: 100, y: 100, w: 400, h: 320 }), true, "");

console.log("\n── 五、摘要按业务角色计数（口径换成我们的表）──");
eq("三张核对表", G.groupSummaryOf([mk(T.review, 0, 0), mk(T.review, 1, 0), mk(T.review, 2, 0)]), "核对表 3", "");
eq("核对表 2 + 用料表 1（顺序固定，不随插入序变）", G.groupSummaryOf([mk(T.sheet, 0, 0), mk(T.review, 1, 0), mk(T.review, 2, 0)]), "核对表 2 · 用料表 1", "");
eq("空组", G.groupSummaryOf([]), "暂无业务节点", "");
/* ⚠ 判据必须跑在**剥离注释后**的代码上 —— 本项目已三次栽在"注释里引用旧代码，断言以为它还在" */
    const gnode = readFileSync(join(ROOT, "src/app/editor/nodes/GroupNode.tsx"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    eq("原来写死的「暂无可输出内容」已不在代码里", gnode.includes("暂无可输出内容"), false, "已改走 groupSummaryOf");
    eq("摘要确实调用规则层（不是卡片自己拼）", /groupSummaryOf\(children\)/.test(gnode), true, "");

console.log("\n── 六、建组校验的三条拒绝路径（提示必须不同）──");
{
    const one = G.evaluateGroupMembers([mk(T.review, 0, 0)]);
    eq("只选 1 张 → 拒绝", one.ok, false, "");
    eq("提示说「至少两张」", one.message.includes("至少需要两张"), true, "");
    const mixed = G.evaluateGroupMembers([mk(T.review, 0, 0), mk(T.contour, 400, 0)]);
    eq("混角色 → 拒绝", mixed.ok, false, "");
    eq("提示列出混了哪几类", mixed.message.includes("核对表") && mixed.message.includes("轮廓"), true, `实测：${mixed.message}`);
    const withImage = G.evaluateGroupMembers([mk(T.review, 0, 0), mk(T.review, 400, 0), mk(T.image, 800, 0)]);
    eq("混入非业务卡 → 排除它、照常建组", withImage.ok, true, "口径⑤：不静默吞掉，但也不拦路");
    eq("被排除的要报出来", withImage.excluded.length, 1, "");
    eq("included 只含业务卡", withImage.included.length, 2, "");
    eq("角色仍是 review", withImage.role, "review", "");
}

console.log("\n── 七、owner 唯一性（源码级）──");
{
    const rules = readFileSync(join(ROOT, "src/app/editor/business/groupRules.ts"), "utf8");
    const flow = readFileSync(join(ROOT, "src/app/editor/business/businessFlow.ts"), "utf8");
    eq("组下游查 BUSINESS_FLOW，没有第二张表", /GROUP_DOWNSTREAM\s*=|const groupDownstreamTable/.test(rules), false, "★出现就是第二个 owner");
    eq("组角色不存字段", /group\.role|business\.group\?\.\s*role/.test(rules), false, "★存了就会有成员/角色不同步");
    eq("角色中文名只有一份", (readFileSync(join(ROOT, "src/app/editor/business/types.ts"), "utf8").match(/export const BUSINESS_ROLE_LABEL/g) ?? []).length, 1, "");
}

console.log("\n── 八、S2 折叠展开：1 条组线 ≡ N 条直连线（跑真 producer 链）──");
{
    const P = await bundle("src/app/editor/business/flow/producers.ts", join(HERE, "_gm2.mjs"));
    const SRC = await bundle("src/app/editor/business/flow/source.ts", join(HERE, "_gm3.mjs"));
    const producers = P.SOURCE_PRODUCERS;

    /* 三张核对表，各带 2/1/1 行
       ★ 行数据必须放 params.protocolParams.table.rowCards —— rowsProducer(producers.ts:210)
         读的是 tableConfigOf(node).rowCards，不是 business.rows（放错就 0 份，
         而"两边都 0 份"会让所有相等断言假通过，所以下面专门加了一条 >0 的守卫）*/
    const mkReview = (id, x, rows, groupId) => ({
        id,
        nodeType: T.review,
        kind: "review",
        x,
        y: 0,
        w: 300,
        h: 200,
        ...(groupId ? { groupId } : {}),
        params: {
            protocolParams: {
                /**
                 * ★ 必须同时给 columns —— tableModel.ts:269 的 usable() 要求
                 *   `Array.isArray(cand.columns)`，只给 rowCards 会整表被判空，
                 *   结果 producer 产出 0 份（本轮就是这么假通过的，靠守卫抓出来）。
                 */
                table: {
                    columns: COLS12(["类别", "名称", "子部件名称", "尺寸", "数量", "利用率", "", "", "", "", "", "备注"]),
                    rowCards: rows.map((r, i) => ({ rid: `${id}-r${i}`, c: r })),
                },
            },
            business: { role: "review", rows: [] },
        },
    });
    const COLS12 = (arr) => {
        const out = arr.slice();
        while (out.length < 12) out.push("");
        return out;
    };
    const r1 = mkReview("rv1", 0, [COLS12(["环保板材", "A", "侧板", "60*40", "2"]), COLS12(["环保板材", "A", "顶板", "80*40", "1"])]);
    const r2 = mkReview("rv2", 400, [COLS12(["环保板材", "B", "门板", "70*45", "3"])]);
    const r3 = mkReview("rv3", 800, [COLS12(["环保板材", "C", "背板", "90*50", "1"])]);
    const group = { id: "grp1", nodeType: "infinite-canvas.group", kind: "group", x: -18, y: -70, w: 1200, h: 300, params: {} };
    const downstream = { id: "sheet1", nodeType: T.sheet, kind: "sheet", x: 0, y: 600, w: 300, h: 200, params: {} };

    /* 甲：三张核对表直连下游（N 条线）*/
    const directConns = [r1, r2, r3].map((rv) => ({ id: `c-${rv.id}`, from: rv.id, to: "sheet1", toPort: "rows" }));
    const nodesDirect = [r1, r2, r3, downstream];
    const A = SRC.collectInboundSources(nodesDirect, directConns, "sheet1", producers);

    /* 乙：三张核对表进组，只连 1 条组线（折叠）*/
    const grouped = [r1, r2, r3].map((rv) => ({ ...rv, groupId: "grp1" }));
    const groupConns = [{ id: "c-grp", from: "grp1", to: "sheet1", toPort: "rows" }];
    const nodesGroup = [...grouped, group, downstream];
    const B = SRC.collectInboundSources(nodesGroup, groupConns, "sheet1", producers);

    /* 逐字段比较（剥掉 viaGroupId —— 它就是用来区分两条路径的，不参与等价性）*/
    const strip = (list) => list.map((s) => ({ ...s, viaGroupId: undefined }));
    const norm = (list) => JSON.stringify(strip(list).slice().sort((a, b) => a.identity.localeCompare(b.identity)));
    /*
     * ★ 守卫：必须先证明"真的产出了数据"，否则下面所有相等比较都是 0 == 0 的假通过。
     *   （本轮实测就是这样：测试数据把行放错位置 → 两边都 0 份 → 七条全绿，全是假的。）
     */
    eq("守卫：直连确实产出了 4 份行数据（不是空对空）", A.length, 4, `实测 ${A.length}`);
    eq("折叠后下游收到的份数 = 直连的份数", B.length, A.length, `${A.length} 份`);
    eq("折叠与直连的数据**逐字段相同**", norm(B), norm(A), "★这就是折叠语义的验收标准");
    eq("每份的 fromNodeId 是成员卡而不是组（绑定/回溯靠它）", B.every((s) => ["rv1", "rv2", "rv3"].includes(s.fromNodeId)), true, "");
    eq("toPort 沿用组这条线的目标口", B.every((s) => s.toPort === "rows"), true, "");
    eq("viaGroupId 标出来源组（界面与断言可区分）", B.every((s) => s.viaGroupId === "grp1"), true, "");
    eq("直连时没有 viaGroupId", A.every((s) => s.viaGroupId === undefined), true, "");
    /* 成员按 (y,x) 排序 → rv1(x=0) 的两行在前，再 rv2(x=400)，再 rv3(x=800)。
       ★ 不是"每张卡一份"：一张核对表有几行就产几份（与直连完全一致）。 */
    const order = B.map((s) => s.fromNodeId);
    eq("展开顺序按位置：rv1 两行 → rv2 → rv3", order, ["rv1", "rv1", "rv2", "rv3"], `实测 ${JSON.stringify(order)}`);
    eq("成员越靠左上越先出现（不是文档/粘贴顺序）", order.indexOf("rv1") < order.indexOf("rv2") && order.indexOf("rv2") < order.indexOf("rv3"), true, "");
    /* 反例：文档顺序被打乱，展开顺序必须不变 */
    const B2 = SRC.collectInboundSources([group, r3 && { ...r3, groupId: "grp1" }, r2 && { ...r2, groupId: "grp1" }, r1 && { ...r1, groupId: "grp1" }, downstream], groupConns, "sheet1", producers);
    eq("文档顺序变了，展开顺序仍按位置（不抖动）", norm(B2), norm(B), "★否则下游 rows 顺序会随粘贴/撤销变");
    /* 空组 */
    const emptyGroupConns = [{ id: "c-eg", from: "grp9", to: "sheet1", toPort: "rows" }];
    const emptyNodes = [{ id: "grp9", nodeType: "infinite-canvas.group", kind: "group", x: 0, y: 0, w: 300, h: 200, params: {} }, downstream];
    eq("空组连过来 → 0 份（不猜、不报错，但界面会提示组是空的）", SRC.collectInboundSources(emptyNodes, emptyGroupConns, "sheet1", producers).length, 0, "");
}

console.log("\n── 九、S2 源码级：折叠只有一个入口 ──");
{
    const src = readFileSync(join(ROOT, "src/app/editor/business/flow/source.ts"), "utf8");
    const codeOnly = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const body = codeOnly(src);
    /* ★ 2026-11-17 架构变更：组的展开从"读取端穿透"移到"产出端 producer"（用户口径乙），
       所以 source.ts 里**一处都不该有**组特判；组只活在 producers.ts 的 groupProducer。 */
    eq("读取端没有组特判（无穿透）", (body.match(/kind === "group"/g) ?? []).length, 0, "★组只在产出端存在");
    eq("去重键不含 viaGroupId（否则折叠会被算成两份）", /`\$\{s\.fromNodeId\}\|\$\{s\.sourceKind\}\|\$\{s\.identity\}`/.test(src), true, "");
    eq("FlowSource 声明了 viaGroupId 为可选", /viaGroupId\?: string;/.test(src), true, "");
}

console.log("\n── 十、解散 = 线消失（用户口径，不还原成 N 条）──");
{
    /*
     * 用户 2026-11-17：「组被删除后，连线也应该断开，不像现在这样组删除，
     *   节点就恢复与下游节点单独连线了。」
     * 所以解散/删组的连线效果相同：组卡的线清掉，**不还给成员**。
     * 具体实现在通用删卡逻辑里（useCanvasDoc 的 `filter(!idSet.has(from/to))`），
     * 组这边不参与 —— 这正是"组是普通节点"的体现。
     */
    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const doc = strip(readFileSync(join(ROOT, "src/app/editor/state/useCanvasDoc.ts"), "utf8"));
    const stage = strip(readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8"));
    eq("删组卡走通用清线（与其相关的线全删）", /setConnections\(\(prev\) => prev\.filter\(\(c\) => !idSet\.has\(c\.from\) && !idSet\.has\(c\.to\)\)\)/.test(doc), true, "★不还原");
    eq("解散不自己处理连线", /unfoldOnUngroup/.test(stage), false, "");
    eq("没有「把组线还给成员」的函数", /restoreGroupLines|splitOutOfGroup/.test(stage), false, "");
}
console.log("\n── 十一、S4-a 建组校验确实消费了规则层（源码级）──");
{
    const stage = readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8");
    const codeOnly = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const body = codeOnly(stage);
    const seg = body.slice(body.indexOf("const groupSelection"), body.indexOf("const ungroupSelection"));
    eq("groupSelection 确实调了 evaluateGroupMembers", /evaluateGroupMembers\(selected\)/.test(seg), true, "★规则不许在组件里重写一遍");
    eq("被拒时把原因 toast 出来（不静默返回）", /if \(!verdict\.ok\) \{\s*setToast\(verdict\.message\)/.test(seg), true, "");
    eq("排除非业务卡时报出数量", /verdict\.excluded\.length/.test(seg), true, "");
    eq("入组的只有 verdict.included（不是原始 selected）", /const picked = verdict\.included;/.test(seg), true, "★用 selected 就等于绕过校验");
    eq("标题按成员角色命名（不再写死「新建分组」）", /BUSINESS_ROLE_LABEL\[verdict\.role/.test(seg) && !/title: "新建分组"/.test(seg), true, "");
    eq("校验规则只在 groupRules 一处（组件里没有混角色判断）", /role !== r|groupRoleOf/.test(seg), false, "出现就是第二个 owner");
}

console.log("\n── 十二、S4-b 组框重算（照标的 zy/s6 的三个时机）──");
{
    const stage = readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8");
    const codeOnly = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const body = codeOnly(stage);
    const seg = body.slice(body.indexOf("const groupSelection"), body.indexOf("const ungroupSelection"));
    eq("建组走 groupBoundsOf（不再自己写公式）", /groupBoundsOf\(picked/.test(seg), true, "");
    eq("建组用视觉高度而不是 n.h", /visualHeightOf\(n, measured\[n\.id\]/.test(seg), true, "标的 zy 用的是 rn(M)");
    eq("公式常量不在组件里重写（280/180 只该在 groupRules）", /Math\.max\(280,/.test(body), false, "★出现就是第二个 owner");
    eq("整体缩放结束重算父组框", /onMultiResizeEnd[\s\S]{0,900}groupBoundsOf\(kids/.test(body), true, "标的 s6 L46963");
    eq("重算前先确认有父组（无组时原样返回 prev，不空转）", /if \(!parentIds\.size\) return prev;/.test(body), true, "");
    /* 标的只在三个时机重算：建组 / 整理 / 整体缩放结束。拖单张卡不重算。 */
    const dragSeg = body.slice(body.indexOf("onDragEnd"), body.indexOf("onDragEnd") + 1600);
    eq("拖动单张卡后不重算组框（照标的，不自作主张加第四个时机）", /groupBoundsOf/.test(dragSeg), false, "要放开需用户先批准");
    /* 规则层公式与标的逐条对应 */
    eq("zy 常量：留白 18", G.GROUP_PAD, 18, "标的 He=18 / s=18");
    eq("zy 常量：头部 52", G.GROUP_HEAD, 52, "标的 mt=52 / u=52");
    eq("zy 常量：最小宽 280", G.GROUP_MIN_W, 280, "");
    eq("zy 常量：最小高 180", G.GROUP_MIN_H, 180, "");
}

console.log("\n── 十三、S4-c 分组改名（照标的 L68938-68951 四个行为）──");
{
    const gnode = readFileSync(join(ROOT, "src/app/editor/nodes/GroupNode.tsx"), "utf8");
    const codeOnly = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const body = codeOnly(gnode);
    eq("不再无条件 readOnly（只读画布才锁）", /readOnly=\{!editable\}/.test(body), true, "");
    eq("受控值用 node.title（标的 v-model=l.title）", /value=\{node\.title \?\? ""\}/.test(body), true, "");
    eq("写入走 doc.updateNode（不另造入口）", /doc\.updateNode\(node\.id, \(cur\) => \(\{ \.\.\.cur, title: next \}\)\)/.test(body), true, "惯例同 ImageBizNode:214");
    eq("有「点击修改分组名称」提示（标的同名）", /title="点击修改分组名称"/.test(body), true, "");
    eq("pointerdown 阻止冒泡（否则改名会把整组拖走）", /onPointerDown=\{\(e\) => e\.stopPropagation\(\)\}/.test(body), true, "★标的 L68942 就是这个 stop");
    eq("只读时 onChange 也拦住（不只靠 readOnly 属性）", /if \(!editable\) return;/.test(body), true, "");
    /*
     * ★ 2026-11-20 判据分工定稿：改名是**操作**，不是格内编辑 → 用权限 doc.canEdit。
     *   原来绑 doc.editable（含缩放门）会让"缩小画布后连组名都改不了"，
     *   标的同类按钮（表格卡头部 L69888）用的就是权限 !je.value，不看缩放。
     */
    eq("判据用 doc.canEdit（操作类不看缩放）", /const editable = doc\.canEdit;/.test(body), true, "");
    eq("★不再绑缩放门 doc.editable", /doc\.editable\(node\.id\)/.test(body), false, "缩放门只管表格格内编辑");
}

console.log("\n── 十四、S5 清理：按钮不能只有 UI 没有行为 ──");
{
    const menu = readFileSync(join(ROOT, "src/app/editor/nodes/CardQuickMenu.tsx"), "utf8");
    const stage = readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8");
    const flow = readFileSync(join(ROOT, "src/app/editor/business/businessFlow.ts"), "utf8");
    const codeOnly = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const menuBody = codeOnly(menu);
    const stageBody = codeOnly(stage);
    /*
     * ★ 2026-11-21 变更：整理按钮从「直接执行」改成「打开下拉」（用户口径
     *   「排列直接用现状整理按钮下拉不同模式」）。
     *   所以判据从「调 onArrange()」变成「打开 arrange 下拉」。
     */
    eq("arrange 按钮有 handler（打开下拉）", /rule\.id === "arrange"\) setOpenMenu/.test(menuBody), true, "★之前有 UI 无行为，点了什么都不发生");
    /*
     * ★ 2026-11-21 变更：用户要求「整理下拉不同模式」→ 回调从 onArrange（无参）
     *   改成 onArrangeByLayout(layout)（带布局参数）。四层链路查新的名字，
     *   落点从 arrangeGroupContents（网格树形）改成
     *   arrangeGroupContentsByLayout（5 种策略）—— 那是小云雀 arrangeNodes 的等价。
     */
    eq("onArrangeByLayout 四层都接通（声明/解构/传递/调用）", [
        /onArrangeByLayout\?: \(layout: ArrangeLayout\) => void;/.test(menuBody),
        /onArrangeByLayout,/.test(menuBody),
        /onArrangeByLayout=\{onArrangeByLayout\}/.test(codeOnly(readFileSync(join(ROOT, "src/app/editor/nodes/NodeCard.tsx"), "utf8"))),
        /onArrangeByLayout=\{n\.kind === "group" \? \(layout\) => arrangeGroupContentsByLayout\(n\.id, layout\)/.test(stageBody),
    ], [true, true, true, true], "EditorStage → NodeCard → CardQuickMenu");
    eq("画布级整理只有一个实现（canvasAutoLayout，不再有 organizeCanvas 5 连拍）", (stageBody.match(/canvasAutoLayout\(/g) ?? []).length, 1, "★2026-11-22 换成小云雀算法");
    /*
     * ★ 2026-11-17（P4）修正：S5 这里原本断言"分组整理复用 runOrganize"——**那条是错的**。
     *   画布整理 Qh 的作用域 `!be.groupId`（L41608）排除组成员，接过去等于点了没反应；
     *   标的组内整理是 FA 网格（L50934）。所以现在要断言的是**两者各走各的**：
     *   组卡 → groupGridArrange；画布 → organizeCanvas；谁都不许冒充谁。
     */
    eq("组内整理走网格（FA），与画布整理分离", /arrangeGroupContents/.test(stageBody) && /groupGridArrange\(/.test(stageBody), true, "P4 纠正了 S5 的错接");
    eq("组卡整理不再调画布整理", /onArrange=\{[^}]*runOrganize/.test(stageBody), false, "");
    eq("group-download 死菜单项已移除", /group-download/.test(menuBody), false, "业务节点没有下载组内图片");
    eq("businessFlow 不再宣称「各连一条」（那是错误注释）", /组内每张核对表各连一条/.test(codeOnly(flow)), false, "★错误注释会误导下一个改代码的人");
    eq("注释改正为折叠语义", /组是\*\*折叠\*\*/.test(flow), true, "");
}

console.log("\n── 十五、S6 命中判定（照标的 vC L64661-64664 矩形相交）──");
{
    const mkCard = (id, x, y, w, h) => ({ id, x, y, w, h });
    /* 两个**真的互相重叠**的组框（gA 0-400，gB 300-700 → 300-400 是重叠带）*/
    const groups = [mkCard("gA", 0, 0, 400, 300), mkCard("gB", 300, 0, 400, 300)];
    const noParent = () => undefined;

    eq("完全在组框内 → 命中", G.groupHitOf(mkCard("c1", 100, 100, 60, 60), groups, noParent)?.id, "gA", "");
    eq("★只压到 gA 边缘 1px（中心已越过 gA）→ 不命中 gA，落进 gB", G.groupHitOf(mkCard("c2", 380, 100, 60, 60), groups, noParent)?.id, "gB", "2026-11-21 改：祖先 L15502 是【中心点】判定；中心 410 越过 gA 右界 400，但在 gB(300..700) 内");
    eq("两个组框都不挨着 → 不命中", G.groupHitOf(mkCard("c3", 2000, 100, 60, 60), groups, noParent), null, "");
    eq("刚好贴边不重叠 → 不命中（严格大于）", G.groupHitOf(mkCard("c4", -60, 100, 60, 60), groups, noParent), null, "right=0 不 > gA.x=0");
    eq("落在两框重叠带里 → 取候选数组第一个（照标的 HE 的 [0]）", G.groupHitOf(mkCard("c5", 320, 100, 20, 20), groups, noParent)?.id, "gA", "顺序依据标的未明，已登记");
    eq("组卡拖到自己身上不算（s.id !== card.id）", G.groupHitOf(mkCard("gA", 100, 100, 60, 60), groups, noParent)?.id, undefined, "gA 被跳过；gA 的框也不与 gB 相交");
    eq("组卡拖到另一个组框里 → 可以命中（那是跨组移动，由提交侧处理）", G.groupHitOf(mkCard("gA", 400, 100, 60, 60), groups, noParent)?.id, "gB", "");

    /* 防重复入组：c9 已在 gA 里 → gA 不算命中（标的 Cw 排除） */
    const parentOf = { c9: { groupId: "gA" } };
    eq("★已在该组内的卡，仍算命中（完全照标的）", G.groupHitOf(mkCard("c9", 100, 100, 60, 60), groups, (id) => parentOf[id])?.id ?? null, "gA", "标的 Cw(ye,we.id) 恒 false → 不排除当前组");
    eq("已在 gA 里的卡拖到 gB 框内 → 命中 gB（跨组移动）", G.groupHitOf(mkCard("c9", 400, 100, 60, 60), groups, (id) => parentOf[id])?.id, "gB", "");
    /* 环：gA.groupId=gB、gB.groupId=gA、cX 在 gA 里 → 上溯必须终止，且两个组都被当祖先排除 */
    const cyclic = { gA: { groupId: "gB" }, gB: { groupId: "gA" }, cX: { groupId: "gA" } };
    const t0 = Date.now();
    const r = G.groupHitOf(mkCard("cX", 400, 100, 60, 60), groups, (id) => cyclic[id]);
    eq("数据成环也不死循环（seen 防环，立刻返回）", Date.now() - t0 < 10, true, `实测 ${Date.now() - t0}ms`);
    eq("★环上的组也算命中（不再靠祖先排除）", r?.id ?? null, "gB", "与标的同结果；环绕风险另有防护");
    /* 空候选 */
    eq("画布上没有组 → 不命中且不报错", G.groupHitOf(mkCard("c6", 0, 0, 60, 60), [], noParent), null, "");

    /* 拖入的角色校验（标的没这限制，是我们口径①要求的） */
    const label = (x) => ({ review: "核对表", sheet: "用料表", contour: "轮廓" })[x] ?? x;
    eq("核对表拖进核对表组 → 放行", G.canDropIntoGroup(["review"], ["review", "review"], label), null, "");
    eq("核对表拖进用料表组 → 拒绝并说明", G.canDropIntoGroup(["review"], ["sheet", "sheet"], label), "这个组是「用料表」组，只能放同类卡", "");
    eq("非业务卡（role=null）拖入 → 拒绝", G.canDropIntoGroup([null], ["review"], label), "分组只收业务节点（核对表 / 用料表 / 轮廓 / 排版…）", "");
    eq("空组接受任何业务卡（还没有角色可对比）", G.canDropIntoGroup(["contour"], [], label), null, "");
    eq("拖两张不同角色的卡进同一个组 → 拒绝", G.canDropIntoGroup(["review", "sheet"], [], label), "这个组是「核对表」组，只能放同类卡", "多选一起拖也不能混");
}

console.log("\n── 十六、S6 拖入链路接通了（源码级；交互交用户手测）──");
{
    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const stage = strip(readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8"));
    const ncard = strip(readFileSync(join(ROOT, "src/app/editor/nodes/NodeCard.tsx"), "utf8"));
    const css = readFileSync(join(ROOT, "src/styles/canvas-app.css"), "utf8");

    /* ① 拖动中的高亮 */
    eq("有 dropTarget 状态", /const \[dropTarget, setDropTarget\] = useState<string \| null>\(null\)/.test(stage), true, "");
    eq("拖动中算命中（用原坐标+位移，不读 state 新值）", /groupHitOf\(\s*\{ id: card\.id, x: card\.x \+ dx, y: card\.y \+ dy/.test(stage), true, "标的 HE 就是 e.x + lastDx");
    eq("只在变化时写（不每帧 setState）", /setDropTarget\(\(prev\) => \(prev === hit \? prev : hit\)\)/.test(stage), true, "标的 L64988");
    eq("松手清除高亮", /setDropTarget\(null\)/.test(stage), true, "标的 L65019/L65120");
    eq("画布没有组时不空跑一遍", /if \(groupRects\.length\)/.test(stage), true, "");

    /* ② 提交 */
    eq("提交点在松手那一次（onDragMove 带 items 的分支）", /commitGroupMembership\(items\)/.test(stage), true, "");
    eq("提交只有一处调用（定义行是 `= (items` 不计入）", (stage.match(/commitGroupMembership\(/g) ?? []).length, 1, "★多处调用就是多套入组规则");
    eq("命中→入组", /updates\.set\(node\.id, \{ groupId: hit\.id \}\)/.test(stage), true, "标的 L65064");
    eq("没命中→出组（标的 L65066 的行为）", /updates\.set\(node\.id, \{ groupId: undefined \}\)/.test(stage), true, "用户批准的标的语义，不是我的建议");
    eq("拖组卡本身不动成员", /if \(!node \|\| node\.kind === "group"\) continue;/.test(stage), true, "标的 L65058");
    eq("角色不合就拒绝入组", /if \(deny\) \{\s*denied = deny;\s*continue;/.test(stage), true, "口径①");
    eq("拒绝必须 toast，不静默", /if \(denied\) setToast\(denied\)/.test(stage), true, "");
    eq("旧组和新组都要重算", /if \(before\) touchedGroups\.add\(before\);\s*\n\s*touchedGroups\.add\(hit\.id\)/.test(stage), true, "标的 L65069-65074");
    eq("组框重算沿 groupId 递归到父组（带 seen 防环）", /if \(g\.groupId\) queue\.push\(g\.groupId\)/.test(stage) && /if \(seen\.has\(gid\)\) continue;/.test(stage), true, "标的 Kg L51062-51072");

    /* ③ 渲染与样式 */
    eq("EditorStage 把 dropTarget 传给卡片", /dropTarget=\{dropTarget === n\.id\}/.test(stage), true, "标的 L68071 Cn.value === l.id");
    eq("NodeCard 有 drop-target 类", /dropTarget \? "drop-target" : ""/.test(ncard), true, "该类早就在，只是没人传值");
    eq("CSS 有拖入态（绿）", /\.node\.kind-group\.drop-target \.group-node\[data-v-11564ed9\][\s\S]{0,220}#22a467/.test(css), true, "照标的 rrBi3HVh.css");
    eq("CSS 有选中态（蓝）—— 两态必须能区分", /\.node\.kind-group\.selected \.group-node\[data-v-11564ed9\][\s\S]{0,160}#2698ff/.test(css), true, "★只有一种颜色就分不出意图");
    eq("空态文案在拖入时也变绿（标的同条）", /drop-target \.group-node-empty[\s\S]{0,80}#178653/.test(css), true, "");
    eq("组框有颜色过渡（标的自带 .16s）", /transition: border-color 0\.16s ease/.test(css), true, "硬跳会显得闪烁");
}

console.log("\n── 十七、P1 成员排序照标的 RH（分行容差 24px，L6724-6738）──");
{
    const ids = (list) => list.map((c) => c.id);
    /* 同一排但 y 有参差：硬 (y,x) 会拆成三行，RH 必须归为一行并按 x 排 */
    const row = [
        { id: "c3", x: 800, y: 112 },
        { id: "c1", x: 100, y: 100 },
        { id: "c2", x: 400, y: 124 },
    ];
    eq("y 差 24px 内视为同一排，行内按 x", ids(G.groupOrderOf(row)), ["c1", "c2", "c3"], "硬排序会得到 c1,c3,c2");
    eq("容差边界：24px 归一行", ids(G.groupOrderOf([{ id: "a", x: 0, y: 100 }, { id: "b", x: 10, y: 124 }])), ["a", "b"], "");
    eq("超过容差：25px 分两排", ids(G.groupOrderOf([{ id: "a", x: 0, y: 100 }, { id: "b", x: 10, y: 125 }])), ["a", "b"], "顺序仍 a,b（按 y 分行）");
    eq("两排时先上排后下排", ids(G.groupOrderOf([
        { id: "d1", x: 500, y: 300 },
        { id: "a1", x: 100, y: 100 },
        { id: "a2", x: 50, y: 110 },
        { id: "d2", x: 100, y: 305 },
    ])), ["a2", "a1", "d2", "d1"], "行内按 x：a2(50) 在 a1(100) 前");
    eq("同位置按 id 稳定（不随入参顺序变）", ids(G.groupOrderOf([
        { id: "z", x: 10, y: 10 }, { id: "a", x: 10, y: 10 },
    ])), ["a", "z"], "");
    const input = [{ id: "b", x: 2, y: 2 }, { id: "a", x: 1, y: 1 }];
    G.groupOrderOf(input);
    eq("不改动入参数组", ids(input), ["b", "a"], "标的也是 [...n] 再排");
    eq("空数组安全", G.groupOrderOf([]), [], "");
    /* 排序必须只有一个 owner */
    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const rules = strip(readFileSync(join(ROOT, "src/app/editor/business/groupRules.ts"), "utf8"));
    const src = strip(readFileSync(join(ROOT, "src/app/editor/business/flow/source.ts"), "utf8"));
    eq("网格内部走 groupOrderOf（不再自己 sort y,x）", /groupOrderOf\(members\)/.test(rules) && !/members\.slice\(\)\.sort\(\(a, b\) => a\.y - b\.y/.test(rules), true, "");
    const prod = strip(readFileSync(join(ROOT, "src/app/editor/business/flow/producers.ts"), "utf8"));
    eq("组 producer 用 groupOrderOf 定序", /groupOrderOf\(ctx\.nodes\.filter/.test(prod), true, "★成员顺序=下游数据顺序，与整理同口径");
    eq("容差常量只有一个值", G.GROUP_ROW_TOLERANCE, 24, "标的 L6732 的 24");
}

console.log("\n── 十八、P2 组框写回产生新对象 + 拖组/拖子卡双向带动 ──");
{
    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const stage = strip(readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8"));
    const inter = strip(readFileSync(join(ROOT, "src/app/editor/useViewportInteraction.ts"), "utf8"));

    /* ① 组框写回必须是新对象（标的 Object.assign 靠 Vue 可变对象生效，我们照抄会静默失效）*/
    eq("组框写回不再原地 Object.assign", /Object\.assign\(\s*g\s*,/.test(stage), false, "★引用不变→memo 判定无变化→界面不动");
    eq("改为 boundsPatch 新对象映射", /boundsPatch\.set\(gid, \{ \.\.\.b, updatedAt: Date\.now\(\) \}\)/.test(stage) && /return p \? \{ \.\.\.n, \.\.\.p \} : n;/.test(stage), true, "");
    eq("无变化时直接返回原数组（不空转重渲染）", /if \(!boundsPatch\.size\) return next;/.test(stage), true, "");

    /* ② 拖组带动成员 + 拖子卡带动整组（标的 Ai L64783-64795 / RE / L64787）*/
    eq("有 expandGroups 递归纳入子卡", /const expandGroups = \(ids: Set<string>\) => \{/.test(inter), true, "");
    eq("递归包含嵌套组（子卡是组就继续入栈）", /if \(child\.kind === "group"\) stack\.push\(child\.id\)/.test(inter), true, "照标的 RE L64679");
    eq("带 seen 防环", /if \(seen\.has\(gid\)\) continue;/.test(inter), true, "");
    /*
     * ★ 2026-11-17 **修正**：这条断言原来锁的是错误行为。
     *   我当时把标的 L64787-64795 理解成"拖子卡带动整组"，
     *   但读原文后确认那个集合只用于 `groupOutputs: ax(g)`（同步下游数据），
     *   不参与 origin（真正移动的集合）。把它塞进移动集合会导致
     *   「拖成员卡时整组跟着走 → 卡片永远出不了组框/拖不进别的组」。
     */
    eq("拖子卡时**不**把所属组纳入移动集合（否则出不了组）", /const owner = all\.find\(\(x\) => x\.id === id\)\?\.groupId;/.test(inter), false, "★标的 origin 只含选中卡与被选中组的成员");
    eq("组卡自身被选中时，成员跟着动（这条是对的）", /expandGroups\(idSet\)/.test(inter), true, "照 RE L64679");
    eq("集合扩展只有一处（不是拖拽与提交各写一套）", (inter.match(/expandGroups\(/g) ?? []).length, 1, "★两处就是第二个 owner");
}

console.log("\n── 十九、P3 自动收纳照标的 zA（载入修复，不是拖入）──");
{
    const G = await bundle("src/app/editor/business/groupRules.ts", join(HERE, "_gm7.mjs"));
    const vh = (n) => n.h;
    const grp = (id, x, y, w, h, groupId) => ({ id, kind: "group", nodeType: "infinite-canvas.group", x, y, w, h, ...(groupId ? { groupId } : {}), params: {} });
    const kid = (id, x, y, w, h, groupId) => ({ id, kind: "review", nodeType: T.review, x, y, w, h, groupId, params: {} });

    /* 脱节：组框在 (0,0,400,300)，成员跑到 (2000,2000) 完全不交 → 成员应被平移回框内 */
    {
        const g = grp("g1", 0, 0, 400, 300);
        const m = [kid("m1", 2000, 2000, 300, 200, "g1"), kid("m2", 2400, 2000, 300, 200, "g1")];
        const r = G.groupReflowOnLoad([g, ...m], vh);
        eq("脱节时返回结果（相交时返回 null）", !!r, true, "");
        /* 标的 L51031-51032：dx = 组x + 18 - 成员minX，dy = 组y + 52 + 18 - 成员minY */
        eq("第一张平移到 组x+18", r.nodes.find((n) => n.id === "m1").x, 0 + 18, "照 L51031");
        eq("第一张平移到 组y+52+18", r.nodes.find((n) => n.id === "m1").y, 0 + 52 + 18, "52 是头部，成员永远在头部下方");
        eq("整体位移一致（m2 与 m1 相对位置不变）", r.nodes.find((n) => n.id === "m2").x - r.nodes.find((n) => n.id === "m1").x, 400, "");
        eq("组框宽按成员跨度重算", r.nodes.find((n) => n.id === "g1").w, Math.max(280, 2700 - 2000 + 36), "L51036 W-E+36");
        eq("组框高含头部", r.nodes.find((n) => n.id === "g1").h, Math.max(180, 2200 - 2000 + 52 + 36), "L51037 de-L+52+36");
        eq("平移了几张", r.movedCards, 2, "");
    }
    /* 没脱节 → 一律不动，并返回 null（据此不写盘）*/
    {
        const g = grp("g1", 0, 0, 800, 600);
        const m = [kid("m1", 100, 100, 300, 200, "g1")];
        eq("成员在框内 → null（不动、不写盘）", G.groupReflowOnLoad([g, ...m], vh), null, "★打开一次就脏一遍是错的");
    }
    /* 部分压边（相交）也不算脱节 */
    {
        const g = grp("g1", 0, 0, 400, 300);
        const m = [kid("m1", 380, 280, 300, 200, "g1")];
        eq("只压到一点边（相交）→ 不动", G.groupReflowOnLoad([g, ...m], vh), null, "L51025 判据是不相交才动");
    }
    /* 嵌套：先收纳最深层，父组随后重算 */
    {
        const outer = grp("gOuter", 0, 0, 400, 300);
        const inner = grp("gInner", 0, 0, 300, 200, "gOuter");
        const m = kid("m1", 3000, 3000, 300, 200, "gInner");
        const r = G.groupReflowOnLoad([outer, inner, m], vh);
        eq("有脱节的嵌套组也会处理", !!r, true, "");
        eq("内层成员落回内层框", r.nodes.find((n) => n.id === "m1").x, 18, "最深层先收纳");
        eq("内层组仍在原位（它自己没被移动，只是子卡回来）", r.nodes.find((n) => n.id === "gInner").x, 0, "");
        eq("父组包围盒随后重算（照 Kg 递归）", r.nodes.find((n) => n.id === "gOuter").w >= 280, true, `实测 ${r.nodes.find((n) => n.id === "gOuter").w}`);
    }
    /* 拖入提交路径里不该有收纳（zA 只属于载入修复）*/
    {
        const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
        const stage = strip(readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8"));
        const mig = strip(readFileSync(join(ROOT, "src/app/editor/business/migrate.ts"), "utf8"));
        eq("收纳只接进载入修复链", /migrateGroupReflow\(current\)/.test(mig) && /groupReflowOnLoad\(nodes/.test(mig), true, "标的 zA 在 L48207 修复串");
        eq("拖入提交里没有收纳（我原先排错了位置）", /groupReflowOnLoad/.test(stage), false, "★出现就是把修复当交互");
    }
}

console.log("\n── 二十、P4 组内整理照标的 FA（网格，不是画布整理）──");
{
    const G = await bundle("src/app/editor/business/groupRules.ts", join(HERE, "_gm8.mjs"));
    const G0 = { x: 1000, y: 500 };
    const card = (id, x, y, w = 300, h = 200) => ({ id, x, y, w, h });

    /* 4 张等大卡、排成 2×2 → FA 应算出 2 列 2 行 */
    {
        const m = [card("a", 0, 0), card("b", 400, 0), card("c", 0, 300), card("d", 400, 300)];
        const r = G.groupGridArrange(G0, m);
        eq("4 张排成 2 列", r.columns, 2, "round(sqrt(4*1))=2");
        eq("4 张排成 2 行", r.rows, 2, "");
        eq("第 1 张落在 组x+18", r.positions[0].x, 1000 + 18, "L50961 组x+18+colX");
        eq("第 1 张落在 组y+52+18", r.positions[0].y, 500 + 52 + 18, "52 头部 + 18 留白");
        eq("第 2 张 = 第1张 + 列宽 + 16 间距", r.positions[1].x - r.positions[0].x, 300 + 16, "L50958 Ne*16");
        eq("第 3 张换行 = 第1张 + 行高 + 16", r.positions[2].y - r.positions[0].y, 200 + 16, "L50959");
        eq("组框宽 = 36 + 2*300 + 1*16", r.bounds.w, Math.max(280, 36 + 600 + 16), "L50963");
        eq("组框高 = 88 + 2*200 + 1*16", r.bounds.h, Math.max(180, 88 + 400 + 16), "L50964");
    }
    /* 空组 → null（调用方提示「分组内没有需要整理的节点」）*/
    eq("空组返回 null", G.groupGridArrange(G0, []), null, "标的 L50940");
    /* 单张 → 1 列 1 行，组框仍满足最小尺寸 */
    {
        const r = G.groupGridArrange(G0, [card("a", 0, 0, 100, 80)]);
        eq("单张 = 1 列 1 行", [r.columns, r.rows], [1, 1], "");
        eq("单张也满足最小宽 280", r.bounds.w, 280, "");
        eq("单张也满足最小高 180", r.bounds.h, 180, "");
    }
    /* 宽扁分布（宽高比被钳到 3）→ 列数 = round(sqrt(n*3)) */
    {
        const m = [];
        for (let i = 0; i < 9; i += 1) m.push(card("m" + i, i * 400, 0));
        const r = G.groupGridArrange(G0, m);
        eq("9 张宽扁 → 列数按 clamp(3) 算", r.columns, Math.max(1, Math.min(9, Math.round(Math.sqrt(9 * 3)))), "L50949-50950");
    }
    /* 大小不一 → 列宽取该列最大、行高取该列最大 */
    {
        const m = [card("a", 0, 0, 100, 50), card("b", 200, 0, 400, 300)];
        const r = G.groupGridArrange(G0, m);
        eq("列宽取该列最大值（不是平均）", r.bounds.w >= 36 + 400, true, "L50954 max，避免互相压叠");
    }
    /* 落位必须用 groupOrderOf 的顺序（P1 已锁）*/
    {
        const m = [card("c3", 800, 112), card("c1", 100, 100), card("c2", 400, 124)];
        const r = G.groupGridArrange(G0, m);
        eq("同日排按 x 落位（c1 在前）", r.positions.map((p) => p.id), ["c1", "c2", "c3"], "P1 的 RH 排序生效");
    }
    /* 接线：组卡整理必须走网格，不许再走画布整理 */
    {
        const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
        const stage = strip(readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8"));
        eq("组卡整理调 arrangeGroupContents", /onArrange=\{n\.kind === "group" \? \(\) => arrangeGroupContents\(n\.id\)/.test(stage), true, "");
        eq("组卡整理不再调 runOrganize", /onArrange=\{[^}]*runOrganize/.test(stage), false, "★Qh 排除组成员，接它是「点了没反应」");
        eq("网格算法只在一处", /groupGridArrange\(/.test(stage), true, "调 groupRules 的实现");
        eq("空组提示照标的文案", /"分组内没有需要整理的节点"/.test(stage), true, "L50940");
        eq("成功提示照标的文案", /已整理分组内 \$\{members\.length\} 个节点/.test(stage), true, "L50968");
    }
}

console.log("\n── 二十一、P5 整理双语义（连通体扩展，照 Qh L41571-41608）──");
{
    const G = await bundle("src/app/editor/business/groupRules.ts", join(HERE, "_gm9.mjs"));
    const cards = [
        { id: "a" }, { id: "b" }, { id: "c" }, { id: "x" },
        { id: "g1", groupId: undefined }, { id: "m1", groupId: "g1" }, { id: "m2", groupId: "g1" },
    ];
    const conns = [
        { from: "a", to: "b" }, { from: "b", to: "c" },
        { from: "g1", to: "x" },
    ];

    eq("没选中 → null（整理全画布）", G.connectivityScopeOf([], conns, cards), null, "Qh L41567");
    eq("选中链上一张 → 扩展成整条链", G.connectivityScopeOf(["a"], conns, cards), ["a", "b", "c"], "★这就是「整理连接节点」");
    eq("选中链中间一张 → 同样整条链", G.connectivityScopeOf(["b"], conns, cards), ["a", "b", "c"], "BFS 双向扩张");
    eq("孤立节点 → 只有自己", G.connectivityScopeOf(["a"], [], cards), ["a"], "");
    eq("选中多张 → 不扩展（用户意图是整理他选的）", G.connectivityScopeOf(["a", "x"], conns, cards), ["a", "x"], "★扩展会挪走他没选的卡 = 越权");
    /* g1 自身没有 groupId → 它是"顶层节点"，应当进作用域（组织者），
       真正被 !groupId 挡掉的是**组内成员** m1/m2。 */
    eq("选中组内成员 → 归并到组，作用域含组卡与它的邻居", G.connectivityScopeOf(["m1"], conns, cards), ["x", "g1"], "归并成 g1，g1 连 x；m1 自身被 !groupId 挡掉");
    eq("组成员自身不进作用域（被 !groupId 挡掉）", G.connectivityScopeOf(["m1", "m2"], conns, cards), ["x", "g1"], "两只归并成同一个组 → 不会把 m1/m2 也算进作用域");

    /* 接线与文案 */
    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const stage = strip(readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8"));
    const mini = strip(readFileSync(join(ROOT, "src/app/editor/StageMinimap.tsx"), "utf8"));
    eq("runOrganize 作用域走 connectivityScopeOf", /connectivityScopeOf\(selection, connections, nodes\)/.test(stage), true, "");
    eq("小地图按钮 title 双语义（照 L75102）", /selectionCount > 0 \? "整理当前选择或连接流程" : "一键整理画布"/.test(mini), true, "");
    eq("按钮 on 态看选中数", /selectionCount > 0 \? "on" : ""/.test(mini), true, "");
}

console.log("\n── 二十二、P6 删组卡 = 成员出组（不留孤儿）──");
{
    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const doc = strip(readFileSync(join(ROOT, "src/app/editor/state/useCanvasDoc.ts"), "utf8"));
    const stage = strip(readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8"));

    eq("删除时清成员 groupId", /groupId: undefined, updatedAt: Date\.now\(\)/.test(doc), true, "★否则成员变成孤儿");
    eq("规则只在数据层删除入口（removeCards）里", /const removeCards = \(ids: string\[\]\) => \{[\s\S]{0,2200}?doomedGroups/.test(doc), true, "调用方不重写删除语义");
    eq("删卡与清 groupId 在同一次 updater（无瞬态）", /setNodes\(\(prev\) => \{[\s\S]{0,700}?const kept = prev\.filter[\s\S]{0,400}?return kept\.map/.test(doc), true, "★拆两次会出现「组没了、成员还挂着」那一帧");
    eq("没有要清的时候直接返回（不多走一遍 map）", /if \(!doomedGroups\.size\) return kept;/.test(doc), true, "");
    eq("EditorStage 删除只调 removeCards（不自己 setNodes）", /removeCards\(ids\)/.test(stage) && !/const doomedGroups[\s\S]{0,80}setNodes/.test(stage), true, "");

    /*
     * 登记：标的**没有**「删除分组给两个选项（移动内容/删除内容）」这个功能。
     * 我原先把它写进方案，是凭 CSS 类名 `delete-group-options` 猜的 ——
     * 读完 L49855-49895 发现那是**项目页分组（文件夹）**的删除，走 deleteProjectPage，
     * 与画布上的分组卡（kind==="group"）无关。这条断言防止以后又照猜实现回来。
     */
    eq("不实现臆想出来的「移动内容/删除内容」弹窗", /移动内容|删除内容/.test(stage) || /delete-group-options/.test(readFileSync(join(ROOT, "src/app/editor/nodes/CardQuickMenu.tsx"), "utf8")), false, "标的画布分组只有解散(KA)，无删除选项");
}

console.log("\n── 二十三、组的角色继承 → 连线契约校验（用户 2026-11-17 反馈的语义混乱）──");
{
    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const stage = strip(readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8"));
    const drag = strip(readFileSync(join(ROOT, "src/app/editor/useConnectionDrag.ts"), "utf8"));

    /* ① 架构：角色解析由上层注入，hook 不自己遍历节点 */
    eq("hook 声明 roleOf 注入点", /roleOf\?: \(cardId: string\) => string \| null;/.test(drag), true, "与 wouldCycle 同一模式");
    eq("hook 里没有硬写组逻辑（不依赖画布全局）", /groupId === from\.id/.test(drag), false, "★hook 不该知道组的存在");
    eq("EditorStage 注入 roleOf", /roleOf: \(cardId\) => \{/.test(stage), true, "");
    eq("组角色 = 穿透成员（同角色才有效）", /const biz = businessNodesOf\(card, nodes\)/.test(stage) && /roles\.every\(\(r\) => r === first\) \? first : null/.test(stage), true, "★改用 businessNodesOf 穿透");
    eq("空组没有角色（容器还没有内容）", /if \(!biz\.length\) return null;/.test(stage), true, "");

    /* ② 校验条件从「有定义快照」改成「能解析角色」—— 这才是组被漏掉的原因 */
    eq("契约校验不再被 fromDef 缺省跳过", /const role = args\.roleOf\?\.\(String\(from\.id\)\) \?\? null;/.test(drag), true, "★原来 if (fromDef && toDef) 把组整个漏掉");
    eq("角色契约校验在端口挑选之前（根本判据优先）", drag.indexOf("args.roleOf?.") < drag.indexOf("if (fromDef && toDef)"), true, "");
    eq("被拒时明确告知（不静默）", /report\("这个节点的数据不能进目标节点/.test(drag), true, "");

    /* ③ 真跑：组角色解析 + 契约判定的等价性（用真 groupRules + 真契约表）*/
    const G2 = await bundle("src/app/editor/business/groupRules.ts", join(HERE, "_gmA.mjs"));
    const SNAP = await bundle("src/app/editor/business/connectionSnap.ts", join(HERE, "_gmB.mjs"));
    const mk = (id, nodeType, groupId) => ({ id, nodeType, kind: "review", x: 0, y: 0, w: 100, h: 100, ...(groupId ? { groupId } : {}), params: {} });
    /* 复刻 EditorStage.roleOf 的实现（同一段逻辑，验证它给出的角色）*/
    const roleOf = (cardId, nodes) => {
        const card = nodes.find((n) => n.id === cardId);
        if (!card) return null;
        if (card.kind !== "group") return G2.groupRoleOf([card]);
        const members = nodes.filter((n) => n.groupId === card.id && n.kind !== "group");
        if (!members.length) return null;
        const roles = members.map((m) => G2.groupRoleOf([m])).filter(Boolean);
        if (!roles.length) return null;
        return roles.every((r) => r === roles[0]) ? roles[0] : null;
    };
    const gNode = { id: "g1", nodeType: "infinite-canvas.group", kind: "group", x: 0, y: 0, w: 400, h: 300, params: {} };
    const tplGroup = [gNode, mk("t1", T.template, "g1"), mk("t2", T.template, "g1")];
    eq("模板图片组 → 角色 template", roleOf("g1", tplGroup), "template", "继承成员，不是 group");
    eq("空组 → null", roleOf("g1", [gNode]), null, "");
    /* 关键：用料表的入端口收不收 template */
    const sheetInputs = ["rows"];
    const accepts = SNAP.contractOfType(T.sheet).get("rows");
    eq("用料表 rows 口不接收 template（单卡就被拒）", accepts?.includes("template") ?? false, false, `实测 accepts=${JSON.stringify(accepts)}`);
    eq("★模板图片组连用料表 → 同样被拒（与单卡一致）", (() => {
        const role = roleOf("g1", tplGroup);
        return !!(role && sheetInputs.length && SNAP.contractOfType(T.sheet).size) &&
            !sheetInputs.some((p) => (SNAP.contractOfType(T.sheet).get(p) ?? []).includes(role));
    })(), true, "★这就是用户报的那个 bug，现在被拦住");
    /* 核对表入端口收不收 template → 应放行 */
    const reviewAccepts = SNAP.contractOfType(T.review).get("images") ?? SNAP.contractOfType(T.review).get("rows") ?? [];
    eq("核对表接收 template（模板图片连核对表合法）", reviewAccepts.includes("template"), true, `实测 accepts=${JSON.stringify(reviewAccepts)}`);
}

console.log("\n── 二十四、组对业务透明：单卡 ≡ 含它的组（用户 2026-11-17 口径）──");
{
    const G3 = await bundle("src/app/editor/business/groupRules.ts", join(HERE, "_gmC.mjs"));
    const FLOW = await bundle("src/app/editor/business/businessFlow.ts", join(HERE, "_gmD.mjs"));

    /* businessNodesOf：穿透唯一实现 */
    const gNode = { id: "g1", kind: "group", nodeType: "builtin.group" };
    const t1 = { id: "t1", kind: "image", nodeType: T.template, groupId: "g1" };
    const t2 = { id: "t2", kind: "image", nodeType: T.template, groupId: "g1" };
    const solo = { id: "t9", kind: "image", nodeType: T.template };

    eq("单卡穿透 = 它自己", G3.businessNodesOf(solo, [solo]).map((n) => n.id), ["t9"], "");
    eq("组穿透 = 成员（不是组本身）", G3.businessNodesOf(gNode, [gNode, t1, t2]).map((n) => n.id), ["t1", "t2"], "★业务判定永远看不到「组」");
    eq("空组穿透 = 空数组", G3.businessNodesOf(gNode, [gNode]), [], "组里没东西 → 没有业务语义");

    /* 核心断言：菜单候选严格相等 */
    const typeOfGroupByPenetration = (nodes, gid) => G3.businessNodesOf(nodes.find((n) => n.id === gid), nodes)[0]?.nodeType ?? null;
    const soloDown = FLOW.allowedDownstreamOf(T.template);
    const groupDown = FLOW.allowedDownstreamOf(typeOfGroupByPenetration([gNode, t1, t2], "g1"));
    eq("★模板图片组的下游规则 = 单张模板图片的规则", [...(groupDown ?? [])].sort(), [...(soloDown ?? [])].sort(), "★这就是「打组不改变业务逻辑」");
    eq("模板图片的下游不含用料表", (soloDown ?? new Set()).has("infinite-canvas.sheet"), false, "你报的 bug 的源头");
    eq("allowedDownstreamOf 不再给组硬编码（传 group 类型 → 空集）", [...(FLOW.allowedDownstreamOf("builtin.group") ?? new Set())], [], "★原来硬编码返回 [sheet]，已删");

    /* 源码级：整层错误概念已清除 */
    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const rules = strip(readFileSync(join(ROOT, "src/app/editor/business/groupRules.ts"), "utf8"));
    const flow = strip(readFileSync(join(ROOT, "src/app/editor/business/businessFlow.ts"), "utf8"));
    const stage = strip(readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8"));
    eq("groupDownstreamOf 已删除", /groupDownstreamOf/.test(rules), false, "★给容器编下游 = 架构错误");
    eq("nodeTypeOfRole 已删除（死代码）", /nodeTypeOfRole/.test(flow), false, "");
    eq("businessFlow 里没有 group 特例", /GROUP_NODE_TYPE\)\s*return new Set/.test(flow), false, "★原来那行硬编码");
    eq("菜单上游类型走穿透", /businessNodesOf\(src, nodes\)/.test(stage), true, "");
    eq("连线校验角色走穿透", /const biz = businessNodesOf\(card, nodes\);/.test(stage), true, "");
    eq("穿透只有一处实现", (rules.match(/export function businessNodesOf/g) ?? []).length, 1, "");
    /* 建组不再因"没有下游"被拒 */
    eq("BOM（终点，无下游）也能打组", (() => {
        const bom = (id) => ({ id, kind: "card", nodeType: "infinite-canvas.bom", x: 0, y: 0, w: 100, h: 100, params: {} });
        const r = G3.evaluateGroupMembers([bom("b1"), bom("b2")]);
        return r.ok;
    })(), true, "★原来会被「没有可批量连接的下游」拒掉");
}

console.log("\n── 二十五、组 = 纯容器：打组/入组/出组不碰连线，归属变化走传播 ──");
{
    /*
     * ★ 2026-11-20 用户定稿推翻旧不变式「成员无出边」：
     *   「组内成员原有连线不动…进去数据出现，出来数据消失，断开连线数据消失」
     *   旧折叠函数 groupLinks.ts 已整体删除；成员集合变化改由 diffGroupMembership
     *   作为第三条边接进既有传播通道（内容签名不含 groupId、容器模型又不碰连线，
     *   两条老触发通道都不响，必须单独比对归属）。本节测新语义。
     */
    const CC = await bundle("src/app/editor/business/flow/canvasChange.ts", join(HERE, "_gm25.mjs"));
    const diff = CC.diffGroupMembership;

    /* ① 入组：A 从无组 → 进 G，G 进重算种子 */
    eq("★入组 → 新组进种子（组线下游数据出现）", diff(new Map([["A", undefined]]), [{ id: "A", groupId: "G" }]).changedGroups, ["G"], "");
    /* ② 出组：A 从 G → 无组，G 进种子 */
    eq("★出组 → 旧组进种子（组线下游数据消失）", diff(new Map([["A", "G"]]), [{ id: "A" }]).changedGroups, ["G"], "");
    /* ③ 换组：A 从 G → H，两个组都进种子 */
    eq("换组 → 旧组+新组都进种子", diff(new Map([["A", "G"]]), [{ id: "A", groupId: "H" }]).changedGroups.sort(), ["G", "H"], "");
    /* ④ 组内成员被删：它已不在 nodes，但旧组必须进种子（补 canvasChange 承诺的洞）*/
    eq("★删组内卡 → 它的旧组进种子（原来这个洞导致删卡下游不变）", diff(new Map([["A", "G"], ["B", "G"]]), [{ id: "B", groupId: "G" }]).changedGroups, ["G"], "");
    /* ⑤ 归属没变 → 空种子（不误触发）*/
    eq("归属未变 → 不触发", diff(new Map([["A", "G"], ["B", "G"]]), [{ id: "A", groupId: "G" }, { id: "B", groupId: "G" }]).changedGroups, [], "");
    /* ⑥ 首帧无基线 → 不触发 */
    {
        const r = diff(new Map(), [{ id: "A", groupId: "G" }]);
        eq("首帧 first=true", r.first, true, "");
        eq("首帧不产生种子", r.changedGroups, [], "");
    }

    /* 源码级：折叠机制彻底消失，打组/入组不碰连线，归属并入同一传播入口 */
    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const stage = strip(readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8"));
    const doc = strip(readFileSync(join(ROOT, "src/app/editor/state/useCanvasDoc.ts"), "utf8"));
    eq("★折叠函数在代码里彻底消失（strip 后无引用）", (stage.match(/absorbMemberOutEdges/g) ?? []).length, 0, "只剩注释，strip 掉后必须为 0");
    eq("传播层比对归属", /diffGroupMembership\(groupSigRef\.current, nodes\)/.test(stage), true, "");
    eq("归属种子并入 startIds（同一 effect，不新建第二个 owner）", /\[\.\.\.new Set\(\[\.\.\.changed, \.\.\.groupSeeds\]\)\]/.test(stage), true, "");
    eq("删组 → 通用清线（不还原成 N 条）", /prev\.filter\(\(c\) => !idSet\.has\(c\.from\) && !idSet\.has\(c\.to\)\)/.test(doc), true, "");
}
console.log("\n── 二十六、groupId 是一条隐式连线（打组=连线/出组=断线/删组=删下游）──");
{
    const ENG = await bundle("src/app/editor/business/flow/engine.ts", join(HERE, "_gm26.mjs"));
    /* 图：A、B 在组 G 里；G → sheet1 一条组线；X 无关 */
    const conns = [{ id: "c1", from: "G", to: "sheet1", fromPort: "", toPort: "rows", kind: "ref" }];
    const parent = { A: "G", B: "G" };
    const gidOf = (id) => parent[id];

    eq("★成员改内容 → 能算到组线的下游（下游会重算）", [...ENG.downstreamOf(conns, ["A"], gidOf)].sort(), ["G", "sheet1"], "打组=建立 A→G 这条边");
    eq("不认隐式边时找不到（这就是原来的 bug）", [...ENG.downstreamOf(conns, ["A"])], [], "★复现你报的「组内卡片改了下面不变」");
    eq("组自身改动 → 找到组线的下游", [...ENG.downstreamOf(conns, ["G"], gidOf)], ["sheet1"], "");
    eq("组外节点改动 → 不牵连（不误伤）", [...ENG.downstreamOf(conns, ["X"], gidOf)], [], "");
    eq("成员改动不会把自己算成下游", [...ENG.downstreamOf(conns, ["A"], gidOf)].includes("A"), false, "");

    /* 出组 = 断线：parent 里去掉 A 后，A 的改动不再影响 sheet1 */
    {
        const afterLeave = { B: "G" };
        eq("★出组=断线：A 的改动不再传到下游", [...ENG.downstreamOf(conns, ["A"], (id) => afterLeave[id])], [], "从组内出来就相当于断线");
        eq("剩下的 B 仍能传到下游", [...ENG.downstreamOf(conns, ["B"], (id) => afterLeave[id])].sort(), ["G", "sheet1"], "");
    }
    /* 删组 = 删下游节点：组线没了，成员改动无处可去 */
    {
        const noLine = [];
        eq("★删组=删下游：组线没了，成员改动不影响任何下游", [...ENG.downstreamOf(noLine, ["A"], gidOf)], ["G"], "只剩成员→组这条隐式边，组本身没下游");
    }
    /* 多级传递 */
    {
        const chain = [
            { id: "c1", from: "G", to: "sheet1", fromPort: "", toPort: "rows", kind: "ref" },
            { id: "c2", from: "sheet1", to: "nesting", fromPort: "rows", toPort: "rows", kind: "ref" },
        ];
        eq("多级：成员改动传到 sheet1 再传到 nesting", [...ENG.downstreamOf(chain, ["A"], gidOf)].sort(), ["G", "nesting", "sheet1"], "隐式边与显式边串成一条链");
    }

    /* 源码级：正式调用点必须传 groupIdOf */
    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const eng = strip(readFileSync(join(ROOT, "src/app/editor/business/flow/engine.ts"), "utf8"));
    const stage = strip(readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8"));
    eq("recomputeDownstream 传了 groupIdOf", /downstreamOf\(ops\.getConnections\(\), startIds, \(id\) => byId\.get\(id\)\?\.groupId\)/.test(eng), true, "");
    eq("EditorStage 传了 groupIdOf", /downstreamOf\(ops\.getConnections\(\), startIds, \(id\) => nodeByIdSnap\.get\(id\)\?\.groupId\)/.test(stage), true, "");
    eq("两种边合成一张邻接表（同一个 BFS）", /const adj = new Map<string, string\[\]>\(\);/.test(eng) && /for \(const conn of connections\) link\(conn\.from, conn\.to\);/.test(eng), true, "★不写两套遍历");
}
console.log("\n── 二十七、成员保留自己的输出口（容器语义：组不藏成员出口）──");
{
    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const ports = strip(readFileSync(join(ROOT, "src/app/editor/nodes/portsForCard.ts"), "utf8"));
    const drag = strip(readFileSync(join(ROOT, "src/app/editor/useConnectionDrag.ts"), "utf8"));

    /*
     * ★ 2026-11-20 用户定稿：「组内成员原有连线不动」—— 组是容器，不再"代表成员输出"。
     *   旧实现用 `!node.groupId` 在**两处**（通用口 + 插件口）藏掉成员出口，
     *   配合折叠函数把成员线并到组上；那套折叠会丢路由（一对一连线被并成组线 →
     *   每张下游表收到全部成员 → 串数据），已整体废除。
     *   现在成员和普通节点一样有出口；组卡另有自己的出口（组线 = 当前全部成员）。
     */
    eq("★成员出口不再按 groupId 隐藏（strip 后 0 处门槛）", (ports.match(/!node\.groupId/g) ?? []).length, 0, "两处门槛都必须拆掉");
    eq("通用输出口条件不含组判断", /if \(producesOutput\(node\) && !plugin\) \{/.test(ports), true, "");
    eq("全项目只有 portsForCard 一处产出 dir:out", (() => {
        let n = 0;
        const walk = (dir) => {
            for (const e of readdirSync(dir, { withFileTypes: true })) {
                const f = join(dir, e.name);
                if (e.isDirectory()) { walk(f); continue; }
                if (!/\.(ts|tsx)$/.test(e.name)) continue;
                const s = readFileSync(f, "utf8");
                if (/dir: "out"/.test(s)) n += 1;
            }
        };
        walk(join(ROOT, "src"));
        return n;
    })(), 1, "出口只在 portsForCard 生成");
    eq("组卡本身仍可输出", /node\.kind === "group" \? `输出分组内容/.test(ports), true, "");
    /*
     * ★ 2026-11-20 推翻旧口径：「连线入口不需要知道组（无穿透）」。
     *
     * 旧断言锁的就是下面这句 —— 但它是**错的**，实际后果是：
     *   组卡没有 pluginDefinition → 拖线层 `if (fromDef && toDef)` 整段跳过
     *   → toPort 恒空 → 核对表组连轮廓时线画得出来、但挂不到 rows 口
     *   → 轮廓收不到数据（用户实测「核对表打组无法实现组线连接轮廓卡片」）。
     *
     * 新口径：连线层**必须**穿透取端口（组=成员），但
     *   · `from` 仍是用户拖的那张卡（组卡拖 = 组线，成员卡拖 = 成员线）
     *   · 穿透只发生在"取端口清单"这一步，不改连线的起点身份
     */
    eq("连线 from 就是用户实际拖的那张卡（成员卡拖的是成员线，组卡拖的是组线）", /from: wasDrag\.fromId,/.test(drag), true, "");
    /* 新增：连线层的端口清单必须走唯一入口（组穿透在那里做） */
    eq("★连线入口用唯一端口入口 upstreamPortsOf（组穿透）", /upstreamPortsOf\(from, allNodes\)/.test(drag), true, "");
    eq("★连线入口不再直接读 pluginDefinition 取端口", /const fromDef = \(from as \{ pluginDefinition/.test(drag), false, "");

    /*
     * 交互结果推演（写下来防以后改坏）：
     *   · 成员在组里 → 出口照常 → 从成员拖线 = 成员自己的线（原有连线不动）
     *   · 从组卡拖线 → 组线 = 当前全部成员（groupProducer 现场读成员集合）
     *   · 成员进组/出组 → 连线不动；归属边变化让组线下游重算（见第二十五节）
     * "组线代表整组"由 groupProducer 一处保证，连线入口与端口都不需要认识组。
     */
}
console.log("\n── 二十八、渲染顺序：组卡在下、成员在上（点得到卡片）──");
{
    /*
     * 用户实测根因：DOM 顺序 = 渲染顺序，后渲染者在上层。
     * 组卡建组时被 push 到数组末尾 → 盖在成员上 → 点"卡片"实际点中组框。
     * 标的 L43978-43979 的排序：组排前（下层）+ 层级浅的排前。
     */
    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const stage = strip(readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8"));
    eq("渲染列表不再是 nodes 原样", /const positionedNodes = nodes;/.test(stage), false, "★原来 DOM 顺序=数组顺序，组卡在末尾盖住成员");
    eq("组卡排前面（第一优先级，标的一致）", /Number\(a\.kind !== "group"\) - Number\(b\.kind !== "group"\)/.test(stage), true, "组在下层");
    eq("层级浅的排前面（第二优先级，标的一致）", /\(depth\.get\(a\.id\) \?\? 0\) - \(depth\.get\(b\.id\) \?\? 0\)/.test(stage), true, "外层组在下、内层组在上");
    eq("层级沿 groupId 递归计数（标的 pg L43965）", /while \(gid && !seen\.has\(gid\)\)/.test(stage), true, "带防环");
    eq("没有组时跳过排序（不浪费）", /if \(!nodes\.some\(\(n\) => n\.kind === "group"\)\) return nodes;/.test(stage), true, "");
}
console.log("\n── 二十九、命中判定：卡片【中心点】在组框内（祖先原始设计）──");
{
    const G4 = await bundle("src/app/editor/business/groupRules.ts", join(HERE, "_gm29.mjs"));
    const groups = [{ id: "G", x: 100, y: 100, w: 400, h: 300 }];
    const byId = (id) => ({ A: { groupId: "G" } })[id];
    const hit = (x, w = 100) => G4.groupHitOf({ id: "A", x, y: 150, w, h: 80 }, groups, byId)?.id ?? null;

    /*
     * ★ 2026-11-21 口径变更（用户批准）：AABB 相交 → **中心点**。
     *
     *   依据：标的的**开源祖先** Infinite-Canvas/static/js/canvas.js L15502-15505
     *     return cr.cx >= gr.x && cr.cx <= gr.x + gr.w
     *         && cr.cy >= gr.y && cr.cy <= gr.y + gr.h;
     *   这是设计原意。DXOS 改成"矩形相交"（1px 即中），正是用户抱怨
     *   「把其他成员一下子拖进去」的来源。
     */
    eq("卡片在组内 → 命中", hit(150), "G", "中心 200，在 100..500 内");
    eq("★卡片左半出界但中心仍在组内 → 命中", hit(60, 200), "G", "中心 160，仍在 100..500 内");
    eq("★卡片半出且中心在外面 → 不命中", hit(420, 200), null, "中心 520 > 组框右边界 500；旧口径会误判为命中");
    eq("卡片完全拖出 → 不命中", hit(700, 200), null, "");
    eq("★只擦到右边缘 1px（中心远在外）→ 不命中", hit(499, 100), null, "中心 549 > 500");
    eq("★中心点正好在左边界 → 命中（>= 口径）", hit(50, 100), "G", "中心 100 = 组框左边");
}
console.log("\n── 三十、选中蓝框覆盖所有卡种（含产品主图/模板图片）──");
{
    /*
     * 用户截图指出：产品主图、模板图片被选中时没有蓝色边框，其它卡都有。
     * 原因：选中蓝框只写了 3 条（kind-panel / transform-card-body / kind-group），
     *   而产品主图与模板图片走 asset-card 这一支，一条都没有。
     * 标的原文：`.node.selected .image-node { border-color:#2698ff; box-shadow:... }`
     */
    const css = readFileSync(join(ROOT, "src/styles/canvas-app.css"), "utf8");
    eq("产品主图/模板图片有选中蓝框", /\.node\.selected \.asset-card-body\[data-v-11564ed9\] \{/.test(css), true, "★照标的 .node.selected .image-node");
    eq("用同一令牌 --review-selection（不另写色值）", /\.node\.selected \.asset-card-body\[data-v-11564ed9\] \{[\s\S]{0,200}var\(--review-selection\)/.test(css), true, "改主题色时不会漏");
    /* 四类主容器都要有 */
    const kinds = ["biz-panel", "transform-card-body", "asset-card-body", "group-node"];
    for (const k of kinds) {
        eq(`选中蓝框覆盖 .${k}`, new RegExp(`\\.node[^{]*\\.selected[^{]*\\.${k}`).test(css), true, "");
    }
}
console.log("\n── 三十一、表格路径支持组 + 幂等（照标的 Op L60834-60855）──");
{
    const DTI = await bundle("src/app/editor/deriveTableInputs.js", join(HERE, "_gm31.mjs"));
    const helpers = {
        configOf: (n) => n.params.protocolParams.table,
        channelsOf: (n) => n.params.protocolParams.tableInputChannels || [{ id: "input-1" }],
        isImageCompare: () => false, isMosaic: () => false, isColorRestore: () => false, isGenerator: () => false,
    };
    const G = { id: "G", kind: "group", x: 0, y: 0, w: 400, h: 300, params: {} };
    const mk = (id, gid) => ({ id, kind: "image", groupId: gid, x: 10, y: 10, w: 100, h: 100, result: { nodeId: id, kind: "image", url: "/x" + id }, params: { protocolParams: {} } });
    const P1 = mk("P1", "G"), P2 = mk("P2", "G");
    const T = { id: "T", kind: "table", x: 600, y: 0, w: 300, h: 200, inputs: [], params: { protocolParams: { table: { columns: ["a"], rows: [], rowCards: [] }, tableInputChannels: [{ id: "input-1" }] } } };
    const conns = [{ id: "c1", from: "G", to: "T", fromPort: "", toPort: "input-1", kind: "ref" }];
    const run = (cards, table) => DTI.deriveTableInputs(table, { cards, connections: conns }, helpers);

    const r1 = run([G, P1, P2, T], T);
    eq("★组作为上游 → 表格拿到全部成员", (r1.node.inputs || []).map((i) => i.nodeId), ["P1", "P2"], "原来 L189 写死 group?[]:… 一个都拿不到");
    const r2 = run([G, P1, P2, T], r1.node);
    eq("★幂等：同样输入再跑不改变", r2.changed, false, "标的 Op L60846 逐位比较 nodeId 序列");
    const r3 = run([G, P1, { ...P2, groupId: undefined }, T], r1.node);
    eq("★成员移出组 → 表格输入立刻少一个", (r3.node.inputs || []).map((i) => i.nodeId), ["P1"], "用户实测标的会即时反馈");
    const r4 = run([G, T], T);
    eq("空组 → 不产生输入", (r4.node.inputs || []).length, 0, "");

    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const dti = strip(readFileSync(join(ROOT, "src/app/editor/deriveTableInputs.js"), "utf8"));
    const stage = strip(readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8"));
    eq("deriveTableInputs 展开组成员（不再写死空数组）", /Ne\.kind === "group"[\s\S]{0,120}ctx\.cards\.filter/.test(dti), true, "");
    eq("deriveTableInputs 有幂等保护（逐位比较 nodeId）", /prevIds\.length !== nextIds\.length \|\| nextIds\.some/.test(dti), true, "★没有它就不能扩触发依赖，会死循环");
    eq("触发依赖含组归属签名（成员进出也能重算）", /groupSig/.test(stage) && /\}, \[connections, groupSig\]\);/.test(stage), true, "");
}
console.log("\n── 三十二、成员进出组 → 下游即时生效（业务节点全链路）──");
{
    const SRC2 = await bundle("src/app/editor/business/flow/source.ts", join(HERE, "_gm32a.mjs"));
    const P2 = await bundle("src/app/editor/business/flow/producers.ts", join(HERE, "_gm32b.mjs"));
    const ENG2 = await bundle("src/app/editor/business/flow/engine.ts", join(HERE, "_gm32c.mjs"));
    const COLS = ["类别", "名称", "子部件名称", "尺寸", "数量", "", "", "", "", "", "", "备注"];
    const tpl = (id) => ({ id, nodeType: "infinite-canvas.template-image", kind: "image", x: 0, y: 0, w: 300, h: 400, groupId: "G",
        params: { business: { role: "template", attachment: { path: "/u/" + id + ".png" }, rows: [] }, protocolParams: {} } });
    const G = { id: "G", nodeType: "builtin.group", kind: "group", x: 0, y: 0, w: 500, h: 500, params: {} };
    const R = { id: "R", nodeType: "infinite-canvas.review", kind: "review", x: 900, y: 0, w: 400, h: 300,
        params: { business: { role: "review" }, protocolParams: { table: { columns: COLS, rowCards: [] } } } };
    const conns = [{ id: "c1", from: "G", to: "R", fromPort: "", toPort: "rows", kind: "ref" }];
    const srcOf = (nodes) => SRC2.collectInboundSources(nodes, conns, "R", P2.SOURCE_PRODUCERS).map((s) => s.fromNodeId);

    const base = [tpl("T1"), tpl("T2"), tpl("T3"), G, R];
    eq("组内 3 张 → 下游收到 3 份", srcOf(base), ["T1", "T2", "T3"], "");
    /* 移出一张：不清连线、不改 connections，只改 groupId */
    const out2 = base.map((n) => (n.id === "T2" ? { ...n, groupId: undefined } : n));
    eq("★移出一张 → 数据即时少一份（无需重连线）", srcOf(out2), ["T1", "T3"], "用户口径：移出即时消失");
    /* 塞进一张：同样只改 groupId */
    const in4 = [...base, tpl("T4")];
    eq("★塞入一张 → 数据即时多一份（无需重连线）", srcOf(in4), ["T1", "T2", "T3", "T4"], "用户口径：塞入即时出现");
    /* 以组为起点能找到下游 → 这是"触发重算"的依据 */
    eq("以组 id 为起点能找到下游节点", [...ENG2.downstreamOf(conns, ["G"], (id) => in4.find((n) => n.id === id)?.groupId)], ["R"], "recomputeDownstream 的起点");

    /* 源码级：接线检查 */
    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const stage = strip(readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8"));
    eq("成员进出组后触发下游重算", /recomputeDownstream\(ops, \[\.\.\.touchedGroups\]/.test(stage), true, "★动作驱动，不靠 useEffect 依赖");
    eq("重算用本次已算好的新节点表（不是 nodesLiveRef）", /const nextNodes = nodes\.map\(\(n\) => \{/.test(stage), true, "★用旧快照会算出旧结果");
    eq("只在真的发生归属变化时才触发", /if \(touchedGroups\.size\) \{/.test(stage), true, "");
}
console.log("\n── 三十三、UI 只保留在用的卡片（用户 2026-11-17 口径）──");
{
    /*
     * 用户口径：除「业务节点 + 分组 + 便签 + 变换节点」外，其余卡片从 UI 列表隐藏。
     * 注意：变换节点本身是业务节点之一（BUSINESS_NODE_TYPES.transform），
     *   走「业务流程」分区，不在「添加卡片」的手写列表里。
     */
    const panel = readFileSync(join(ROOT, "src/app/editor/QuickCreatePanel.tsx"), "utf8");
    /* 只检查未被注释的行 */
    const live = panel
        .split(/\r?\n/)
        .filter((l) => !/^\s*\/\//.test(l))
        .join("\n");

    const keep = ["分组", "便签"];
    const hide = ["文本节点", "上传文件", "图像对比", "修复色调节点", "转接点", "生成卡片", "Midjourney", "Agent 节点", "多维表格节点", "3D 导演台"];
    for (const label of keep) {
        eq(`保留「${label}」在菜单`, new RegExp(`\\{ label: "${label}"`).test(live), true, "");
    }
    for (const label of hide) {
        eq(`隐藏「${label}」`, new RegExp(`\\{ label: "${label}"`).test(live), false, "★已从 UI 列表隐藏");
    }
    eq("业务节点（含变换）仍出现在「业务流程」分区", /visibleBusinessItems\.length \? \(/.test(live) && /BUSINESS_NODE_SPECS\.filter\(\(spec\) => spec\.menu\)/.test(live), true, "9 个业务节点都带 menu");
}
console.log("\n── 三十四、便签可编辑（原来只读 = 功能没打通）──");
{
    /*
     * 用户报：便签节点功能没打通。
     * 根因：原实现 `readOnly` 恒为 true + `defaultValue` 且无 onInput → 完全不能输入。
     *
     * 标的（L70573-70580）：
     *   onUpdate:modelValue: (_) => l.params.prompt = _   ← 双向绑定
     *   readonly: !je.value                                ← 只读取决于画布可编辑
     *   onInput: (_) => Hp(l, l.params.prompt)             ← 写回 + 下游 + 落库
     */
    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const sticky = strip(readFileSync(join(ROOT, "src/app/editor/nodes/StickyNode.tsx"), "utf8"));

    eq("便签用受控 value（不是 defaultValue）", /value=\{text\}/.test(sticky), true, "★defaultValue 只能显示不能改");
    eq("便签不再是永久只读", /readOnly=\{readOnly\}/.test(sticky) && /const readOnly = !doc\.canEdit/.test(sticky), true, "照标的 readonly: !je.value（= 文档权限，不是缩放）");
    eq("输入写回 params.prompt", /params: \{ \.\.\.\(cur\.params \?\? \{\}\), prompt: next \}/.test(sticky), true, "照标的 onUpdate:modelValue");
    eq("走 doc.updateNode（唯一写入口）", /doc\.updateNode\(node\.id/.test(sticky), true, "历史/落库由管线负责");
    eq("点进输入框不触发拖卡", /onPointerDown=\{\(e\) => e\.stopPropagation\(\)\}/.test(sticky), true, "照标的 L70577");
    eq("滚轮不冒泡", /onWheel=\{\(e\) => e\.stopPropagation\(\)\}/.test(sticky), true, "照标的 L70563");
    eq("六色背景仍来自 stickyColor", /STICKY_COLORS\.find/.test(sticky), true, "照标的 n9/L54204");
}
console.log("\n── 三十五、选中卡右键 = 选中节点菜单（不是创建面板）──");
{
    /*
     * 用户 2026-11-17 纠正：「选中卡片右键是直接跳转到新建卡片了，而标的根据每个节点定义，
     *   会根据其需求出现不同节点，比如分组、一键整理连接节点、还有下游节点、或其他快捷按钮」。
     *
     * 标的（L74347-74460）：
     *   L74371 已选择 N 个节点（标题）
     *   L74372 分组（canGroup）
     *   L74417 整理连接节点 / 一键整理（恒显示，文案随选中数）
     *   L74433/74442/74451 连接 {下游节点}（单选，随该节点定义变化）
     */
    const DO = await bundle("src/app/editor/business/downstreamOptions.ts", join(HERE, "_gm35.mjs"));
    const opt = (type) => DO.downstreamOptionsOf(type).map((o) => o.label);

    /* 下游选项由节点定义派生（这就是"随节点变化"） */
    eq("模板图片 → 核对表/轮廓", opt("infinite-canvas.template-image"), ["核对表", "轮廓"], "");
    eq("核对表 → 用料表/轮廓/排版", opt("infinite-canvas.review"), ["用料表", "轮廓", "排版"], "");
    eq("BOM 无下游 → 空", opt("infinite-canvas.bom"), [], "菜单不显示下游组");
    /* 组本身无业务角色 → 由调用方穿透成成员（菜单里做，不在本函数里猜） */
    eq("组类型自身不产出下游（靠穿透）", opt("builtin.group"), [], "穿透在 EditorStage，与创建面板同一条");

    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const stage = strip(readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8"));
    const menu = strip(readFileSync(join(ROOT, "src/app/editor/SelectionMenu.tsx"), "utf8"));
    eq("卡片右键不再打开创建面板", /setMenuArrange\(true\);\s*setCreateOpen\(false\);/.test(stage), true, "★原来 setCreateOpen(true) = 右键跳去新建");
    eq("menuArrange 时渲染 SelectionMenu", /menuArrange && menuPos \? \(\s*<SelectionMenu/.test(stage), true, "menuArrange 即标的 ji");
    eq("标题「已选择 N 个节点」", /已选择 \{count\} 个节点/.test(menu), true, "L74371");
    eq("分组项（canGroup 时）", /canGroup \? \(/.test(menu), true, "L74372");
    eq("整理项文案随选中数变化", /count === 1 \? "整理连接节点" : "一键整理"/.test(menu), true, "L74423 原文");
    eq("下游项按定义动态生成", /downstream\.map\(\(opt\)/.test(menu), true, "L74433/74442/74451");
    eq("组在菜单里穿透成成员类型", /const biz = businessNodesOf\(sel, nodes\);\s*return downstreamOptionsOf\(biz\[0\]\?\.nodeType\)/.test(stage), true, "与创建面板同一条穿透");
}
console.log("\n── 三十六、图标复用节点自带 + 分组判据照标的 a4 ──");
{
    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const menu = strip(readFileSync(join(ROOT, "src/app/editor/SelectionMenu.tsx"), "utf8"));
    const icons = strip(readFileSync(join(ROOT, "src/app/editor/quickMenuIcons.ts"), "utf8"));
    const dopt = strip(readFileSync(join(ROOT, "src/app/editor/business/downstreamOptions.ts"), "utf8"));
    const stage = strip(readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8"));

    /* 图标全部复用，不手造 */
    eq("分组项用现成 GROUP 图标", /QUICK_MENU_ICONS\.GROUP/.test(menu), true, "GROUP 即标的 Ic（同一张图，仅 /> 写法差异）");
    eq("整理项用现成 ARRANGE 图标", /QUICK_MENU_ICONS\.ARRANGE/.test(menu), true, "标的 vi L31022");
    eq("ARRANGE 已进图标表（从标的原样取出）", /ARRANGE:\s*"<svg/.test(icons), true, "不手造，抄标的");
    eq("下游项用节点自己的图标", /__html: opt\.icon/.test(menu), true, "和节点共用");
    eq("下游图标来源 = spec.menu.icon", /icon: spec\.menu\?\.icon/.test(dopt), true, "与创建菜单同一张");
    eq("★不再有手造 SVG 常量", /GROUP_ICON|ARRANGE_ICON|LINK_ICON/.test(menu), false, "已删干净");

    /* 分组判据照标的 a4 */
    eq("★分组判据 = 有任意非组卡即可（照标的 a4）", /canGroup=\{canEdit && nodes\.some\(\(n\) => selection\.includes\(n\.id\) && n\.kind !== "group"\)\}/.test(stage), true, "L51419 原文：je.value && some(非组卡)");
    eq("旧的 >=2 张 + 同角色 判据已移除", /picked\.length >= 2 && evaluateGroupMembers/.test(stage), false, "★原来这条让很多节点都用不了分组");
}
console.log("\n── 三十七、组卡连下游能连上（原来只建卡不连线）──");
{
    const CS3 = await bundle("src/app/editor/business/connectionSnap.ts", join(HERE, "_gm37.mjs"));
    const reviewIns = [{ id: "rows", type: "table" }];
    const tplOuts = [{ id: "rows", type: "table" }];

    /* 根因①：组类型没有业务角色 + 没有端口 → 挑不出端口对 → 不建线 */
    eq("★组类型直接挑端口 = null（这就是不连线的根因）", CS3.pickLinkPorts("builtin.group", "infinite-canvas.review", [], reviewIns, {}), null, "role=null → allowed() 恒 false");
    /* 修复：穿透成成员类型 + 成员端口 */
    eq("★穿透成员后能挑出端口对", CS3.pickLinkPorts("infinite-canvas.template-image", "infinite-canvas.review", tplOuts, reviewIns, {}), { fromPort: "rows", toPort: "rows" }, "组=成员（业务NodesOf 同一条穿透）");

    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const stage = strip(readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8"));
    eq("建下游时角色穿透到成员", /const member = isGroup \? businessNodesOf\(src, nodes\)\[0\] : null;/.test(stage), true, "组在契约上就是成员");
    /* ★ 2026-11-20 取代旧的「isGroup ? memberDef.outputs : srcDef.outputs」内联写法：
       那个只在右键建下游一处有，拖线那条没有 → 「右键能连、拖线连不上」（用户实测）。
       现在两条路都调唯一入口 upstreamPortsOf（内含组穿透 + 按 id 去重）。*/
    eq("★组的输出端口清单走唯一入口（upstreamPortsOf）", /upstreamPortsOf\(src, nodes\)/.test(stage), true, "组穿透+去重都在那一处");
    eq("★不再内联算 memberDef.outputs（那是漂移源）", /memberDef\?\.outputs/.test(stage), false, "");
    eq("组出发的线 fromPort 用空串（对齐真实数据）", /fromPort: isGroup \? "" : chosen\.fromPort/.test(stage), true, "查过 costpro_v2 真实数据：fromPort 为空串");
}
console.log("\n── 三十八、新建下游卡必须写 role + 建完立刻重算 ──");
{
    const SRC4 = await bundle("src/app/editor/business/flow/source.ts", join(HERE, "_gm38a.mjs"));
    const P4 = await bundle("src/app/editor/business/flow/producers.ts", join(HERE, "_gm38b.mjs"));
    const mk = (id, role) => ({ id, nodeType: "infinite-canvas.template-image", kind: "image", x: 0, y: 0, w: 300, h: 400, groupId: "G",
        params: { business: role ? { role, attachment: { path: "/u/" + id + ".png" }, rows: [["a", "b"]] } : { rows: [["a", "b"]] }, protocolParams: {} } });
    const G = { id: "G", nodeType: "builtin.group", kind: "group", x: 0, y: 0, w: 500, h: 500, params: {} };
    const R = { id: "R", nodeType: "infinite-canvas.review", kind: "review", x: 900, y: 0, w: 400, h: 300,
        params: { business: { role: "review" }, protocolParams: { table: { columns: ["a", "b"], rows: [], rowCards: [] } } } };
    const conns = [{ id: "c1", from: "G", to: "R", fromPort: "", toPort: "rows", kind: "ref" }];
    const n = (role) => [mk("T1", role), G, R];
    eq("★成员没 role → 下游收到 0 份（数据过不去的根因）", SRC4.collectInboundSources(n(undefined), conns, "R", P4.SOURCE_PRODUCERS).length, 0, "businessOf 把没 role 当非业务数据");
    eq("★成员有 role → 下游收到 1 份", SRC4.collectInboundSources(n("template"), conns, "R", P4.SOURCE_PRODUCERS).length, 1, "");

    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const stage = strip(readFileSync(join(ROOT, "src/app/editor/EditorStage.tsx"), "utf8"));
    eq("新建下游卡时写入 business.role", /const role = businessRoleOfType\(type\);\s*const withRole = role \? withBusiness\(created, \{ role \}\) : created;/.test(stage), true, "★漏了这句 = 卡读不到");
    eq("建完立刻按当前来源重算一次", /recomputeNode\(ops, placed\.id,/.test(stage), true, "recomputeDownstream 不重算起点自己");
    eq("重算快照含刚建的卡和线", /const nextNodes = \[\.\.\.nodes, placed\];\s*const nextConns = \[\.\.\.connections, conn\];/.test(stage), true, "setState 异步，ref 里还没有");
}
console.log("\n── 三十九、连线常态一律实线，虚线只表示数据流动 ──");
{
    /*
     * 用户 2026-11-19 口径：
     *   「只要有数据流向就应该是实线，然后虚线只是一种动效交互状态，
     *     就是数据流动交互状态，我们节点属性与标的是不一样的」
     *
     * 原来有两处会产生"静态虚线"（与 kind==="flow" 绑定）：
     *   ① useConnectionPainter 的 isDashed（真正生效的那处，画布绘制）
     *   ② canvas-app.css 的 .conn.flow{stroke-dasharray:6 5}（SVG 已由 !important 隐藏，属死规则）
     * 两处都删掉，只保留 running 的流动虚线。
     */
    const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
    const painter = strip(readFileSync(join(ROOT, "src/app/editor/useConnectionPainter.ts"), "utf8"));
    const css = readFileSync(join(ROOT, "src/styles/canvas-app.css"), "utf8");
    const run = strip(readFileSync(join(ROOT, "src/app/editor/business/connectionRun.ts"), "utf8"));

    eq("★绘制器里不再有按 kind 判虚线的函数", /isDashed/.test(painter), false, "原来 kind==='flow' && !已产出 → 虚线");
    eq("★静态虚线路径已删（只烤实线一条 Path2D）", /buildPaths[\s\S]{0,600}return \{ solid \};/.test(painter), true, "减层，不是加条件绕过");
    eq("绘制器里只剩 running 一处虚线", (painter.match(/setLineDash\(\[\d/g) || []).length, 1, "[8,7] 流动虚线");
    eq("running 虚线保留逐帧推进（流动）", /ctx\.lineDashOffset = -\(nowMs \/ 21\.7 % 30\)/.test(painter), true, "这才是数据流动的表达");
    eq("CSS 里 .conn.flow 不再声明虚线", /\.conn\.flow\[data-v-11564ed9\]\{stroke:color-mix\(in srgb,var\(--canvas-connection\) 88%,transparent\)\}/.test(css), true, "死规则也清掉");
    eq("死函数 flowLineShouldBeDashed 已删", /flowLineShouldBeDashed/.test(run), false, "它没有任何调用点");
    eq("running 判定不看 kind（按节点 run.status）", /connectionRunStateOf[\s\S]{0,300}isNodeRunning/.test(run) && !/connectionRunStateOf[\s\S]{0,400}kind === "flow"/.test(run), true, "与节点属性对齐");
}
console.log(`\n[分组规则层] 通过 ${pass} 条${fails.length ? `，❌ 失败 ${fails.length} 条` : "，全部通过 ✅"}`);
if (fails.length) process.exit(1);
