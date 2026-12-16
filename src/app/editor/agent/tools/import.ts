/**
 * agent/tools/import.ts —— 上传图纸 / DXF / 评审报告 → 建卡（设计 v3 R5：从 AgentPanel 原样抽出）
 *
 * 为什么抽出来：面板的"直接上传"与将来 Agent 的导入工具要共用**同一份**实现，
 *   不能各写一套（本项目最忌第二份真相）。
 * 逻辑**逐行搬自** AgentPanel.tsx（2026-12-16 之前的 handleImages / handleDxf / send 里的报告分支），
 *   只把闭包依赖（doc / nextPosition）换成参数，语义不变：
 *   · 图片：上传附件 → 建「模板图片」业务卡（title = 文件名）→ 触发批量识别
 *   · DXF：本地解析 → 上传原件 → 建 DXF 卡 + 右侧核对表（行直接写入）→ 补线
 *   · 评审报告：解析 → 写画布级身份 + 建/更新产品主图（不建报告卡）
 */
import { nextFreePosition } from "../../placement";
import { buildDxfBusiness } from "../../business/dxf/dxf-business";
import { withBusiness } from "../../business/types";
import { writeRowsIntoReviewNode } from "../../business/sync";
import { runBatchRecognition, type CanvasOps, type RecognitionImageInput } from "../../business/recognition";
import { applyReviewReport, type ReportCanvasUpdate } from "../../business/reviewReport";
import { detectFromFileName } from "../../business/dxf/name-category.js";
import { autoLinkConnections } from "../../business/relations";
import { BUSINESS_NODE_TYPES } from "../../business/plugin";
import { createCardOfRegisteredType } from "../../creation";
import { getBackend } from "../../../platform/backend";
import type { CanvasDocState } from "../../state/useCanvasDoc";
import type { NodeModel } from "../../nodes/nodeModel";
import { kindOfPicked } from "../../business/upload";
import type { AgentToolDef, AgentToolContext } from "./registry";
import type { AgentToolResult } from "../types";

/** 待导入文件（面板附件的形状）*/
export type ImportFile = {
    file: File;
    /** 预览用的 object URL（仅图片）*/
    url: string;
    kind: "image" | "dxf" | "report" | "file";
};

export type ImportDeps = {
    doc: Pick<CanvasDocState, "nodes" | "setNodes" | "connections" | "setConnections">;
    /** 读实时 nodes（多文件依次落位时要看到上一个刚建的卡）*/
    getNodes: () => readonly NodeModel[];
    canvasId: string;
    modelNumber: string;
    onReportCanvasUpdated: (u: ReportCanvasUpdate) => void;
};

/** 一次导入的回执（逐条给面板显示）*/
export type ImportNote = { ok: boolean; text: string };

/** 读图片原始像素尺寸（照源项目 lib/image-utils.ts readImageMeta 的口径） */
function readImageMeta(url: string): Promise<{ width: number; height: number }> {
    return new Promise((resolve) => {
        const img = new window.Image();
        img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
        img.onerror = () => resolve({ width: 1024, height: 1024 });
        img.src = url;
    });
}

/** 上传图片 → 建「模板图片」业务节点（照源项目 builtin-agent.ts）*/
async function importImages(list: ImportFile[], deps: ImportDeps): Promise<RecognitionImageInput[]> {
    const inputs: RecognitionImageInput[] = [];
    const created: NodeModel[] = [];
    for (const a of list) {
        const meta = a.url ? await readImageMeta(a.url) : { width: 1024, height: 1024 };
        const up = await getBackend().uploadAttachment(a.file);
        if (!up.path) throw new Error(`${a.file.name} 上传失败：后端没有返回附件路径`);
        /* 落点：看到本批前面刚建、尚未提交的卡，避免同批多张叠在一起 */
        const pos = nextFreePosition([...deps.getNodes(), ...created]);
        /*
         * ★ 2026-11-20 批量建卡必须带 title（用户实测：一次传多张，标题全是默认"模板图片"）。
         *   不去扩展名（用户定）—— 保留 .png/.jpg 便于认出是哪张原图。
         */
        const base = createCardOfRegisteredType(BUSINESS_NODE_TYPES.templateImage, pos.x, pos.y, {
            title: a.file.name,
            w: 340,
            h: 240,
            result: { kind: "image", url: a.url, w: meta.width, h: meta.height },
        });
        if (!base) throw new Error("画布不支持模板图片节点（注册表里找不到 infinite-canvas.template-image）");
        const nodeWithBiz = withBusiness(base, {
            role: "template",
            attachment: {
                path: String(up.path),
                fileName: a.file.name,
                mimeType: a.file.type || "image/png",
                width: meta.width,
                height: meta.height,
            },
        });
        created.push(nodeWithBiz);
        inputs.push({ node: nodeWithBiz, ref: String(up.path), category: detectFromFileName(a.file.name).category });
    }
    if (created.length) deps.doc.setNodes((prev) => [...prev, ...created]);
    return inputs;
}

