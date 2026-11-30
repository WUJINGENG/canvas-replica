/**
 * 资产库重设计：显示口径断言（2026-11-27）
 * 运行：npm run check:assetlib
 */
import { displayNameOf, sizeText, timeText } from "../src/app/gallery/AssetLibraryPage";
import { pctText, priceText } from "../src/app/gallery/configUi";
import { parseKeywords } from "../src/app/gallery/MaterialConfigTable";
import { fieldOf, isRuleDirty, rowToSaveItem, withField } from "../src/app/gallery/CategoryConfigTable";
import type { CategoryRuleRow } from "../src/app/platform/backend";

let pass = 0;
const fails: string[] = [];
const eq = (name: string, a: unknown, b: unknown) => {
    if (JSON.stringify(a) === JSON.stringify(b)) pass += 1;
    else fails.push(`${name}  实际=${JSON.stringify(a)} 期望=${JSON.stringify(b)}`);
};

eq("1.1 抠图后缀 → 标签", displayNameOf("头层牛皮 (2)_attr1_subject.png"), { title: "头层牛皮 (2)", tag: "抠图" });
eq("1.2 其它数字也认", displayNameOf("环保板材_attr12_subject.jpg"), { title: "环保板材", tag: "抠图" });
eq("1.3 普通文件只去扩展名", displayNameOf("海绵 (3).jpg"), { title: "海绵 (3)", tag: "" });
eq("1.4 DXF", displayNameOf("人造革.dxf"), { title: "人造革", tag: "" });
eq("1.5 名字里含 attr 但不是后缀", displayNameOf("attr1_subject说明.docx"), { title: "attr1_subject说明", tag: "" });
eq("1.6 没有扩展名", displayNameOf("README"), { title: "README", tag: "" });
eq("1.7 只有后缀（不吞成空名）", displayNameOf("_attr1_subject.png"), { title: "_attr1_subject", tag: "抠图" });
eq("2.1 大小 MB", sizeText(2.1 * 1024 * 1024), "2.1 MB");
eq("2.2 大小 KB", sizeText(911 * 1024), "911 KB");
eq("2.3 0 不显示", sizeText(0), "");
eq("3.1 无效时间不显示", timeText("x"), "");
eq("3.2 完整时间格式", /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(timeText("2026-11-24T15:16:00Z", true)), true);

/* ═════ 配置区（第二阶段）═════ */
eq("4.1 利用率 0.92 → 92%", pctText("0.92"), "92%");
eq("4.2 利用率 0.875 → 87.5%", pctText("0.875"), "87.5%");
eq("4.3 不是 0~1 原样（不猜）", pctText("92"), "92");
eq("4.4 空", pctText(""), "");
eq("4.5 非数字原样", pctText("约九成"), "约九成");
eq("4.6 单价两位小数", priceText("18"), "18.00");
eq("4.7 单价非数字原样", priceText("面议"), "面议");
eq("5.1 关键词分隔：逗号/顿号/空格", parseKeywords("SG201，西皮、 牛皮 a,b"), ["SG201", "西皮", "牛皮", "a", "b"]);
eq("5.2 关键词空", parseKeywords("  "), []);
{
    const row: CategoryRuleRow = {
        category: "人造革", system: "面料", unit: "米", process: "裁剪", matchMode: "exact",
        netUsage: "areaDivWidth", actualUsage: "netDivUtil", unitPrice: "asIs", labor: "",
        descriptionRule: "remark", remarkDefaultsKey: "", custom: false, note: "",
    };
    const base = rowToSaveItem(row);
    eq("6.1 原样不算改动", isRuleDirty(base, row), false);
    eq("6.2 改工序 → 改动", isRuleDirty(withField(base, "process", "车缝"), row), true);
    eq("6.3 改算子 → 改动", isRuleDirty(withField(base, "unitPrice", "fromMaterial"), row), true);
    eq("6.4 改回原值 → 不算改动", isRuleDirty(withField(withField(base, "process", "车缝"), "process", "裁剪"), row), false);
    eq("6.5 服务器没有 = 新增", isRuleDirty(base, undefined), true);
    eq("6.6 读算子", fieldOf(base, "netUsage"), "areaDivWidth");
    eq("6.7 清空算子从 operators 去掉", "netUsage" in withField(base, "netUsage", "").operators, false);
    eq("6.8 人工 zero 读写", fieldOf(withField(base, "labor", "zero"), "labor"), "zero");
    eq("6.9 withField 不改入参", fieldOf(base, "process"), "裁剪");
    eq("6.10 备注默认键变化 → 改动", isRuleDirty({ ...base, remarkDefaultsKey: "sponge" }, row), true);
}

console.log(`\n资产库显示口径：${pass} 通过 / ${fails.length} 失败`);
for (const f of fails) console.log(`  ✗ ${f}`);
if (fails.length) process.exit(1);
