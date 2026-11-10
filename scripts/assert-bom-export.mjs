// src/app/editor/business/bom/bomExportData.ts
var num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
var round6 = (n) => Math.round(n * 1e6) / 1e6;
function buildBomExportGroups(groups2) {
  return groups2.map((g) => {
    const items = g.items.map((it) => {
      const quantity = num(it.quantity);
      const price = num(it.price);
      const amount = Number.isFinite(Number(it.amount)) && Number(it.amount) !== 0 ? num(it.amount) : round6(quantity * price);
      return {
        system: String(g.sys ?? ""),
        process: String(it.process ?? ""),
        category: String(it.category ?? ""),
        name: String(it.name ?? ""),
        desc: String(it.desc ?? ""),
        unit: String(it.unit ?? ""),
        quantity,
        price,
        amount: round6(amount)
      };
    });
    const total = round6(items.reduce((a, it) => a + it.amount, 0));
    return { sys: String(g.sys ?? ""), items, total };
  });
}
function flattenBomExportItems(groups2) {
  return groups2.flatMap((g) => g.items);
}
function checkBomExportGroups(srcGroups, outGroups) {
  const problems = [];
  if (srcGroups.length !== outGroups.length) {
    problems.push(`\u5206\u7EC4\u6570\u4E0D\u4E00\u81F4\uFF1A\u6E90 ${srcGroups.length} / \u5BFC\u51FA ${outGroups.length}`);
  }
  srcGroups.forEach((sg, i) => {
    const og = outGroups[i];
    if (!og) {
      problems.push(`\u7B2C ${i + 1} \u7EC4\u7F3A\u5931`);
      return;
    }
    if (String(sg.sys ?? "") !== og.sys) {
      problems.push(`\u7B2C ${i + 1} \u7EC4\u7CFB\u7EDF\u540D\u4E0D\u4E00\u81F4\uFF1A\u6E90\u300C${sg.sys}\u300D/ \u5BFC\u51FA\u300C${og.sys}\u300D`);
    }
    if (sg.items.length !== og.items.length) {
      problems.push(`\u300C${og.sys}\u300D\u660E\u7EC6\u6570\u4E0D\u4E00\u81F4\uFF1A\u6E90 ${sg.items.length} / \u5BFC\u51FA ${og.items.length}`);
    }
    og.items.forEach((it, j) => {
      const src = sg.items[j];
      if (!src) return;
      const expect = round6(num(src.amount) || num(src.quantity) * num(src.price));
      if (Math.abs(expect - it.amount) > 1e-6) {
        problems.push(`\u300C${og.sys}\u300D\u7B2C ${j + 1} \u884C\u91D1\u989D\u4E0D\u7B26\uFF1A\u671F\u671B ${expect} / \u5B9E\u9645 ${it.amount}`);
      }
    });
  });
  return problems;
}

