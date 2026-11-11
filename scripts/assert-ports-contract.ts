/**
 * assert-ports-contract.ts —— 端口业务契约的对账断言
 *
 * 为什么必须有这个脚本（2026-11-11）：
 *   我们有两张表，职责不同但必须对得上 ——
 *     · 门 C `BusinessNodeSpec.ports.inputs[].accepts`：**这个口收谁的数据**（数据契约）
 *     · 门 B `BUSINESS_FLOW`：**拉线到空白处菜单列哪些**（工作流建议）
 *   两张表不合并（因为工作流允许"该节点没有入口、但下一步该建它"的边，如 product → dxf）。
 *   不合并就得有对账，否则迟早漂 —— 实测已经漂过一次：
 *     数据契约说"用料表该能喂排版"，菜单却不给建「排版」，用户永远接不上。
 *
 * 本脚本锁三件事：
 *   A 对账：契约里声明的每条"角色→节点口"，菜单表必须允许（漏一条就红）
 *   B 菜单快照：每个上游类型的菜单可见项逐条固定（防顺手改坏别人的入口）
 *   C 契约自身合法：accepts 里的角色必须真有一个节点对应（拼错/写错角色名要红）
 */
import {
    BUSINESS_NODE_SPECS,
} from "@/app/editor/business/nodes";
import {
    BUSINESS_FLOW,
    BUSINESS_ROLE_OF_TYPE,
    allowedDownstreamOf,
} from "@/app/editor/business/businessFlow";
import type { BusinessRole } from "@/app/editor/business/types";

let pass = 0;
let fail = 0;
const ok = (name: string, cond: boolean, extra?: unknown) => {
    if (cond) { pass += 1; return; }
    fail += 1;
    console.log(`  ✗ ${name}${extra === undefined ? "" : "  " + JSON.stringify(extra)}`);
};
const eq = (name: string, actual: unknown, expect: unknown) => {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expect);
    ok(`${name}（期望 ${b}，实际 ${a}）`, a === b);
};

/* ══════ A 对账：契约声明的边，菜单必须允许 ══════ */
{
    /* 角色 → 该角色的节点类型（BUSINESS_ROLE_OF_TYPE 的反查）*/
    const typeOfRole = new Map<BusinessRole, string>();
    for (const [type, role] of Object.entries(BUSINESS_ROLE_OF_TYPE)) {
        typeOfRole.set(role, type);
    }

    let declared = 0;
    for (const spec of BUSINESS_NODE_SPECS) {
        const ins = spec.ports?.inputs;
        if (!ins) continue;
        const target = spec.definition.type;
        for (const [portId, decl] of Object.entries(ins)) {
            for (const role of decl.accepts) {
                declared += 1;
                const upstreamType = typeOfRole.get(role);
                ok(
                    `A 角色 "${role}" 没有对应节点类型（${target}.${portId} 的 accepts 写错了？）`,
                    !!upstreamType,
                );
                if (!upstreamType) continue;
                const allowed = allowedDownstreamOf(upstreamType);
                ok(
                    `A 对账失败：${role}(${upstreamType}) → ${target} 在数据契约里被允许，菜单表却不准（${target}.${portId}）`,
                    !!allowed && allowed.has(target),
                    { 菜单允许: allowed ? [...allowed] : null },
                );
            }
        }
    }
    ok("A 至少声明了一些端口契约（否则本段等于没跑）", declared > 0, declared);
    console.log(`  A 对账：检查了 ${declared} 条"角色→节点口"声明`);
}

