/**
 * DxfNode —— 「DXF 图纸」卡正文（面板卡）。
 *
 * 【卡形】BizPanelShell（标题栏 + 设置 / 按钮区 + 内容区 + 底部）
 *   内容区 = 矢量画布；按钮区 = 上传 DXF / 算空余
 *
 * 【手势纪律】
 *   · 卡片内**只放开「点击裁片」**（选片），滚轮/拖动/框选全部归原生画布
 *   · 点选实现见 DxfVectorCanvas（透明粗描边命中区 + 不 stopPropagation）
 *
 * 【算空余（本项目新增，源项目只写了算法没接线）】
 *   用户口径 2026-11-06：「DXF 卡中，用户选中那个轮廓，点击按钮，核对表就出现空余尺寸」。
 *   流程：选中裁片 → 点「算空余」→ 只算**这一片**（computeWasteForParts 传单片）
 *        → 结果按**裁片几何身份 pieceKey** 存进 params.business.dxf.waste
 *   为什么只算选中片、不一次全算：源项目算法对每片都要跑网格，全算会卡；而且用户口径就是「针对那片」。
 *   为什么按 pieceKey 存、不按序号：解析器升级/重导出后序号会变，几何身份不变。
 *   写回核对表：核对表节点尚未实现，先把结果存在本节点；核对表做好后按 pieceKey 取用（一行接过去）。
 *
 * 【存储口径】几何不进画布文档（照 parse-dxf.ts 头注释）：
 *   文档里只有 附件 path + rows + partIds + pieceKeys + 统计 + 空余结果；
 *   几何在打开时按 path 重解析（use-dxf-parts 带缓存）。
 */
import { useMemo, useRef, useState } from "react";

import { V } from "@/shared/scopes";
import { useBodyDoc } from "../../nodes/BodyContext";
import type { NodeBodyProps } from "../../nodes/bodyRegistry";
import { BizPanelShell } from "../panel/BizPanelShell";
import { businessOf, withBusiness } from "../types";
import { COL } from "../reviewRows";
import { getBackend } from "../../../platform/backend";
import { parseDxfBytes, sha256OfBytes } from "../dxf/parse-dxf";
import { primeDxfPartsCache, useDxfParts } from "../dxf/use-dxf-parts";
import { computeWasteForParts } from "../dxf/waste-rect.js";
import { DxfVectorCanvas } from "../dxf/DxfVectorCanvas";

/** 图标（Phosphor File）—— 卡片标题栏与创建菜单共用 */
export const DXF_ICON =
    "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 256 256\" fill=\"currentColor\"><path d=\"M213.66,82.34l-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V88A8,8,0,0,0,213.66,82.34ZM160,51.31,188.69,80H160ZM200,216H56V40h88V88a8,8,0,0,0,8,8h48V216Z\"/></svg>";

/** mm → cm 显示（保留 1 位，与尺寸串「41*46.5」同口径） */
const cm = (mm: number) => String(Math.round((mm / 10) * 10) / 10);

