/**
 * 轮廓名称跟随绑定行（2026-11-27：核对表改了子部件名称，轮廓卡仍显示绑定时的旧名）
 * 运行：npm run check:contourname
 */
import { contourPartInputOf, rowNamesOf } from "../src/app/editor/business/contour/row-binding";
import { planContourDxf } from "../src/app/editor/business/contour/export/exportContourDxf";
import type { ContourData } from "../src/app/editor/business/contour/algo/contourPipeline";

let pass = 0;
const fails: string[] = [];
const ok = (name: string, cond: boolean, detail: unknown = "") => {
    if (cond) pass += 1;
    else fails.push(`${name}  ${JSON.stringify(detail)}`);
};

/** 12 列：类别 名称 子部件 尺寸 数量 … */
const cells = (sub: string, name = "9MM夹板", size = "30*20", qty = "4") => ["板材", name, sub, size, qty, "", "", "", "", "", "", ""];
const sq = (x: number, y: number, s: number) =>
    [[x, y], [x + s, y], [x + s, y + s], [x, y + s]].map(([px, py]) => ({ x: px, y: py, type: "corner" }));
const contour = (over: Partial<ContourData>): ContourData =>
    ({ id: "c1", label: "屏架中加固三角板", partName: "9MM夹板", points: sq(0, 0, 100), holes: [], visible: true, locked: false, copyCount: 4, physicalWidth: 300, physicalHeight: 200, ...over }) as unknown as ContourData;

/* 1 行 → 名称（与绑定写入同口径）*/
{
    ok("1.1 label = 子部件名称", rowNamesOf(cells("座架中加固三角板")).label === "座架中加固三角板", rowNamesOf(cells("座架中加固三角板")));
    ok("1.2 partName = 物料名称", rowNamesOf(cells("座架中加固三角板")).partName === "9MM夹板");
    ok("1.3 子部件空 → 退回物料名称", rowNamesOf(cells("")).label === "9MM夹板", rowNamesOf(cells("")));
    ok("1.4 空行不炸", rowNamesOf(undefined).label === "");
}

/* 2 已绑定：跟行的当前值，不是绑定时的快照 */
{
    const rows = [{ rid: "r1", c: cells("座架中加固三角板") }];
    const got = contourPartInputOf(contour({ partRowId: "r1" } as never), rows, null);
    ok("2.1 bound", got.bound === true);
    ok("2.2 行改名后 label 是新名", got.label === "座架中加固三角板", got.label);
    ok("2.3 物料跟行", got.partName === "9MM夹板", got.partName);
    const renamed = contourPartInputOf(contour({ partRowId: "r1" } as never), [{ rid: "r1", c: cells("座架中加固三角板", "12MM夹板") }], null);
    ok("2.4 行改物料 → 跟着变", renamed.partName === "12MM夹板", renamed.partName);
}

/* 3 未绑定 / 行失效：卡上自己的名称 */
{
    const unbound = contourPartInputOf(contour({}), [{ rid: "r1", c: cells("座架中加固三角板") }], null);
    ok("3.1 未绑定用卡上 label", unbound.bound === false && unbound.label === "屏架中加固三角板", unbound);
    const stale = contourPartInputOf(contour({ partRowId: "gone" } as never), [{ rid: "r1", c: cells("座架中加固三角板") }], null);
    ok("3.2 行失效用卡上 label", stale.bound === false && stale.label === "屏架中加固三角板", stale);
}

/* 4 导出 DXF 用同一个名称（图层名 / 件上文字 / 分桶）*/
{
    const rows = [{ rid: "r1", c: cells("座架中加固三角板", "12MM夹板") }];
    const c = contour({ partRowId: "r1" } as never);
    const plan = planContourDxf([c], { partOf: (x) => contourPartInputOf(x, rows, null) });
    const file = plan.files[0];
    const text = file ? new TextDecoder("latin1").decode(file.bytes) : "";
    ok("4.1 导出出了文件", plan.files.length === 1, plan.skipped);
    ok("4.2 分桶 = 行的物料", file?.bucket === "12MM夹板", file?.bucket);
    ok("4.3 不再出现旧名的图层（GBK 字节不含旧名）", !!file && !containsGbk(file.bytes, "屏架"), text.length);
    /* partOf 只给尺寸、不给名称（老调用方）→ 名称用轮廓自己的，口径不变 */
    const noNames = planContourDxf([c], { partOf: () => ({ opts: { ref: { wMm: 300, hMm: 200, from: "card" } }, qty: 1 }) as never });
    ok("4.4 partOf 不给名称 → 用轮廓自己的", noNames.files[0]?.bucket === "9MM夹板", { files: noNames.files.map((f) => f.bucket), skipped: noNames.skipped });
}

function containsGbk(bytes: Uint8Array, s: string): boolean {
    /* 只判“屏”字（GBK 0xC6 0xC1）是否出现 —— 新名里没有这个字 */
    void s;
    for (let i = 0; i + 1 < bytes.length; i++) if (bytes[i] === 0xc6 && bytes[i + 1] === 0xc1) return true;
    return false;
}

console.log(`\n轮廓名称跟随绑定行：${pass} 通过 / ${fails.length} 失败`);
for (const f of fails) console.log(`  ✗ ${f}`);
if (fails.length) process.exit(1);