// src/app/editor/business/bom/bomExportFields.ts
function pickBomItem(items, re, useCat = false) {
  const text = (v) => String(v ?? "");
  const hit = items.find(
    (it) => re.test(text(it.name)) || re.test(text(it.category)) || re.test(text(it.desc))
  );
  if (!hit) return "";
  const head = useCat ? text(hit.category) : text(hit.name);
  const tail = useCat ? text(hit.name) : text(hit.desc);
  if (!head) return "";
  return tail ? `${head}\uFF08${tail}\uFF09` : head;
}
var FABRIC_RE = /头层牛皮|人造革|真皮|西皮|皮革/;
var pad2 = (n) => String(n).padStart(2, "0");
function isoDateOf(d2) {
  return `${d2.getFullYear()}-${pad2(d2.getMonth() + 1)}-${pad2(d2.getDate())}`;
}
function validUntilOf(d2) {
  const v = new Date(d2);
  v.setFullYear(v.getFullYear() + 1);
  return isoDateOf(v);
}
var BOM_HEAD_FIELDS = [
  [
    {
      label: "\u4EA7\u54C1\u578B\u53F7",
      of: (c) => c.modelNumber,
      whenEmpty: "blank",
      source: "canvas.model_number\uFF08\u8BC4\u5BA1\u62A5\u544A\u89E3\u6790\u540E\u5199\u5165\uFF09"
    },
    {
      label: "\u4EA7\u54C1\u540D\u79F0",
      of: (c) => c.category,
      whenEmpty: "blank",
      source: "canvas.meta.category\uFF08\u540E\u7AEF\u4ECE\u8BC4\u5BA1\u62A5\u544A\u63A8\u51FA\uFF1A\u529F\u80FD\u6C99\u53D1/\u4F11\u95F2\u6C99\u53D1\uFF09"
    }
  ],
  [
    {
      label: "\u9762\u6599\u6750\u8D28",
      /* 源项目 export.js L196：pick(/头层牛皮|人造革|真皮|西皮|皮革/, true)
         规则 = 第一条命中正则的物料 → `类别（名称）》 */
      of: (c) => pickBomItem(c.items, FABRIC_RE, true),
      whenEmpty: "blank",
      source: "BOM \u660E\u7EC6\u91CC\u7B2C\u4E00\u6761 name/category/desc \u547D\u4E2D /\u5934\u5C42\u725B\u76AE|\u4EBA\u9020\u9769|\u771F\u76AE|\u897F\u76AE|\u76AE\u9769/ \u7684\u7269\u6599\uFF0C\u53D6\u300C\u7C7B\u522B\uFF08\u540D\u79F0\uFF09\u300D\uFF08\u6E90\u9879\u76EE export.js L196\uFF09"
    },
    {
      label: "\u4EA7\u54C1\u89C4\u683C",
      of: (c) => c.productSpec,
      whenEmpty: "blank",
      source: "canvas.meta.productSpec\uFF08\u540E\u7AEF reviewReportParser \u89E3\u6790\u540E\u5199\u5165 meta\uFF09"
    }
  ],
  [
    {
      label: "\u4EA7\u54C1\u5C3A\u5BF8",
      of: (c) => c.productSize,
      whenEmpty: "blank",
      source: "canvas.meta.productSize\uFF08\u540C\u4E0A\uFF09"
    },
    {
      label: "\u7CFB\u7EDF\u6784\u6210",
      of: (c) => c.groupCount > 0 ? `${c.groupCount}\u5927\u7CFB\u7EDF / ${c.itemCount}\u9879\u7269\u6599` : "",
      whenEmpty: "blank",
      source: "BOM \u5206\u7EC4\u6570 + \u660E\u7EC6\u884C\u6570\uFF08\u5BFC\u51FA\u65F6\u5B9E\u65F6\u7B97\uFF0C\u6E90\u9879\u76EE\u540C\u6B3E\u6587\u6848\uFF09"
    }
  ],
  [
    {
      label: "\u6838\u7B97\u65E5\u671F",
      of: (c) => isoDateOf(c.exportDate),
      whenEmpty: "blank",
      source: "\u5BFC\u51FA\u65F6\u523B\uFF08\u672C\u5730\u65F6\u533A ISO \u65E5\u671F\uFF09"
    },
    {
      label: "\u6709\u6548\u671F\u81F3",
      of: (c) => validUntilOf(c.exportDate),
      whenEmpty: "blank",
      source: "\u6838\u7B97\u65E5\u671F + 1 \u5E74\uFF08\u6E90\u9879\u76EE L174-175\uFF09"
    }
  ]
];
function resolveBomHeadFields(ctx2) {
  return BOM_HEAD_FIELDS.map(([a, b]) => [a.label, a.of(ctx2), b.label, b.of(ctx2)]);
}
function buildBomFileName(model, exportDate, ext = "xlsx") {
  const code = String(model ?? "").trim().replace(/\.(xlsx|xls|pdf|zip|csv)$/i, "").replace(/[\\/:*?"<>|\x00-\x1f]/g, "").trim();
  const kind = "BOM";
  const date = isoDateOf(exportDate);
  return code ? `${code}-${kind}-${date}.${ext}` : `${kind}-${date}.${ext}`;
}

// scripts/assert-bom-export.ts
var pass = 0;
var fail = 0;
var ok = (name, cond, extra) => {
  if (cond) {
    pass += 1;
  } else {
    fail += 1;
    console.log(`  \u2717 ${name}${extra ? "  " + extra : ""}`);
  }
};
var mkItem = (i, sys, name, cat, qty, price, amount) => ({
  __seq: i,
  system: sys,
  process: "\u8F66\u5DE5",
  category: cat,
  name,
  desc: name + "-\u89C4\u683C",
  unit: "\u7C73",
  quantity: qty,
  price,
  amount
});
var groups = [
  {
    sys: "\u9762\u6599\u7CFB\u7EDF",
    items: [
      mkItem(1, "\u9762\u6599\u7CFB\u7EDF", "\u5934\u5C42\u725B\u76AE", "\u5934\u5C42\u725B\u76AE", 2.5, 100, 250),
      mkItem(2, "\u9762\u6599\u7CFB\u7EDF", "\u8F85\u5E03", "\u5E03\u7C7B", 1, 30, 30)
    ],
    total: 280,
    pct: 70
  },
  {
    sys: "\u6846\u67B6\u7CFB\u7EDF",
    items: [mkItem(3, "\u6846\u67B6\u7CFB\u7EDF", "\u6728\u65B9", "\u6728\u65B9", 4, 20, 80)],
    total: 80,
    pct: 20
  }
];
var out = buildBomExportGroups(groups);
ok("A1 \u5757\u6570\u4E00\u81F4", out.length === 2, `\u5B9E\u9645 ${out.length}`);
ok("A2 \u884C\u6570\u4E00\u81F4", flattenBomExportItems(out).length === 3);
ok("A3 \u987A\u5E8F\u4FDD\u6301", out[0].sys === "\u9762\u6599\u7CFB\u7EDF" && out[1].sys === "\u6846\u67B6\u7CFB\u7EDF");
ok("A4 \u5757\u5185\u987A\u5E8F\u4FDD\u6301", out[0].items[0].name === "\u5934\u5C42\u725B\u76AE" && out[0].items[1].name === "\u8F85\u5E03");
ok("A5 system \u5B57\u6BB5\u5E26\u4E0A", out[0].items[0].system === "\u9762\u6599\u7CFB\u7EDF");
ok("B1 \u91D1\u989D=\u6570\u91CF\xD7\u5355\u4EF7", out[0].items[0].amount === 250, `\u5B9E\u9645 ${out[0].items[0].amount}`);
ok("B2 \u5C0F\u8BA1=\u5757\u5185\u7D2F\u52A0", out[0].total === 280, `\u5B9E\u9645 ${out[0].total}`);
ok("B3 \u7B2C\u4E8C\u5757\u5C0F\u8BA1", out[1].total === 80);
ok("B4 round6 \u6536\u655B\u6D6E\u70B9", round6(0.1 + 0.2) === 0.3, `\u5B9E\u9645 ${round6(0.1 + 0.2)}`);
var noAmount = [{ sys: "S", items: [{ ...mkItem(1, "S", "X", "C", 3, 7, 0) }], total: 0, pct: 100 }];
ok("B5 amount \u7F3A\u5931\u65F6\u8865\u7B97", buildBomExportGroups(noAmount)[0].items[0].amount === 21);
ok("C1 \u6B63\u5E38\u6570\u636E\u81EA\u68C0\u901A\u8FC7", checkBomExportGroups(groups, out).length === 0, JSON.stringify(checkBomExportGroups(groups, out)));
{
  const broken = JSON.parse(JSON.stringify(out));
  broken[0].items[0].amount = 999;
  const problems = checkBomExportGroups(groups, broken);
  ok("C2 \u91D1\u989D\u7BE1\u6539\u80FD\u88AB\u6293\u51FA", problems.length > 0, JSON.stringify(problems));
}
{
  const broken = JSON.parse(JSON.stringify(out));
  broken.pop();
  ok("C3 \u7F3A\u5757\u80FD\u88AB\u6293\u51FA", checkBomExportGroups(groups, broken).length > 0);
}
var d = new Date(2026, 10, 10);
ok("D1 \u6709\u578B\u53F7", buildBomFileName("KS1311", d) === "KS1311-BOM-2026-11-10.xlsx", buildBomFileName("KS1311", d));
ok("D2 \u65E0\u578B\u53F7", buildBomFileName("", d) === "BOM-2026-11-10.xlsx", buildBomFileName("", d));
ok("D3 \u8FC7\u6EE4\u975E\u6CD5\u5B57\u7B26", buildBomFileName("KS/13:11*", d) === "KS1311-BOM-2026-11-10.xlsx", buildBomFileName("KS/13:11*", d));
ok("D4 \u4FDD\u7559\u578B\u53F7\u540E\u7F00 '-'", buildBomFileName("KS1267-B", d) === "KS1267-B-BOM-2026-11-10.xlsx", buildBomFileName("KS1267-B", d));
ok("D5 \u53BB\u5C3E\u90E8\u6269\u5C55\u540D", buildBomFileName("KS1311.xlsx", d) === "KS1311-BOM-2026-11-10.xlsx", buildBomFileName("KS1311.xlsx", d));
ok("D6 isoDateOf \u672C\u5730\u65F6\u533A", isoDateOf(d) === "2026-11-10", isoDateOf(d));
var ctx = {
  modelNumber: "KS1311",
  supplier: "\u67D0\u4F9B\u5E94\u5546",
  productSpec: "3.2\u7C73 \u5DE6\u529F\u80FD+\u53F3\u6276\u4E09",
  productSize: "3200\xD7950\xD7900",
  category: "\u529F\u80FD\u6C99\u53D1",
  items: flattenBomExportItems(out),
  groupCount: 2,
  itemCount: 3,
  exportDate: d
};
var fields = resolveBomHeadFields(ctx);
ok("E1 \u56DB\u884C", fields.length === 4);
ok("E2 \u6BCF\u884C\u56DB\u683C", fields.every((r) => r.length === 4));
var flat = fields.flat();
ok("E3 \u6807\u7B7E\u539F\u6587", flat[0] === "\u4EA7\u54C1\u578B\u53F7" && flat[2] === "\u4EA7\u54C1\u540D\u79F0" && flat[4] === "\u9762\u6599\u6750\u8D28");
ok("E4 \u578B\u53F7\u6709\u503C", fields[0][1] === "KS1311");
ok("E5 \u4EA7\u54C1\u540D\u79F0=\u7C7B\u522B", fields[0][3] === "\u529F\u80FD\u6C99\u53D1");
ok("E6 \u89C4\u683C\u6709\u503C", fields[1][3] === "3.2\u7C73 \u5DE6\u529F\u80FD+\u53F3\u6276\u4E09");
ok("E7 \u5C3A\u5BF8\u6709\u503C", fields[2][1] === "3200\xD7950\xD7900");
ok("E8 \u7CFB\u7EDF\u6784\u6210\u6587\u6848", fields[2][3] === "2\u5927\u7CFB\u7EDF / 3\u9879\u7269\u6599", fields[2][3]);
ok("E9 \u6838\u7B97\u65E5\u671F", fields[3][1] === "2026-11-10");
ok("E10 \u6709\u6548\u671F\u81F3=+1\u5E74", fields[3][3] === "2027-11-10", fields[3][3]);
ok("E11 \u9762\u6599\u6750\u8D28\u6309\u5173\u952E\u8BCD\u6311", fields[1][1] === "\u5934\u5C42\u725B\u76AE\uFF08\u5934\u5C42\u725B\u76AE\uFF09", fields[1][1]);
ok("E12 \u65E0\u547D\u4E2D\u8FD4\u56DE\u7A7A", pickBomItem([], FABRIC_RE, true) === "");
ok(
  "E13 \u547D\u4E2D category\uFF08\u540D\u79F0\uFF09\u5F0F",
  pickBomItem([{ name: "SG304\u771F\u76AE", category: "\u5934\u5C42\u725B\u76AE", desc: "x" }], FABRIC_RE, true) === "\u5934\u5C42\u725B\u76AE\uFF08SG304\u771F\u76AE\uFF09",
  pickBomItem([{ name: "SG304\u771F\u76AE", category: "\u5934\u5C42\u725B\u76AE", desc: "x" }], FABRIC_RE, true)
);
ok(
  "E14 useCat=false \u8D70 \u540D\u79F0\uFF08\u63CF\u8FF0\uFF09",
  pickBomItem([{ name: "\u5934\u5C42\u725B\u76AE", category: "\u5934\u5C42\u725B\u76AE", desc: "\u539A1.2" }], FABRIC_RE, false) === "\u5934\u5C42\u725B\u76AE\uFF08\u539A1.2\uFF09"
);
ok("E15 \u975E\u9762\u6599\u7269\u6599\u4E0D\u547D\u4E2D", pickBomItem([{ name: "\u6728\u65B9", category: "\u6728\u65B9", desc: "" }], FABRIC_RE, true) === "");
var emptyFields = resolveBomHeadFields({
  modelNumber: "",
  supplier: "",
  productSpec: "",
  productSize: "",
  category: "",
  items: [],
  groupCount: 0,
  itemCount: 0,
  exportDate: d
});
ok("E16 \u7A7A\u6570\u636E\u4E0D\u629B\u9519", emptyFields.length === 4);
var valueCells = emptyFields.flat().filter((_, i) => i % 2 === 1);
ok("E17 \u7A7A\u6570\u636E\u4E0B\u4E1A\u52A1\u5B57\u6BB5\u5168\u7A7A", valueCells.slice(0, 6).every((v) => v === ""), JSON.stringify(valueCells));
ok("E18 \u7CFB\u7EDF\u6784\u6210 0 \u7EC4\u65F6\u4E3A\u7A7A", emptyFields[2][3] === "");
ok("E19 \u65E5\u671F\u4E24\u683C\u6052\u6709\u503C", valueCells[6] !== "" && valueCells[7] !== "", JSON.stringify(valueCells.slice(6)));
console.log(`
[BOM \u5BFC\u51FA\u6570\u636E\u5C42] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
