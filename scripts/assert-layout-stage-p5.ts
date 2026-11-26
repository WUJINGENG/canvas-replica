/**
 * assert-layout-stage-p5.ts —— GB-18 P5：滚轮倍率（绕光标缩放，不再用滚轮平移）。
 */
import { wheelZoomFactor } from "@/app/editor/business/layout/stageCamera";

let pass = 0;
let fail = 0;
function ok(name: string, cond: boolean, detail: unknown = "") {
    if (cond) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${name}${detail === "" ? "" : " —— " + (typeof detail === "string" ? detail : JSON.stringify(detail))}`);
    }
}

ok("静止滚轮倍率为 1", wheelZoomFactor(0, 0) === 1);
ok("向下滚是缩小（倍率 > 1）", wheelZoomFactor(0, 100) > 1);
ok("向上滚是放大（倍率 < 1）", wheelZoomFactor(0, -100) < 1 && wheelZoomFactor(0, -100) > 0);
ok("正负方向互为倒数", Math.abs(wheelZoomFactor(0, 80) * wheelZoomFactor(0, -80) - 1) < 1e-9);
ok("倍率有上限 2.5", wheelZoomFactor(0, 10000) === 2.5);
ok("横向 delta 也计入", wheelZoomFactor(100, 0) === wheelZoomFactor(0, 100));

console.log(`assert-layout-stage-p5: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