/* ══════ B 菜单快照：每个上游类型的可见项逐条固定 ══════ */
{
    /* 2026-11-11 改动前的实测值；只有 sheet 那行按本次修复多出 nesting（其余必须一致）*/
    const SNAPSHOT: Record<string, string[]> = {
        "infinite-canvas.product-image": ["infinite-canvas.template-image", "infinite-canvas.dxf"],
        "infinite-canvas.template-image": ["infinite-canvas.review", "infinite-canvas.contour"],
        "infinite-canvas.dxf": ["infinite-canvas.review", "infinite-canvas.nesting"],
        "infinite-canvas.review": [
            "infinite-canvas.contour",
            "infinite-canvas.sheet",
            "infinite-canvas.nesting",
        ],
        /* ★ 本次修复：补回 nesting（原先只剩 transform / bom）*/
        "infinite-canvas.sheet": [
            "infinite-canvas.transform",
            "infinite-canvas.bom",
            "infinite-canvas.nesting",
        ],
        "infinite-canvas.contour": ["infinite-canvas.nesting"],
        "infinite-canvas.nesting": ["infinite-canvas.transform"],
        "infinite-canvas.transform": ["infinite-canvas.bom"],
        "infinite-canvas.bom": [],
    };
    for (const [upstream, expect] of Object.entries(SNAPSHOT)) {
        const got = allowedDownstreamOf(upstream);
        eq(`B 菜单快照 ${upstream.replace("infinite-canvas.", "")}`, [...(got ?? [])].sort(), [...expect].sort());
    }
    /* 从空白处新建不限制 */
    ok("B 从空白处新建不过滤（upstreamType=null）", allowedDownstreamOf(null) === null);
    /* 未知上游一律不准 */
    ok("B 未知上游类型 → 不准任何下游", (allowedDownstreamOf("nope.unknown") ?? new Set()).size === 0);
}

/* ══════ C 契约字段自身合法性 ══════ */
{
    const roles = new Set(Object.values(BUSINESS_ROLE_OF_TYPE));
    for (const spec of BUSINESS_NODE_SPECS) {
        const ins = spec.ports?.inputs;
        if (!ins) continue;
        /* C1 声明的端口必须真实存在于 definition.inputs（否则契约挂在一个不存在的口上）*/
        const realPorts = new Set((spec.definition.inputs ?? []).map((p) => p.id));
        for (const portId of Object.keys(ins)) {
            ok(
                `C1 ${spec.definition.type} 声明了不存在的入口端口 "${portId}"`,
                realPorts.has(portId),
                { 实际端口: [...realPorts] },
            );
        }
        /* C2 accepts 不能为空数组（空 = 这个口谁都不收，应直接不声明）*/
        for (const [portId, decl] of Object.entries(ins)) {
            ok(
                `C2 ${spec.definition.type}.${portId} 的 accepts 为空（谁都不收就别声明）`,
                decl.accepts.length > 0,
            );
            /* C3 accepts 里的角色必须是合法角色名 */
            for (const r of decl.accepts) {
                ok(`C3 ${spec.definition.type}.${portId} 的 accepts 含非法角色 "${r}"`, roles.has(r));
            }
        }
    }
    /* C4 同一个口不许重复声明角色 */
    for (const spec of BUSINESS_NODE_SPECS) {
        const ins = spec.ports?.inputs;
        if (!ins) continue;
        for (const [portId, decl] of Object.entries(ins)) {
            ok(
                `C4 ${spec.definition.type}.${portId} 的 accepts 有重复角色`,
                new Set(decl.accepts).size === decl.accepts.length,
            );
        }
    }
    /* C5 有入口端口的业务节点，除纯源头外都该声明契约（防止新加节点忘了写）*/
    const declaredCount = BUSINESS_NODE_SPECS.filter((s) => s.ports?.inputs).length;
    ok("C5 至少 6 个节点声明了入口契约（新节点漏写要红）", declaredCount >= 6, declaredCount);
    const withInputs = BUSINESS_NODE_SPECS.filter((s) => (s.definition.inputs ?? []).length > 0).length;
    eq("C5b 所有「有入口端口」的节点都已声明契约", declaredCount, withInputs);
}

console.log(`\n[端口契约] 通过 ${pass} 条` + (fail ? `，失败 ${fail} 条` : "，全部通过 ✅"));
if (fail) process.exit(1);
