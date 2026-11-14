import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { existsSync, unlinkSync } from "node:fs";
const out = "_probe/_p.mjs";
execFileSync("npx", ["esbuild", "src/app/editor/business/layout/params.ts", "--bundle", "--platform=node", "--format=esm", "--external:react", "--external:react-dom", "--loader:.css=empty", `--outfile=${out}`], { stdio: "pipe", shell: true });
const { buildNestingRequest, DEFAULT_LAYOUT_PARAMS } = await import(pathToFileURL(out).href);
if (existsSync(out)) unlinkSync(out);
// 照你截图填的：引擎 NestFab、容器 板材、旋转 固定、规格 2440×1220、宽 2440、长 1220、间隙 0、边距 10
const params = { ...DEFAULT_LAYOUT_PARAMS, engine: "nestfab", containerKind: "sheets", binWidth: 2440, binLength: 1220, spacing: 0, margin: 10 };
const res = buildNestingRequest({
  params,
  group: { category: "松木指接板-15MM", parts: [{ rid: "r1", qty: 1, points: [[0,0],[900,0],[900,200],[0,200],[0,0]] }] },
  containers: undefined,
});
const req = res.request ?? res;
console.log("你填的        ：宽 2440  长 1220");
console.log("前端发后端    ：binWidth", req.binWidth, " binLength", req.binLength, " materialLengthMm", req.materialLengthMm);
console.log("后端拼 -s     ：", `${req.binLength}:${req.binWidth}:张数`, "（官方语义 = width:length）");
console.log("=> 官方 width 收到", req.binLength, "，官方 length 收到", req.binWidth);