/** DXF：本地解析 → 原件存后端 → 建 DXF 卡 + 核对表 + 补线（源项目 dxf-import.ts L128-150）*/
async function importDxfs(list: ImportFile[], deps: ImportDeps): Promise<string[]> {
    const summary: string[] = [];
    const created: NodeModel[] = [];
    for (const a of list) {
        const bytes = new Uint8Array(await a.file.arrayBuffer());
        const up = await getBackend().uploadAttachment(a.file);
        if (!up.path) throw new Error(`${a.file.name} 上传失败：后端没有返回附件路径`);
        const parsed = await buildDxfBusiness({
            bytes,
            fileName: a.file.name,
            mimeType: a.file.type || "application/dxf",
            path: String(up.path),
        });
        const pos = nextFreePosition([...deps.getNodes(), ...created]);
        /* ⚠ createCardOfRegisteredType 的坐标是中心点 → 用 patch 覆盖 x/y，按左上角落位 */
        const base = createCardOfRegisteredType(BUSINESS_NODE_TYPES.dxf, pos.x, pos.y, { x: pos.x, y: pos.y });
        if (!base) throw new Error("画布不支持 DXF 图纸节点（注册表里找不到 infinite-canvas.dxf）");
        const dxfNode = withBusiness(base, { role: "dxf", ...parsed });
        const GAP = 80;
        const reviewX = pos.x + (base.w ?? 360) + GAP;
        const reviewBase = createCardOfRegisteredType(BUSINESS_NODE_TYPES.review, reviewX, pos.y, { x: reviewX, y: pos.y });
        const reviewNode = reviewBase
            ? writeRowsIntoReviewNode(
                  withBusiness(reviewBase, { role: "review" }),
                  parsed.rows.map((r) => r.c),
                  { fromCardId: base.id, fromSha: parsed.dxf.sourceSha256, at: Date.now() },
              )
            : null;
        const added = reviewNode ? [dxfNode, reviewNode] : [dxfNode];
        created.push(...added);
        deps.doc.setNodes((prev) => [...prev, ...added]);
        /* 一次性事件补线（刻意不在视图层每帧补：连线是业务开关，每帧补会让用户删不掉线）*/
        deps.doc.setConnections?.((prev) => autoLinkConnections([...deps.getNodes(), ...created], prev) ?? prev);
        const partCount = parsed.dxf.stats?.partCount ?? 0;
        summary.push(`${a.file.name}：${partCount} 个裁片${parsed.dxf.warnings?.length ? `（${parsed.dxf.warnings.join("；")}）` : ""}`);
    }
    return summary;
}

/**
 * 导入一批文件（顺序与原面板一致：其它 → DXF → 报告 → 图片识别）。
 * 每一类单独 try：一类失败不影响后面的类（原面板是整体 try，一处失败全部中断；这里改为逐类回执）。
 */
export async function importFiles(files: ImportFile[], deps: ImportDeps): Promise<ImportNote[]> {
    const notes: ImportNote[] = [];
    const images = files.filter((a) => a.kind === "image");
    const dxfs = files.filter((a) => a.kind === "dxf");
    const reports = files.filter((a) => a.kind === "report");
    const others = files.filter((a) => a.kind === "file");
    const ops: CanvasOps = {
        getNodes: () => deps.getNodes() as NodeModel[],
        getConnections: () => deps.doc.connections ?? [],
        patchNodes: (fn) => deps.doc.setNodes(fn),
        patchConnections: (fn) => deps.doc.setConnections?.(fn),
    };

    if (others.length) notes.push({ ok: false, text: `暂不支持这类文件：${others.map((o) => o.file.name).join("、")}` });

    if (dxfs.length) {
        try {
            const lines = await importDxfs(dxfs, deps);
            notes.push({ ok: true, text: `已解析 ${dxfs.length} 个 DXF 并放入画布。\n${lines.join("\n")}` });
        } catch (e) {
            notes.push({ ok: false, text: e instanceof Error ? e.message : String(e) });
        }
    }

    for (const rpt of reports) {
        try {
            const applied = await applyReviewReport({
                file: rpt.file,
                canvasId: deps.canvasId,
                ops,
                position: nextFreePosition(deps.getNodes()),
                onCanvasUpdated: (u) => deps.onReportCanvasUpdated(u),
            });
            notes.push({ ok: applied.ok, text: applied.message });
        } catch (e) {
            notes.push({ ok: false, text: e instanceof Error ? e.message : String(e) });
        }
    }

    if (images.length) {
        try {
            const inputs = await importImages(images, deps);
            notes.push({ ok: true, text: `已放入 ${inputs.length} 张图纸，正在识别…` });
            const summary = await runBatchRecognition({ images: inputs, ops, canvasId: deps.canvasId, modelNumber: deps.modelNumber });
            notes.push({ ok: true, text: summary.message });
        } catch (e) {
            notes.push({ ok: false, text: e instanceof Error ? e.message : String(e) });
        }
    }
    return notes;
}

