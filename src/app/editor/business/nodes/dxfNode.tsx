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
import { useEffect, useMemo, useState } from "react";

import { V } from "@/shared/scopes";
import { LLM_EXTRA_ICONS } from "../../nodes/llmExtraIcons";
import { useBodyDocLite } from "../../nodes/BodyContext";
import type { NodeModel } from "../../nodes/nodeModel";
import type { NodeBodyProps } from "../../nodes/bodyRegistry";
import { pickFiles } from "../upload";
import { BizPanelShell } from "../panel/BizPanelShell";
import { businessOf, withBusiness } from "../types";
import { COL } from "../reviewRows";
import { getBackend } from "../../../platform/backend";
import { buildDxfBusiness } from "../dxf/dxf-business";
import { useDxfParts } from "../dxf/use-dxf-parts";
import { computeWasteForParts } from "../dxf/waste-rect.js";
import { DxfVectorCanvas } from "../dxf/DxfVectorCanvas";
import { partIdForRow } from "../dxf/part-link";
import { sizeWithWaste } from "../reviewRows";
import { writeRowCellFromRoot } from "../flow/commit";

/** 图标：直接引用**标的自己的**文件图标（源码 Ka，L69191「文件/其它缩略图标」），
 *  不自己手抄字符串 —— 图标是标的资产，抄一遍就成了第二份真相（改的时候会漏）。 */
export const DXF_ICON = LLM_EXTRA_ICONS.FILE_KIND;

/** mm → cm 显示（保留 1 位，与尺寸串「41*46.5」同口径） */
const cm = (mm: number) => String(Math.round((mm / 10) * 10) / 10);