export function DxfNode({ node }: NodeBodyProps) {
    const doc = useBodyDoc();
    const editable = doc.editable(node.id);
    const biz = businessOf(node);
    const attachment = biz?.attachment;
    const dxf = biz?.dxf;
    const path = attachment?.path ?? "";
    const fileName = attachment?.fileName ?? "";

    const { status, parts, error } = useDxfParts(path, fileName);

    /** 被选中的裁片（本轮解析的内部序号 part.id；只用于画布高亮，不落文档） */
    const [activePartId, setActivePartId] = useState<number | null>(null);
    const [busy, setBusy] = useState<"" | "upload" | "waste">("");
    const [notice, setNotice] = useState("");
    const fileRef = useRef<HTMLInputElement | null>(null);

    const stats = dxf?.stats;
    const warnings = dxf?.warnings ?? [];
    const holeCount = stats?.holeCount ?? 0;

    /** 选中片对应的几何身份（pieceKey）—— 与 rows 一一对齐，靠 partIds 找下标 */
    const activePieceKey = useMemo(() => {
        if (activePartId == null || !dxf) return "";
        const index = dxf.partIds.indexOf(activePartId);
        return index >= 0 ? dxf.pieceKeys[index] ?? "" : "";
    }, [activePartId, dxf]);

    const wasteOfActive = activePieceKey ? dxf?.waste?.[activePieceKey] : undefined;
    const activePart = activePartId == null ? null : parts.find((p) => p.id === activePartId) ?? null;

    // ── 上传 DXF ──────────────────────────────────────────────
    const onPickFile = () => fileRef.current?.click();

    const onFile = async (file: File | undefined) => {
        if (!file || !editable) return;
        setBusy("upload");
        setNotice("");
        try {
            // ① 上传到后端附件仓库（拿 path）
            const uploaded = await getBackend().uploadAttachment(file);
            const relPath = String(uploaded?.path ?? "");
            if (!relPath) throw new Error("上传后没拿到附件路径");

            // ② 拉回字节 → 算指纹（fileKey = sha256 前 8 位，保证同一份图纸行号稳定）
            const bytes = new Uint8Array(await file.arrayBuffer());
            const sha = await sha256OfBytes(bytes);
            const fileKey = (sha || "nofile").slice(0, 8);

            // ③ 解析（照源项目：裁片 → 12 列行）
            const outcome = parseDxfBytes(bytes, file.name, fileKey);
            primeDxfPartsCache(relPath, outcome.parts);

            // ④ 写契约（params.business 是业务数据唯一命名空间）
            doc.updateNode(node.id, (cur) =>
                withBusiness(cur, {
                    role: "dxf",
                    attachment: { path: relPath, fileName: file.name, mimeType: file.type || "application/dxf" },
                    rows: outcome.rows,
                    dxf: {
                        sourceSha256: sha,
                        parserVersion: outcome.parserVersion,
                        partIds: outcome.partIds,
                        pieceKeys: outcome.pieceKeys,
                        stats: {
                            partCount: outcome.parts.length,
                            namedCount: outcome.stats.namedCount,
                            holeCount: outcome.stats.holeCount,
                        },
                        warnings: outcome.warnings,
                        // 新图纸：清掉旧的空余结果（几何身份会全变，留着没有意义）
                        waste: {},
                    },
                }),
            );
            setActivePartId(null);
            setNotice(`已解析 ${outcome.parts.length} 个裁片`);
        } catch (e) {
            setNotice(`上传失败：${e instanceof Error ? e.message : String(e)}`);
        } finally {
            setBusy("");
        }
    };

    // ── 算空余（只算选中的那一片）──────────────────────────────
    const onComputeWaste = async () => {
        if (!editable || activePartId == null || !activePieceKey || parts.length === 0) return;
        const target = parts.find((p) => p.id === activePartId);
        if (!target) return;
        setBusy("waste");
        setNotice("");
        try {
            // 单片调用：源项目算法本身是批量的，传单片即「只算这一片」
            const map = await computeWasteForParts([target]);
            const rect = map.get(target.id) ?? null;
            if (!rect) {
                setNotice(`${target.pieceName || "该裁片"} 没有达到阈值的空余（< 5cm²）`);
                return;
            }
            doc.updateNode(node.id, (cur) => {
                const data = businessOf(cur);
                if (!data?.dxf) return cur;
                return withBusiness(cur, {
                    dxf: {
                        ...data.dxf,
                        waste: {
                            ...(data.dxf.waste ?? {}),
                            [activePieceKey]: { wMm: rect.wMm, hMm: rect.hMm, xMm: rect.xMm, yMm: rect.yMm, areaCm2: rect.areaCm2 },
                        },
                    },
                });
            });
            setNotice(`空余 ${cm(rect.wMm)}*${cm(rect.hMm)} cm`);
        } catch (e) {
            setNotice(`算空余失败：${e instanceof Error ? e.message : String(e)}`);
        } finally {
            setBusy("");
        }
    };

    // ── 标题栏状态 ───────────────────────────────────────────
    const statusText = !path
        ? "未上传"
        : status === "loading"
          ? "解析中…"
          : status === "error"
            ? "解析失败"
            : status === "ready" && parts.length === 0
              ? "没找到裁片"
              : `${stats?.partCount ?? parts.length} 个裁片${holeCount ? ` · ${holeCount} 个带镂空` : ""}`;

    // ── 内容区 ───────────────────────────────────────────────
    const media = (() => {
        if (!path) {
            return (
                <div className="biz-dxf-empty" {...V}>
                    还没有图纸 · 点上方「上传 DXF」选择文件
                </div>
            );
        }
        if (status === "loading") return <div className="biz-dxf-empty" {...V}>解析中…</div>;
        if (status === "error") return <div className="biz-dxf-empty biz-dxf-empty-error" {...V}>{error || "解析失败"}</div>;
        if (status === "ready" && parts.length === 0) return <div className="biz-dxf-empty" {...V}>这份图纸里没找到闭合裁片</div>;
        return <DxfVectorCanvas parts={parts} activePartId={activePartId} onPickPart={setActivePartId} />;
    })();

    const activeLabel = activePart ? activePart.pieceName || `裁片 #${activePart.id}` : "";
    const note = notice || (activeLabel ? `${activeLabel}${wasteOfActive ? ` · 空余 ${cm(wasteOfActive.wMm)}*${cm(wasteOfActive.hMm)} cm` : ""}` : "");

    return (
        <>
            <input
                ref={fileRef}
                type="file"
                accept=".dxf,application/dxf,application/octet-stream"
                style={{ display: "none" }}
                onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = ""; // 允许重复选同一个文件
                    void onFile(file);
                }}
                {...V}
            />
            <BizPanelShell
                icon={DXF_ICON}
                title={node.title || "DXF 图纸"}
                status={statusText}
                actions={
                    <>
                        <button type="button" disabled={!editable || busy !== ""} onClick={onPickFile} {...V}>
                            <em {...V}>{busy === "upload" ? "解析中…" : path ? "重传 DXF" : "上传 DXF"}</em>
                        </button>
                        <button type="button" disabled={!editable || busy !== "" || activePartId == null} onClick={() => void onComputeWaste()} {...V}>
                            <em {...V}>{busy === "waste" ? "计算中…" : "算空余"}</em>
                        </button>
                    </>
                }
                media={media}
                note={note}
            />
            {/* 解析提示（碎渣/游离文字等），照源项目在卡底部以「；」拼接 */}
            {warnings.length ? (
                <div className="biz-dxf-warnings" onPointerDown={(e) => e.stopPropagation()} {...V}>
                    {warnings.join("；")}
                </div>
            ) : null}
        </>
    );
}

/** 供外部（核对表）取某片空余：按 pieceKey 查（不存在返回 null） */
export function wasteOfPiece(node: NodeBodyAsNode, pieceKey: string) {
    const data = businessOf(node);
    return data?.dxf?.waste?.[pieceKey] ?? null;
}

/** 便于取行的尺寸列（核对表写回时用，保持列口径唯一来源 COL） */
export function sizeColumnOf(row: { c: string[] }): string {
    return row.c[COL.size] ?? "";
}

type NodeBodyAsNode = Parameters<typeof businessOf>[0];
