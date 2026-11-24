/**
 * assert-labels.ts —— 标签规则层断言（2026-11-24）
 *
 * 对标：小云雀模块 65504（命令 @2262790–@2263900）、v() @13046360、水合 @2310524
 *
 * 断言：
 *   A 预设合并与覆盖
 *   B 自定义排序 / 悬空 ref 过滤
 *   C 三态三种结果
 *   D 名称校验三种文案 + 20 码点边界（含 emoji）
 *   E 颜色规范化（#abc→#AABBCC、非法→null）
 *   F 取色循环
 *   G 命令：create / rename(预设) / setColor / membership 增删 / deleteLabel 清 ref
 *   H 删预设抛错
 *   I 未变化节点引用不变
 *   J normalizeLabelRefs / normalizeLabelCatalog 兜底
 */

import {
    LABEL_NAME_MAX,
    LABEL_PRESETS,
    LABEL_PALETTE,
    isPresetLabelId,
    normalizeLabelColor,
    listLabels,
    labelsOfNode,
    primaryLabelOf,
    membershipOf,
    labelUsageCount,
    isLabelableNode,
    validateLabelName,
    nextLabelColor,
    normalizeLabelRefs,
    normalizeLabelCatalog,
    createLabel,
    renameLabel,
    setLabelColor,
    setLabelMembership,
    deleteLabel,
    applyLabelCommand,
    newLabelId,
    type CanvasNodeLabel,
    type CanvasNodeLabelCatalog,
    type LabelMembership,
} from "@/app/editor/business/nodeLabels";
import { worldUiVars } from "@/app/editor/fixedUi";
import { CanvasHistory } from "@/app/editor/state/canvasHistory";
import { graphFromWire, graphToWire, type CanvasGraphWire } from "@/app/editor/state/canvasDocContract";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`);
    }
};

/* ═══════ 辅助 ═══════ */
type N = { id: string; labelRefs?: Record<string, true>; updatedAt?: number };

/* ═══ A 预设合并与覆盖 ═══ */
{
    // A1：空目录 → 返回纯预设（5 个）
    const listed = listLabels();
    ok("A1 空目录返回 5 个预设", listed.length === 5 && listed.every((l, i) => l.id === LABEL_PRESETS[i].id));

    // A2：有目录覆盖预设 → byId 里的同名 id 覆盖预设
    const cat: CanvasNodeLabelCatalog = {
        byId: { canvas_label_preset_pending_check: { id: "canvas_label_preset_pending_check", name: "已改", color: "#000000", order: 99 } },
    };
    const merged = listLabels(cat);
    const p0 = merged.find((l) => l.id === "canvas_label_preset_pending_check")!;
    ok("A2 同名预设被 byId 覆盖", p0.name === "已改" && p0.color === "#000000" && p0.order === 99);

    // A3：预设 id 判定
    ok("A3.1 预设 id 判 true", isPresetLabelId("canvas_label_preset_focus"));
    ok("A3.2 非预设 id 判 false", !isPresetLabelId("custom_abc"));
}

/* ═══ B 自定义排序 / 悬空 ref 过滤 ═══ */
{
    const cat: CanvasNodeLabelCatalog = {
        byId: {
            z: { id: "z", name: "Z", color: "#AAAAAA", order: 10 },
            a: { id: "a", name: "A", color: "#AAAAAA", order: 5 },
            same_order_b: { id: "same_order_b", name: "B", color: "#AAAAAA", order: 5 },
        },
    };
    const all = listLabels(cat);
    ok("B1 自定义按 order 升序", all[5].id === "a" && all[6].id === "same_order_b" && all[7].id === "z");

    // B2：悬空 ref —— 目录里不存在的 ref id 过滤掉
    const labeled = labelsOfNode(cat, { z: true, ghost: true as true });
    ok("B2 悬空 ref 过滤", labeled.length === 1 && labeled[0].id === "z");
    ok("B2.1 ghost ref 不出现在结果中", !labeled.find((l) => l.id === "ghost"));

    // B3：catalog=undefined 时预设仍然存在（预设不落盘）
    const presetRef = { canvas_label_preset_final: true as true };
    ok("B3 catalog=undefined + 预设 ref → 解析出'已定稿'",
        labelsOfNode(undefined, presetRef).length === 1 && labelsOfNode(undefined, presetRef)[0].id === "canvas_label_preset_final");
    ok("B3.1 无 catalog + 非预设 ref → 空", labelsOfNode(undefined, { ghost: true }).length === 0);
    ok("B3.2 无 refs → 空", labelsOfNode(cat, undefined).length === 0);
}

/* ═══ C 三态三种结果 ═══ */
{
    const nodes: N[] = [
        { id: "n1", labelRefs: { la: true } },
        { id: "n2", labelRefs: { la: true } },
        { id: "n3", labelRefs: {} },
    ];
    ok("C1 全部 checked", membershipOf(nodes, ["n1", "n2"], "la") === "checked");
    ok("C2 unchecked（全没打）", membershipOf(nodes, ["n1", "n3"], "lb") === "unchecked");
    ok("C3 indeterminate", membershipOf(nodes, ["n1", "n2", "n3"], "la") === "indeterminate");
    ok("C4 空节点列表 → unchecked", membershipOf(nodes, [], "la") === "unchecked");

    // C5：usageCount
    ok("C5 labelUsageCount=2", labelUsageCount(nodes, "la") === 2);
    ok("C5.1 未用标签=0", labelUsageCount(nodes, "no") === 0);
}

/* ═══ D 名称校验 ═══ */
{
    const labels: CanvasNodeLabel[] = [
        { id: "existing", name: "已有标签", color: "#AAAAAA", order: 0 },
    ];
    ok("D1 空名称", validateLabelName(labels, "") === "标签名称不能为空");
    ok("D1.1 空格名称", validateLabelName(labels, "   ") === "标签名称不能为空");
    ok("D2 超 20 码点", validateLabelName(labels, "123456789012345678901") === "标签名称最多 20 个字符");
    // 正好 20 码点 → 合法
    ok("D2.1 正好 20 码点", validateLabelName(labels, "12345678901234567890") === null);
    // 含 emoji（每个 emoji 算 1 码点）
    const emoji19 = "🏳️‍🌈🏳️‍🌈12345678901234567"; // 这个要看实际码点数
    // 用 20 个简单 emoji
    const emoji20 = "😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀";
    ok("D2.2 20 个 emoji 合法", validateLabelName(labels, emoji20) === null);
    ok("D2.3 21 个 emoji 超长", validateLabelName(labels, emoji20 + "😀") === "标签名称最多 20 个字符");
    ok("D3 重名", validateLabelName(labels, "  已有标签  ") === "当前画布已存在同名标签");
    ok("D3.1 不重名", validateLabelName(labels, "新标签") === null);
    // selfId 排除自己
    ok("D3.2 排除自己", validateLabelName(labels, "已有标签", "existing") === null);
}

/* ═══ E 颜色规范化 ═══ */
{
    ok("E1 合法 #RGB → #RRGGBB", normalizeLabelColor("#abc") === "#AABBCC");
    ok("E1.1 无 # 前缀 RGB", normalizeLabelColor("abc") === "#AABBCC");
    ok("E2 合法 #RRGGBB", normalizeLabelColor("#AABBCC") === "#AABBCC");
    ok("E2.1 无 # 前缀 RRGGBB", normalizeLabelColor("aabbcc") === "#AABBCC");
    ok("E2.2 大小写混合", normalizeLabelColor("#AaBbCc") === "#AABBCC");
    ok("E3 非法 → null", normalizeLabelColor("red") === null);
    ok("E3.1 空 → null", normalizeLabelColor("") === null);
    ok("E3.2 超长 → null", normalizeLabelColor("#AABBCCDD") === null);
    ok("E3.3 非法字符 → null", normalizeLabelColor("#GGGGGG") === null);
}

/* ═══ F 取色循环 ═══ */
{
    ok("F1 第 0 个 → 第 0 色", nextLabelColor([]) === LABEL_PALETTE[0]);
    ok("F2 第 5 个 → 回到第 0 色", nextLabelColor([{ id: "a", name: "", color: "", order: 0 }, { id: "b", name: "", color: "", order: 1 }, { id: "c", name: "", color: "", order: 2 }, { id: "d", name: "", color: "", order: 3 }, { id: "e", name: "", color: "", order: 4 }]) === LABEL_PALETTE[0]);
    ok("F3 第 3 个 → 第 3 色", nextLabelColor([{ id: "a", name: "", color: "", order: 0 }, { id: "b", name: "", color: "", order: 1 }, { id: "c", name: "", color: "", order: 2 }]) === LABEL_PALETTE[3]);
}

/* ═══ G 命令：create ═══ */
{
    const st = { catalog: undefined, nodes: [] as N[] };
    const r1 = createLabel(st, { id: "custom_1", name: "紧急", nodeIds: undefined });
    ok("G1 create 入 catalog", r1.catalog?.byId["custom_1"]?.name === "紧急");
    ok("G1.1 自动取色（第 5 个=回到 0）", r1.catalog?.byId["custom_1"]?.color === LABEL_PALETTE[0]); // 5 预设后第 0 色
    
    // G1.2：带 nodeIds 打上
    const st2 = { catalog: undefined, nodes: [{ id: "n1" }] as N[] };
    const r2 = createLabel(st2, { id: "custom_2", name: "紧急", nodeIds: ["n1"] });
    ok("G1.2 带 nodeIds → 节点打上 ref", r2.nodes[0].labelRefs?.["custom_2"] === true);
    ok("G1.3 节点 updatedAt 更新", r2.nodes[0].updatedAt !== undefined);

    // G1.3：空名称抛错
    let threw = false;
    try { createLabel(st, { id: "x", name: "" }); } catch { threw = true; }
    ok("G1.4 空名称抛错", threw);
}

/* ═══ G 命令：rename（含预设首次写入）═══ */
{
    const cat: CanvasNodeLabelCatalog = { byId: {} };
    const r1 = renameLabel({ catalog: cat, nodes: [] as N[] }, "canvas_label_preset_pending_check", "新名称");
    ok("G2 rename 预设首次写入", r1.catalog?.byId["canvas_label_preset_pending_check"]?.name === "新名称");
    ok("G2.1 rename 不丢颜色", r1.catalog?.byId["canvas_label_preset_pending_check"]?.color === "#F7A74B");

    // 重名抛错
    const cat2: CanvasNodeLabelCatalog = { byId: { a: { id: "a", name: "已有", color: "#AAAAAA", order: 0 } } };
    let threw2 = false;
    try { renameLabel({ catalog: cat2, nodes: [] }, "canvas_label_preset_checked", "  已有  "); } catch { threw2 = true; }
    ok("G2.2 重名抛错", threw2);
}

/* ═══ G 命令：setLabelColor ═══ */
{
    const cat: CanvasNodeLabelCatalog = { byId: {} };
    const r1 = setLabelColor({ catalog: cat, nodes: [] as N[] }, "canvas_label_preset_focus", "#abc");
    ok("G3 setColor 预设首次写入", r1.catalog?.byId["canvas_label_preset_focus"]?.color === "#AABBCC");

    // 非法颜色抛错
    let threw = false;
    try { setLabelColor({ catalog: cat, nodes: [] }, "canvas_label_preset_focus", "red"); } catch { threw = true; }
    ok("G3.1 非法颜色抛错", threw);
}

/* ═══ G 命令：setLabelMembership ═══ */
{
    const cat: CanvasNodeLabelCatalog = { byId: { la: { id: "la", name: "A", color: "#AAAAAA", order: 0 } } };
    const nodes: N[] = [{ id: "n1" }, { id: "n2", labelRefs: { la: true } }, { id: "n3" }];

    // 打上
    const r1 = setLabelMembership({ catalog: cat, nodes }, { labelId: "la", nodeIds: ["n1", "n3"], assigned: true });
    ok("G4.1 打上 → n1 有 ref", r1.nodes[0].labelRefs?.["la"] === true);
    ok("G4.2 n2 不变（已经打了）", r1.nodes[1] === nodes[1]);
    ok("G4.3 n1 updatedAt 更新", r1.nodes[0].updatedAt !== undefined);

    // 已打标签→再打→引用不变（不重写 updatedAt）
    const nodes3: N[] = [{ id: "n1", labelRefs: { la: true } }];
    const r1b = setLabelMembership({ catalog: cat, nodes: nodes3 }, { labelId: "la", nodeIds: ["n1"], assigned: true });
    ok("G4.3a 已有 ref → 再打引用不变", r1b.nodes[0] === nodes3[0]);

    // 取消
    const r2 = setLabelMembership({ catalog: cat, nodes }, { labelId: "la", nodeIds: ["n1"], assigned: false });
    ok("G4.4 未打 → 不变", r2.nodes[0] === nodes[0]); // n1 本来就没 la

    // 取消 → labelRefs 变 undefined
    const nodes2: N[] = [{ id: "n1", labelRefs: { la: true } }];
    const r3 = setLabelMembership({ catalog: cat, nodes: nodes2 }, { labelId: "la", nodeIds: ["n1"], assigned: false });
    ok("G4.5 取消 → labelRefs undefined", r3.nodes[0].labelRefs === undefined);
    ok("G4.6 取消后 updatedAt 更新", r3.nodes[0].updatedAt !== undefined);
}

/* ═══ G 命令：deleteLabel ═══ */
{
    const cat: CanvasNodeLabelCatalog = { byId: { custom_a: { id: "custom_a", name: "A", color: "#AAAAAA", order: 0 } } };
    const nodes: N[] = [
        { id: "n1", labelRefs: { custom_a: true } },
        { id: "n2", labelRefs: { custom_a: true, other: true } },
        { id: "n3" },
    ];
    const r = deleteLabel({ catalog: cat, nodes }, "custom_a");
    ok("G5.1 删后 catalog 为空", r.catalog === undefined || Object.keys(r.catalog.byId).length === 0);
    ok("G5.2 n1 ref 清掉", r.nodes[0].labelRefs === undefined);
    ok("G5.3 n2 只剩 other", r.nodes[1].labelRefs !== undefined && r.nodes[1].labelRefs!["other"] === true && r.nodes[1].labelRefs!["custom_a"] === undefined);
    ok("G5.4 n3 不变", r.nodes[2] === nodes[2]); // 原引用不变
}

/* ═══ H 删预设抛错 ═══ */
{
    let threw = false;
    try { deleteLabel({ catalog: undefined, nodes: [] as N[] }, "canvas_label_preset_focus"); } catch { threw = true; }
    ok("U1 删预设抛错", threw);
}

/* ═══ I 未变化节点引用不变 ═══ */
{
    const cat: CanvasNodeLabelCatalog = { byId: { la: { id: "la", name: "A", color: "#AAAAAA", order: 0 } } };
    const nodes: N[] = [{ id: "n1" }, { id: "n2" }];
    const r = setLabelMembership({ catalog: cat, nodes }, { labelId: "la", nodeIds: ["n1"], assigned: true });
    ok("I1 n1 变了（打上 ref）", r.nodes[0] !== nodes[0]);
    ok("I2 n2 引用不变", r.nodes[1] === nodes[1]);
}

/* ═══ J normalizeLabelRefs / normalizeLabelCatalog 兜底 ═══ */
{
    ok("J1 refs 只保留 true", Object.keys(normalizeLabelRefs({ a: true, b: false, c: "yes" })!).length === 1 && normalizeLabelRefs({ a: true })!["a"] === true);
    ok("J2 refs 空 → undefined", normalizeLabelRefs({}) === undefined);
    ok("J3 refs 非对象 → undefined", normalizeLabelRefs(null) === undefined);
    ok("J4 refs 全 false → undefined", normalizeLabelRefs({ a: false }) === undefined);
    ok("J5 refs key 为空 → 跳过", normalizeLabelRefs({ "": true }) === undefined);

    // catalog 兜底
    ok("J6 合法 catalog → 保留", normalizeLabelCatalog({ byId: { a: { id: "a", name: "A", color: "#AAAAAA", order: 0 } } })?.byId["a"]?.name === "A");
    ok("J7 缺少 name → 丢弃", Object.keys(normalizeLabelCatalog({ byId: { a: { color: "#AAAAAA", order: 0 } } })?.byId ?? {}).length === 0);
    ok("J8 非法 color → 丢弃", Object.keys(normalizeLabelCatalog({ byId: { a: { id: "a", name: "A", color: "red", order: 0 } } })?.byId ?? {}).length === 0);
    ok("J9 NaN order → 丢弃", Object.keys(normalizeLabelCatalog({ byId: { a: { id: "a", name: "A", color: "#AAAAAA", order: NaN } } })?.byId ?? {}).length === 0);
    ok("J10 整体非对象 → undefined", normalizeLabelCatalog(null) === undefined);
    ok("J11 byId 非对象 → undefined", normalizeLabelCatalog({ byId: "nope" }) === undefined);
    ok("J12 空 byId → undefined", normalizeLabelCatalog({ byId: {} }) === undefined);

    // 颜色规范含非法 → 丢弃
    ok("J13 color 为空 → 丢弃", Object.keys(normalizeLabelCatalog({ byId: { a: { id: "a", name: "A", color: "", order: 0 } } })?.byId ?? {}).length === 0);
    ok("J14 byId 是数组 → undefined", normalizeLabelCatalog({ byId: [] }) === undefined);
    ok("J15 name 空串（trim 后）→ 丢弃", Object.keys(normalizeLabelCatalog({ byId: { a: { id: "a", name: "   ", color: "#AAAAAA", order: 0 } } })?.byId ?? {}).length === 0);
}

/* ═══ K isLabelableNode ═══ */
{
    ok("K1 group → true", isLabelableNode({ kind: "group" }));
    ok("K2 普通节点（无 kind）→ false", !isLabelableNode({}));
    ok("K3 非业务 → false", !isLabelableNode({ kind: "card" }));
}

/* ═══ L primaryLabelOf ═══ */
{
    const list: CanvasNodeLabel[] = [
        { id: "a", name: "A", color: "#AAAAAA", order: 0 },
        { id: "b", name: "B", color: "#BBBBBB", order: 1 },
    ];
    ok("L1 取第一个", primaryLabelOf(list)?.id === "a");
    ok("L2 空列表 → null", primaryLabelOf([]) === null);
    // 颜色非法 → 返回 null
    const badColor: CanvasNodeLabel[] = [{ id: "x", name: "X", color: "red", order: 0 }];
    ok("L3 颜色非法 → primaryLabelOf=null", primaryLabelOf(badColor) === null);
}

/* ═══ M createLabel 可指定颜色 ═══ */
{
    const st = { catalog: undefined, nodes: [] as N[] };
    const r = createLabel(st, { id: "c1", name: "测试", color: "#abc" });
    ok("M1 指定颜色 → 规范化为 #AABBCC", r.catalog?.byId["c1"]?.color === "#AABBCC");
}

/* ═══ N 带 nodeIds 的 createLabel 未变化节点引用不变 ═══ */
{
    const st = { catalog: undefined, nodes: [{ id: "n1" }, { id: "n2" }] as N[] };
    const r = createLabel(st, { id: "c2", name: "测试", nodeIds: ["n1"] });
    ok("N1 n2 不变", r.nodes[1] === st.nodes[1]);
}

/* ═══ W 存盘往返（S2：canvasGraphWire + canvasDocContract）═══ */
{
    const wire = {
        nodes: [{ id: "n1", kind: "group", labelRefs: { c1: true } }],
        connections: [],
        viewport: { x: 0, y: 0, scale: 1 },
        nodeLabels: { byId: { c1: { id: "c1", name: "自定义", color: "#abc", order: 5 } } },
    } as unknown as Partial<CanvasGraphWire>;
    const g = graphFromWire(wire);
    ok("W1 读入保留 nodeLabels 且颜色规范化", g.nodeLabels?.byId.c1?.color === "#AABBCC", g.nodeLabels);
    ok("W1.1 读入保留节点 labelRefs", g.cards[0]?.labelRefs?.c1 === true);
    const back = graphToWire(g);
    ok("W2 往返保留 nodeLabels", back.nodeLabels?.byId.c1?.name === "自定义");
    const again = graphToWire(graphFromWire(JSON.parse(JSON.stringify(back))));
    ok("W2.1 JSON 往返两次稳定", JSON.stringify(again) === JSON.stringify(back));

    const old = graphToWire(graphFromWire({ nodes: [], connections: [] }));
    ok("W3 老数据往返不出现 nodeLabels 键", !("nodeLabels" in old));

    for (const [name, bad] of [
        ["字符串", "x"],
        ["数组", []],
        ["byId 为数组", { byId: [] }],
        ["条目颜色非法", { byId: { c1: { id: "c1", name: "a", color: "red", order: 1 } } }],
    ] as [string, unknown][]) {
        const r = graphFromWire({ nodes: [], connections: [], nodeLabels: bad } as unknown as Partial<CanvasGraphWire>);
        ok(`W4 坏形状兜底：${name}`, !("nodeLabels" in r), r);
    }
}

/* ═══ U 撤销快照（S3：canvasHistory 带 nodeLabels）═══ */
{
    const g = globalThis as unknown as { window?: unknown };
    if (!g.window) g.window = { setTimeout: () => 0, clearTimeout: () => {} };
    const cat = { byId: { x: { id: "x", name: "X", color: "#AAAAAA", order: 5 } } };
    const h = new CanvasHistory();
    const snap = h.snapshot({ cards: [], connections: [], nodeLabels: cat });
    ok("U1 快照含 nodeLabels", JSON.stringify(snap.nodeLabels) === JSON.stringify(cat));
    cat.byId.x.name = "改了";
    ok("U2 快照是深拷贝", (snap.nodeLabels as typeof cat).byId.x.name === "X");

    const before = { byId: { x: { id: "x", name: "旧", color: "#AAAAAA", order: 5 } } };
    const after = { byId: { x: { id: "x", name: "新", color: "#AAAAAA", order: 5 } } };
    const h2 = new CanvasHistory();
    h2.commit({ cards: [], connections: [], nodeLabels: before });
    h2.commit({ cards: [], connections: [], nodeLabels: after });
    const target = h2.undo({ cards: [], connections: [], nodeLabels: after });
    ok("U3 只改目录也能撤销，回到改之前", (target?.nodeLabels as typeof before | undefined)?.byId.x.name === "旧", target);
    const redo = h2.redo({ cards: [], connections: [], nodeLabels: before });
    ok("U4 重做回到改之后", (redo?.nodeLabels as typeof after | undefined)?.byId.x.name === "新", redo);
}

/* ═══ Z 缩放变量（S4：fixedUi.worldUiVars 标签三件套，小云雀 976024）═══ */
{
    const cases: [number, string, string, string][] = [
        [0.25, "2", "8px", "16px"],
        [0.5, "1", "4px", "8px"],
        [1, "1", "2px", "4px"],
        [2, "1", "1px", "2px"],
        [0, "1", "2px", "4px"],
        [Number.NaN, "1", "2px", "4px"],
    ];
    for (const [s, ui, fw, lift] of cases) {
        const v = worldUiVars(s);
        ok(
            `Z scale=${s}`,
            v["--canvas-label-ui-scale"] === ui && v["--canvas-label-frame-w"] === fw && v["--canvas-label-action-lift"] === lift,
            v,
        );
    }
}

/* ═══ R 命令分发（S5：applyLabelCommand / newLabelId）═══ */
{
    const st = { catalog: undefined as CanvasNodeLabelCatalog | undefined, nodes: [{ id: "n1" }, { id: "n2" }] as N[] };
    const r1 = applyLabelCommand(st, { kind: "create", name: "外协", nodeIds: ["n1"] });
    const created = Object.values(r1.catalog?.byId ?? {})[0];
    ok("R1 create 生成 canvas_label_ 前缀 id", !!created && created.id.startsWith("canvas_label_") && !isPresetLabelId(created.id), created);
    ok("R1.1 create 打到指定卡", r1.nodes[0].labelRefs?.[created!.id] === true && r1.nodes[1] === st.nodes[1]);
    ok("R2 两次 newLabelId 不同", newLabelId() !== newLabelId());
    const r2 = applyLabelCommand(r1, { kind: "membership", labelId: "canvas_label_preset_final", nodeIds: ["n2"], assigned: true });
    ok("R3 membership 打预设", labelsOfNode(r2.catalog, r2.nodes[1].labelRefs)[0]?.name === "已定稿");
    const r3 = applyLabelCommand(r2, { kind: "color", id: "canvas_label_preset_final", color: "#123" });
    ok("R4 改预设色 → 物化进目录", r3.catalog?.byId.canvas_label_preset_final?.color === "#112233");
    const r4 = applyLabelCommand(r3, { kind: "rename", id: created!.id, name: "外协件" });
    ok("R5 rename", r4.catalog?.byId[created!.id]?.name === "外协件");
    let threw = "";
    try {
        applyLabelCommand(r4, { kind: "create", name: "外协件" });
    } catch (e) {
        threw = (e as Error).message;
    }
    ok("R6 重名 create 抛规则层文案", threw === "当前画布已存在同名标签", threw);
    const r5 = applyLabelCommand(r4, { kind: "delete", id: created!.id });
    ok("R7 delete 清 ref 与目录", !r5.catalog?.byId[created!.id] && !r5.nodes[0].labelRefs);
}

console.log(`[标签规则层] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);