/* ══════ MCP / Agent：外部传入文件 → 走同一份 importFiles（禁止第二套上传） ══════ */

const MAX_IMPORT_FILES = 12;
const MAX_BYTES_PER_FILE = 25 * 1024 * 1024;

function stripBase64Payload(raw: string): { mimeFromDataUrl: string; b64: string } {
    const s = String(raw || "").trim();
    const m = /^data:([^;,]+)?(?:;[^,]*)?;base64,(.+)$/i.exec(s);
    if (m) return { mimeFromDataUrl: (m[1] || "").trim(), b64: m[2] };
    return { mimeFromDataUrl: "", b64: s.replace(/\s+/g, "") };
}

function mimeFromName(fileName: string): string {
    const n = fileName.toLowerCase();
    if (n.endsWith(".png")) return "image/png";
    if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
    if (n.endsWith(".webp")) return "image/webp";
    if (n.endsWith(".gif")) return "image/gif";
    if (n.endsWith(".bmp")) return "image/bmp";
    if (n.endsWith(".dxf")) return "application/dxf";
    if (n.endsWith(".xlsx")) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    if (n.endsWith(".xls")) return "application/vnd.ms-excel";
    return "application/octet-stream";
}

function decodeBase64ToFile(fileName: string, mimeType: string, contentBase64: string): File {
    const { mimeFromDataUrl, b64 } = stripBase64Payload(contentBase64);
    const mime = (mimeType || mimeFromDataUrl || mimeFromName(fileName) || "application/octet-stream").trim();
    let bin: string;
    try {
        bin = atob(b64);
    } catch {
        throw new Error(`${fileName} 的 contentBase64 不是合法 Base64`);
    }
    if (bin.length > MAX_BYTES_PER_FILE) {
        throw new Error(`${fileName} 超过 ${Math.round(MAX_BYTES_PER_FILE / (1024 * 1024))} MB 上限`);
    }
    const buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) buf[i] = bin.charCodeAt(i);
    return new File([buf], fileName, { type: mime });
}

type ImportFileArg = { fileName?: unknown; mimeType?: unknown; contentBase64?: unknown; filePath?: unknown };

function collectImportArgs(args: Record<string, unknown>): ImportFileArg[] {
    if (Array.isArray(args.files)) return args.files as ImportFileArg[];
    if (args.contentBase64 != null || args.fileName != null || args.filePath != null) {
        return [{ fileName: args.fileName, mimeType: args.mimeType, contentBase64: args.contentBase64, filePath: args.filePath }];
    }
    return [];
}

function needImportCtx(ctx: AgentToolContext): {
    canvasId: string;
    patchNodes: NonNullable<AgentToolContext["patchNodes"]>;
    patchConnections: NonNullable<AgentToolContext["patchConnections"]>;
} {
    if (!ctx.canvasId) throw new Error("画布上下文未就绪（缺少 canvasId）。请确认画布页面已打开并完成 MCP 注册。");
    if (!ctx.patchNodes) throw new Error("画布写能力未就绪（缺少 patchNodes）。");
    if (!ctx.patchConnections) throw new Error("画布写能力未就绪（缺少 patchConnections）。");
    return { canvasId: ctx.canvasId, patchNodes: ctx.patchNodes, patchConnections: ctx.patchConnections };
}

/**
 * canvas_import_files —— 外部 Agent（豆包等）把文件送进当前打开画布。
 * 实现只调用 importFiles；STDIO 桥可把 filePath 读成 contentBase64 再转发。
 */