export function DxfNode({ node }: NodeBodyProps) {
    const doc = useBodyDocLite();
    /* ★ 2026-11-20 判据分工：本卡全是操作（上传 DXF / 算空余）→ 用权限 canEdit，不看缩放。 */
    const editable = doc.canEdit;
    const biz = businessOf(node);
    const attachment = biz?.attachment;
    const dxf = biz?.dxf;
    const path = attachment?.path ?? "";
    const fileName = attachment?.fileName ?? "";

    // nonce = 重新解析戳：同一份图纸重新解析后 path 不变，靠它让 Hook 重读缓存
    const { status, parts, error } = useDxfParts(path, fileName, dxf?.reparsedAt ?? 0);

    /** 被选中的裁片（本轮解析的内部序号 part.id；只用于画布高亮，不落文档） */
    const [activePartId, setActivePartId] = useState<number | null>(null);

    /*
     * ★ 2026-11-25 核对表选中行 → 本卡对应裁片选中（用户需求）。
     *
     * 信号：doc.highlightedRid（画布唯一的「当前核对行」真相，核对表 onRowClick 已溯源到**真身行 rid**
     *   上报，见 reviewNode.tsx resolveTrueOwner）。图片卡亮文字框用的是同一个信号（ImageBizNode highlightBox）。
     * 认行：读**自己的行**（business.rows，真身）+ 自己的索引（business.dxf.partIds/pieceKeys），
     *   经 part-link.partIdForRow 映射到本轮解析的裁片 —— 先认几何身份 pieceKey，再退回序号；认不出 = null，不猜。
     * 时机：rid 变化、或几何重新解析完成（parts 换了）时重新认一次。
     *
     * 边界：
     *   · rid 不属于本卡（别的图纸/图片的行）→ 不动本卡当前选中（用户可能正在看这张图的另一片）
     *   · rid 清空（核对表取消选中 / 退出核对）→ 若当前选中正是由行联动来的，一并清掉；用户自己点的保留
     *   · 解析中（parts 为空）→ 等 parts 到了再认
     */
    /*
     * 认行只读**真身** business.rows（单一来源）。
     * ★ 2026-11-25 行身份已统一（docs/DXF行身份统一-设计与改动.md）：真身 rid = dxfRowIdOf(完整 sha, i)，
     *   下游原样转发，老画布由 migrateDxfRowIds 载入时改号 → 核对表上报的 rid 与这里同一套，无需换算。
     */
    const ownRows = biz?.rows;
    const linkedPartId = useMemo(() => {
        const rid = doc.highlightedRid ?? "";
        if (!rid || !dxf || parts.length === 0) return null;
        return partIdForRow({ rows: ownRows, partIds: dxf.partIds, pieceKeys: dxf.pieceKeys }, parts, rid);
    }, [doc.highlightedRid, ownRows, dxf, parts]);
    /** 当前选中是否来自行联动（决定「核对表清空」时要不要跟着清）*/
    const [linkedFromRow, setLinkedFromRow] = useState(false);
    useEffect(() => {
        if (linkedPartId != null) {
            setActivePartId(linkedPartId);
            setLinkedFromRow(true);
        } else if (!doc.highlightedRid && linkedFromRow) {
            setActivePartId(null);
            setLinkedFromRow(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [linkedPartId, doc.highlightedRid]);

    /**
     * 卡内点裁片：只改本卡选中（行为与改动前一致）。
     *
     * ⚠ 故意**不反向上报** highlightedRid：它是全画布「核对模式」的唯一真相，
     *   上报会让图片卡进入核对模式（亮框 + 放大窗）、核对表却未必选中该行 —— 用户没要求这条反向联动。
     *   需要「点裁片 → 核对表选中行」时，应由核对表订阅 highlightedRid 来做，另行设计。
     * 用户手点后，这个选中不再视为"行联动来的"，核对表清空时不会被清掉。
     */
    const onPickPart = (partId: number) => {
        setActivePartId(partId);
        setLinkedFromRow(false);
    };
    const [busy, setBusy] = useState<"" | "upload" | "waste">("");
    const [notice, setNotice] = useState("");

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
    /**
     * 选文件走 business/upload.ts 的公共口（pickFiles）——
     * 卡内不再自己写 <input type=file>：取消/失败/重入的边界只有一份实现
     * （这也是「中间节点手动上传」的统一形态：图片卡、DXF 卡、将来的用料表卡都调它）。
     */
    const onFile = async (file: File | undefined) => {
        if (!file || !editable) return;
        setBusy("upload");
        setNotice("");
        try {
            // ① 上传到后端附件仓库（拿 path）
            const uploaded = await getBackend().uploadAttachment(file);
            const relPath = String(uploaded?.path ?? "");
            if (!relPath) throw new Error("上传后没拿到附件路径");

            // ② 拉回字节 → 解析（**与「重新解析」共用 dxf-business.ts 的同一份逻辑**）
            const bytes = new Uint8Array(await file.arrayBuffer());
            const parsed = await buildDxfBusiness({ bytes, fileName: file.name, mimeType: file.type, path: relPath });

            // ③ 写契约（params.business 是业务数据唯一命名空间）
            doc.updateNode(node.id, (cur) => withBusiness(cur, { role: "dxf", ...parsed }));
            setActivePartId(null);
            setNotice(`已解析 ${parsed.dxf.stats?.partCount ?? 0} 个裁片`);
        } catch (e) {
            setNotice(`上传失败：${e instanceof Error ? e.message : String(e)}`);
        } finally {
            setBusy("");
        }
    };

    /** 点按钮 → 系统选文件 → 走 onFile（与图片卡同一个公共口） */
    const onPickFile = async () => {
        const [file] = await pickFiles(".dxf,application/dxf,application/octet-stream");
        await onFile(file);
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
            /*
             * ★ 2026-11-25 算空余 → **同一次提交**写到尺寸列（用户：「算空余后不会传到核对表尺寸里吗」）。
             *
             * 为什么原来传不过去：
             *   · 写尺寸列的 sync.ts syncWasteIntoReviews 全项目**没有调用方**（死代码；EditorStage:1437 注释还说它在跑）；
             *   · 它的认行方式是「核对表第 i 行 ↔ pieceKeys[i]」按下标对齐 —— 删行/插行/多源合表后必然错行；
             *   · 核对表派生「只认行、不覆盖内容」（derivers/review.ts ③）—— 只改真身的格子，投影不会跟着变。
             * 现在：一次 patchNodes 里同时 ① 存 waste（按 pieceKey）② 按**行身份 rid** 把尺寸列写到真身 + 全部投影
             *   （flow/commit.ts writeRowCellFromRoot）。每处按各自现值 sizeWithWaste（幂等，只替换「空」后段）。
             * 行身份：partIds 下标 → 真身 business.rows[下标].rid（2026-11-25 已统一为下游同一套）。
             * 认不出行（裁片没进 rows）→ 只存 waste、提示用户，不猜行。
             */
            const index = dxf?.partIds.indexOf(target.id) ?? -1;
            const rid = index >= 0 ? String(ownRows?.[index]?.rid ?? "") : "";
            const waste = { wMm: rect.wMm, hMm: rect.hMm, xMm: rect.xMm, yMm: rect.yMm, areaCm2: rect.areaCm2 };
            const pieceKey = activePieceKey;
            const apply = (prev: NodeModel[]): NodeModel[] => {
                const withWaste = prev.map((cur) => {
                    if (cur.id !== node.id) return cur;
                    const data = businessOf(cur);
                    if (!data?.dxf) return cur;
                    return withBusiness(cur, { dxf: { ...data.dxf, waste: { ...(data.dxf.waste ?? {}), [pieceKey]: waste } } });
                });
                return rid ? writeRowCellFromRoot(withWaste, node.id, rid, COL.size, (s) => sizeWithWaste(s, waste.wMm, waste.hMm)) : withWaste;
            };
            if (doc.patchNodes) doc.patchNodes(apply);
            else doc.updateNode(node.id, (cur) => apply([cur])[0]);
            setNotice(`空余 ${cm(rect.wMm)}*${cm(rect.hMm)} cm${rid ? " · 已写入尺寸列" : " · 该裁片不在行里，未写尺寸列"}`);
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
        return <DxfVectorCanvas parts={parts} activePartId={activePartId} onPickPart={onPickPart} />;
    })();

    const activeLabel = activePart ? activePart.pieceName || `裁片 #${activePart.id}` : "";
    const note = notice || (activeLabel ? `${activeLabel}${wasteOfActive ? ` · 空余 ${cm(wasteOfActive.wMm)}*${cm(wasteOfActive.hMm)} cm` : ""}` : "");

    return (
        <>

            <BizPanelShell
                icon={DXF_ICON}
                title={node.title || "DXF 图纸"}
                status={statusText}
                actions={
                    <>
                        <button type="button" disabled={!editable || busy !== ""} onClick={() => void onPickFile()} {...V}>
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