export const IMPORT_TOOLS: readonly AgentToolDef[] = [
    {
        name: "canvas_import_files",
        title: "导入文件到画布",
        readOnly: false,
        risk: "low",
        spec: {
            name: "canvas_import_files",
            description:
                "把图片 / DXF / 评审报告导入当前已打开的画布（与面板「添加文件」同一实现，禁止空建图片卡）。" +
                "图片会建「模板图片」卡并触发识别；DXF 建图纸卡+核对表；评审报告更新产品主图。" +
                "传 fileName + contentBase64（纯 Base64 或 data URL）；经本仓库 STDIO 桥时也可传 filePath 由桥接进程读入。" +
                "导入后如需提取轮廓：先 canvas_create_node(contour) → canvas_connect_nodes 从模板图片连到轮廓卡 → canvas_extract_contours。",
            parameters: {
                type: "object",
                properties: {
                    fileName: { type: "string", description: "单文件时的文件名（含扩展名，如 part.png）" },
                    mimeType: { type: "string", description: "可选 MIME；省略时按扩展名推断" },
                    contentBase64: { type: "string", description: "文件内容 Base64（可带 data: 前缀）" },
                    filePath: {
                        type: "string",
                        description: "本机绝对路径（仅 STDIO 桥会读入并转成 contentBase64；页面执行器不读盘）",
                    },
                    files: {
                        type: "array",
                        description: "多文件时用；每项含 fileName、contentBase64，可选 mimeType / filePath",
                        items: {
                            type: "object",
                            properties: {
                                fileName: { type: "string" },
                                mimeType: { type: "string" },
                                contentBase64: { type: "string" },
                                filePath: { type: "string" },
                            },
                        },
                        minItems: 1,
                        maxItems: MAX_IMPORT_FILES,
                    },
                    modelNumber: { type: "string", description: "可选：识别用型号；省略则用画布当前型号" },
                },
            },
        },
        run: async (args, ctx): Promise<AgentToolResult> => {
            const { canvasId, patchNodes, patchConnections } = needImportCtx(ctx);
            const rawList = collectImportArgs(args);
            if (!rawList.length) {
                return {
                    ok: false,
                    message: "请提供 fileName + contentBase64，或 files 数组；经 STDIO 桥时可改传 filePath。",
                };
            }
            if (rawList.length > MAX_IMPORT_FILES) {
                return { ok: false, message: `一次最多导入 ${MAX_IMPORT_FILES} 个文件。` };
            }
            const before = new Set(ctx.getNodes().map((n) => n.id));
            const importList: ImportFile[] = [];
            for (const item of rawList) {
                const fileName = String(item.fileName || "").trim();
                const contentBase64 = item.contentBase64 != null ? String(item.contentBase64) : "";
                if (!fileName) return { ok: false, message: "每个文件都需要 fileName。" };
                if (!contentBase64) {
                    return {
                        ok: false,
                        message: `${fileName} 缺少 contentBase64。若只传了 filePath，请确认走的是本仓库 scripts/mcp-stdio-bridge.mjs（它会读盘填入 Base64）。`,
                    };
                }
                const file = decodeBase64ToFile(fileName, String(item.mimeType || ""), contentBase64);
                const kind = kindOfPicked(file);
                const url = kind === "image" ? URL.createObjectURL(file) : "";
                importList.push({ file, url, kind });
            }
            try {
                const notes = await importFiles(importList, {
                    doc: {
                        nodes: ctx.getNodes() as NodeModel[],
                        setNodes: (updater) => {
                            patchNodes((prev) =>
                                typeof updater === "function" ? (updater as (p: NodeModel[]) => NodeModel[])(prev) : (updater as NodeModel[]),
                            );
                        },
                        connections: [...ctx.getConnections()],
                        setConnections: (updater) => {
                            patchConnections((prev) =>
                                typeof updater === "function"
                                    ? (updater as (p: typeof prev) => typeof prev)(prev)
                                    : (updater as typeof prev),
                            );
                        },
                    },
                    getNodes: () => ctx.getNodes(),
                    canvasId,
                    modelNumber: String(args.modelNumber ?? ctx.modelNumber ?? ""),
                    onReportCanvasUpdated: ctx.onReportCanvasUpdated ?? (() => {}),
                });
                const createdIds = ctx.getNodes().map((n) => n.id).filter((id) => !before.has(id));
                const ok = notes.some((n) => n.ok);
                const text = notes.map((n) => (n.ok ? n.text : `⚠️ ${n.text}`)).join("\n");
                return {
                    ok,
                    message: text || (ok ? "导入完成。" : "导入失败。"),
                    nodeIds: createdIds,
                    details: { notes, createdNodeIds: createdIds },
                };
            } finally {
                for (const a of importList) {
                    if (a.url) URL.revokeObjectURL(a.url);
                }
            }
        },
    },
];

