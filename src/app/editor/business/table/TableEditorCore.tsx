/**
 * TableEditorCore —— 表格类业务卡共用「Excel 级表格编辑内核」（画布融合版）。
 *
 * 【2026-11-07 架构收口：内核与业务类型解耦】
 *   内核只认 TableRowSource 契约（读行/写行/角色/候选词源），
 *   核对表与用料表各提供一个实现（reviewRowSource / sheetRowSource）。
 *   内核不再 import review-rows-store、不再写死 role:"review"、不再写死候选词只学核对表。
 *
 * 【架构】四层里这层是内核层（不认识画布细节，只认识「行 + 矩形选区 + 回调」）：
 *   数据层  标准表格模型（`params.protocolParams.table` 的 rowCards）；\n *   具体读/写由传入的 TableRowSource 决定（核对表 reviewRowSource / 用料表 sheetRowSource）
 *   内核层  本文件：一个矩形模型（anchor→selEnd）统一所有选法 ——
 *           单格 / 拖选 / Shift 扩选 / 点行号选整行 / 点表头选整列 / Ctrl+A 全表；
 *           复制 / 剪切 / 粘贴 / 删除 / 填充 / 撤销 / 重做都作用在这个矩形上，
 *           不另立第二套选区类型（Excel 的选区本来就是矩形）。
 *   适配层  eventBoundary 让位表（格子/表头/全屏模态已登记）+ 本文件末尾的 IME 代理
 *   外壳层  卡片（variant=card）与全屏（variant=fullscreen）共用本组件
 *
 * 【Excel 能力清单】（2026-11-07 用户拍板「全部做，可脱离源项目」）
 *   L0 导航：方向键 / Tab / Shift+Tab / Enter（提交并下移）/ Home（Ctrl+Home 左上角）
 *   L1 编辑：打字即编 / F2 / 双击点哪光标落哪 / Enter 提交 / Esc 取消本格编辑
 *   L2 选区：单击格 / 拖选矩形 / Shift+点扩选 / 点行号选整行(Shift 连行、Ctrl 多选) /
 *            点表头选整列(Shift 连列) / Ctrl+A 全表；选区虚线残留 = 剪贴板标记
 *   L3 剪贴板：Ctrl+C 复制(TSV) / Ctrl+X 剪切(粘贴后清源区) / 表内粘贴平铺 / 跨程序 TSV 互通
 *   L4 填充柄：选区右下角小方块，竖拖/横拖填充 —— 单格=复制；数值/日期=等差·逐日序列
 *   L5 撤销栈：表内 Ctrl+Z 撤销 / Ctrl+Y 重做（与画布全局撤销互不污染：
 *            容器带 data-canvas-shortcuts-ignore + Esc 两层拦截）
 *   L6 结构：右键菜单（复制行/插入行/删除行）/ 表头拖列宽（双击复位）/
 *            行号拖行高（双击复位）—— 写入走本项目现成 intent，不开第二通道
 *   L7 智能：候选词（全画布核对表学词频）/ 材料补全（改类别/名称按字典补，护手改列）
 *
 * 【画布特殊融合三条纪律】（都有实测依据）
 *   ① 手势归属：格子上的按下由让位表豁免舞台；卡片空白区放行 = 抓手拖卡；
 *   ② Esc 两层：编辑中→退编辑；有选区→清选区（都 stopPropagation 关不掉全屏）；
 *      两层都空→放行给全屏关闭；
 *   ③ 滚轮：画布语义不动（卡片/全屏滚轮归画布缩放；全屏里内容靠表格自身滚动条）。
 *
 * 【样式】视觉基线 = 标的 .table-node-grid 既有 35 条规则（根类同名吃到）；
 *   增量只加 .review-table-* 类，颜色全走令牌。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { rowHeightOf } from "./tableMetrics";
import { createPortal } from "react-dom";

import { V } from "@/shared/scopes";
import type { NodeModel } from "../../nodes/nodeModel";
import { useBodyDoc } from "../../nodes/BodyContext";
import { columnWidth, protocolParamsOf } from "../../nodes/table/tableModel";
import { beginResizeDrag } from "../../interaction/tableResize";
import type { ReviewRow } from "../reviewRows";
import { ridOfUserRow, newUserRow } from "../../nodes/table/tableModel";
import { splitCopyOf } from "../rowParts";
import { businessOf, withBusiness } from "../types";
import { tableRowSourceOf, type TableRowSource } from "./tableRowSource";
import { resolveSelectionRect, type CellPosition, type SelectionRect } from "./selection-rect";
import { candidatesFor, enterCompletes, type Vocab } from "./vocab";
import { effectiveVocab, hydrateVocabEdits, loadCorpus, subscribeVocabEdits } from "./vocab-store";
import { fillAfterCellEdit } from "./material-rules";
import { getMaterialRules, materialRulesSync } from "./material-store";

/** 表格末尾固定留白的空行数（Excel 手感：下面永远有地方写；只影响显示，不入数据） */
const TAIL_BLANK_ROWS = 15;
/** 单行高度（px）：留白高度按行数×行高换算 */
const ROW_HEIGHT_PX = 22;
/** 数据行默认行高（px）：Excel 手感 —— 紧凑一行，不随内容自动撑高 */
/* ROW_H_DEFAULT 已移到 ./tableMetrics（BOM 表格共用同一套度量）*/
/** 行号列宽 */
const ROW_HEAD_W = 40;
/** 操作列宽 */
const ACTIONS_W = 44;

type EditState = { rid: string; col: number; value: string; caret?: number } | null;

/**
 * IME 代理 = 全页单例（2026-11-07 架构修正）：
 *   源项目每页一张表，代理随组件挂没问题；我们有 N 张核对表 + 全屏同时在场，
 *   每实例各挂一个代理 → 互相抢焦点/补焦（实测：真实点击后 anchor 被别的实例
 *   搅乱，键盘落到 0:0）。单例 + 「最后交互实例接管」解决：
 *   activeImeCtx 由格子 mousedown 认领，代理监听器只读它。
 */
type ImeCtx = {
    anchor: { row: number; col: number } | null;
    editing: EditState;
    startEditAt: ((row: number, col: number, value: string, caret?: number) => void) | null;
    handleTableKey: ((input: { key: string; code?: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; target: EventTarget | null }) => boolean) | null;
    /**
     * 把一段文本粘到当前选区（复用组件里唯一的 applyPastedText）。
     *
     * 为什么代理框需要它：点单元格后焦点会被移到隐藏的输入法代理框（input），
     * 此时 Ctrl+V 的 paste 事件落在**代理框**上（它是真 input），表格容器的 onPaste
     * 根本收不到 —— 表现为"复制单格后粘不进去；拖选多格反而能粘"（拖拽打断了 click，
     * 焦点留在表格容器）。2026-11-13 用户实测反馈。
     */
    pasteText: ((text: string) => void) | null;
};
let activeImeCtx: ImeCtx | null = null;
const PROXY_ATTR = "data-ime-proxy";
/** 剪贴板标记：矩形 + 模式（copy=虚线残留等粘贴；cut=粘贴后清源区） */
type ClipboardMark = { rect: SelectionRect; mode: "copy" | "cut" } | null;
/** 填充拖动状态：源矩形 + 预览到的目标矩形 */
type FillRects = { from: SelectionRect; preview: SelectionRect };
type FillState = FillRects | null;

export function TableEditorCore({
    node,
    source,
    variant = "card",
    rootClassName,
    onRowClick,
    onAfterCommit,
    onCommitRows,
    linkedRowIds,
}: {
    node: NodeModel;
    /**
     * ★ GB-16 P6 联动高亮：本表里「真身 = 画布高亮身份」的行（卡片层按 flow/commit.linkedRidsOf 算好传进来）。
     *   **只是视觉**（加 review-row-linked 类 + 滚到可见），不碰选区 —— 动选区会反过来上报 onRowClick 把高亮清掉。
     */
    linkedRowIds?: ReadonlySet<string>;
    /** 数据源（读行/写行/角色/候选词源）。不传则按节点类型自动选（tableRowSourceOf） */
    source?: TableRowSource;
    variant?: "card" | "fullscreen";
    rootClassName?: string;
    /** 点行回调（行号列点击）：`null` = 选中被清空（退出核对模式）*/
    onRowClick?: (rowIndex: number | null) => void;
    /**
     * 提交后回调（拿到"改之前"和"改之后"的行）。
     * 用料表用它把改动回写来源核对表；核对表不传。
     * 内核不关心回写规则 —— 只负责在**数据真的写下去之后**通知一次。
     */
    onAfterCommit?: (previous: ReviewRow[], next: ReviewRow[]) => void;
    /**
     * 提交行（方案 C）：给了它，内核**不再自己写节点**，
     * 而是把"编辑后的整表行"上报给卡片层 —— 由 flow/commit 一次性算出整张画布
     * （本节点 + 上游真身），再 setNodes 一次。
     *
     * 为什么这样：编辑一行可能同时要改"本表"和"上游真身"，
     * 分两次命令式写入会有中间不一致态，也无法纯函数断言。
     */
    onCommitRows?: (rows: ReviewRow[], patch?: Record<string, unknown>) => void;
}) {
    /** 不传就按 nodeType 选；两种表格卡走同一内核，只是数据源不同 */
    const rowSource = source ?? tableRowSourceOf(node);
    if (!rowSource) throw new Error(`表格内核：节点类型 "${node.nodeType}" 没有对应的数据源`);
    const doc = useBodyDoc();
    const editable = doc.editable(node.id);
    const readOnly = !editable;

    /** 工作视图：带 rid 的行（读法由 rowSource 决定，内核不关心存在哪） */
    const rows = useMemo(() => rowSource.rowsOf(node), [rowSource, node]);
    const columns = rowSource.columns;

    // ══════════ 写库：一切数据改动经这里（快照→落库，可撤可重做）══════════
    const commitRows = useCallback(
        (next: ReviewRow[]) => {
            if (onCommitRows) {
                // 上报：卡片层用 flow/commit 一次算完（本表 + 上游真身）后 setNodes
                onCommitRows(next);
            } else {
                doc.updateNode(node.id, (cur) => rowSource.commitRows(cur, next));
            }
            onAfterCommit?.(rows, next);
        },
        [doc, node.id, rowSource, onAfterCommit, onCommitRows, rows],
    );
    /**
     * 表内撤销/重做栈（组件内存，不写文档 —— Excel 语义：编辑栈归表格）。
     * 用 ref 不触发渲染；撤销压重做、任何新提交清空重做（与 Excel 一致）。
     */
    const historyRef = useRef<ReviewRow[][]>([]);
    const futureRef = useRef<ReviewRow[][]>([]);
    const commitWithHistory = useCallback(
        (next: ReviewRow[]) => {
            historyRef.current = [...historyRef.current.slice(-49), rows];
            futureRef.current = [];
            commitRows(next);
        },
        [commitRows, rows],
    );
    /**
     * 追加一行空行（用户口径 2026-11-10：新建的表没有上游时也要能人工编辑）。
     * 照标的 w8(t)：rows.push(columns.map(()=>""))。
     * · 号由 newUserRow 在**出生地**发（tableModel 纪律：别处不许自己拼 {rid,c}）
     * · 走 commitWithHistory → 自动进撤销栈、自动触发 onCommitRows（用料表回写核对表、
     *   连体同步都靠它），不需要额外接线
     */
    const appendEmptyRow = useCallback(() => {
        if (readOnly) return;
        const used = new Set(rows.map((r) => r.rid));
        const card = newUserRow(columns.map((c) => c.zh), used);
        commitWithHistory([...rows, { rid: card.rid, c: card.c.slice() }]);
    }, [columns, commitWithHistory, readOnly, rows]);

    const undoRows = useCallback(() => {
        const stack = historyRef.current;
        if (!stack.length) return;
        futureRef.current = [...futureRef.current, rows];
        historyRef.current = stack.slice(0, -1);
        commitRows(stack[stack.length - 1]);
    }, [commitRows, rows]);
    const redoRows = useCallback(() => {
        const stack = futureRef.current;
        if (!stack.length) return;
        historyRef.current = [...historyRef.current, rows];
        futureRef.current = stack.slice(0, -1);
        commitRows(stack[stack.length - 1]);
    }, [commitRows, rows]);

    // ══════════ 选区：一个矩形模型统一所有选法（Excel 的选区就是矩形）══════════
    const [anchor, setAnchor] = useState<CellPosition | null>(null);
    const [selEnd, setSelEnd] = useState<CellPosition | null>(null);
    const selectingRef = useRef(false);
    const downPosRef = useRef<{ x: number; y: number } | null>(null);
    const tableWrapRef = useRef<HTMLDivElement | null>(null);
    /* 联动高亮的行滚进可见区（只滚本表自己的滚动容器，不动画布；按容器的缩放比换算，画布缩放下也准）*/
    useEffect(() => {
        const wrap = tableWrapRef.current;
        if (!wrap || !linkedRowIds?.size) return;
        const tr = wrap.querySelector<HTMLElement>("tr.review-row-linked");
        if (!tr) return;
        const box = wrap.getBoundingClientRect();
        const scale = wrap.offsetHeight > 0 ? box.height / wrap.offsetHeight : 1;
        if (!(scale > 0)) return;
        const head = wrap.querySelector<HTMLElement>("thead")?.offsetHeight ?? 0;
        const r = tr.getBoundingClientRect();
        const top = (r.top - box.top) / scale;
        const bottom = (r.bottom - box.top) / scale;
        if (top < head) wrap.scrollTop += top - head;
        else if (bottom > wrap.clientHeight) wrap.scrollTop += bottom - wrap.clientHeight;
    }, [linkedRowIds]);
    /**
     * ★ 2026-11-20：填充柄重算的两个触发器（原来完全没有 —— 漂移主因②）
     *   · scrollTick：表格内部滚动 → 柄要跟着单元格走
     *   · sizeTick  ：容器/窗口尺寸变化（拖列宽、拖行高、resize）→ 柄位置要重算
     * 用递增数字而不是直接读 scrollTop：React 需要"值变了"才知道要重算。
     */
    const [scrollTick, setScrollTick] = useState(0);
    const [sizeTick, setSizeTick] = useState(0);
    /** 上一次算出的柄位置：该单元格滚出视口时沿用，避免柄闪没（漂移根因③）*/
    const lastHandlePosRef = useRef<{ x: number; y: number } | null>(null);
    /** 鼠标是否靠近选区右下角（用户定乙：悬停才显填充柄）*/
    const [nearFillCorner, setNearFillCorner] = useState(false);
    /** 拖选松手 350ms 内不响应双击（防浏览器把拖选尾判成 dblclick —— 源项目实测坑，保留） */
    const suppressDblRef = useRef(0);

    /**
     * ★ 2026-11-20：容器尺寸变化（拖列宽/行高、窗口 resize、进全屏）→ 填充柄重算。
     *   原来没有任何监听，尺寸一变柄就停在旧位置（漂移主因②）。
     *   用 ResizeObserver 而不是 window.resize：拖列宽不会触发 window.resize。
     */
    useEffect(() => {
        const wrap = tableWrapRef.current;
        if (!wrap || typeof ResizeObserver === "undefined") return;
        const ro = new ResizeObserver(() => setSizeTick((n) => n + 1));
        ro.observe(wrap);
        return () => ro.disconnect();
    }, []);

    useEffect(() => {
        const stop = (event: MouseEvent) => {
            const down = downPosRef.current;
            const moved = down ? Math.abs(event.clientX - down.x) + Math.abs(event.clientY - down.y) > 5 : false;
            if (selectingRef.current && moved) suppressDblRef.current = Date.now() + 350;
            selectingRef.current = false;
            downPosRef.current = null;
        };
        window.addEventListener("mouseup", stop);
        return () => window.removeEventListener("mouseup", stop);
    }, []);

    const selRect = useMemo(() => resolveSelectionRect(anchor, selEnd, null), [anchor, selEnd]);

    /** 统一入口：设矩形选区（行列范围自动夹到数据区内） */
    const setRect = useCallback(
        (r1: number, c1: number, r2: number, c2: number) => {
            const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));
            setAnchor({ row: clamp(r1, rows.length - 1), col: clamp(c1, columns.length - 1) });
            setSelEnd({ row: clamp(r2, rows.length - 1), col: clamp(c2, columns.length - 1) });
        },
        [columns.length, rows.length],
    );
    const clearSelection = useCallback(() => {
        setAnchor(null);
        setSelEnd(null);
    }, []);

    /** 矩形是否含某格（选区/剪贴板/填充预览共用） */
    const inRect = (rect: SelectionRect | null, row: number, col: number) =>
        !!rect && row >= rect.r1 && row <= rect.r2 && col >= rect.c1 && col <= rect.c2;

    // ══════════ 剪贴板（浏览器 clipboard 只放文本；矩形模式存组件内存）══════════
    const [clipboard, setClipboard] = useState<ClipboardMark>(null);
    const clipboardRef = useRef<ClipboardMark>(null);
    clipboardRef.current = clipboard;

    const rectToTsv = useCallback(
        (rect: SelectionRect) => {
            const lines: string[] = [];
            for (let r = rect.r1; r <= rect.r2; r += 1) {
                const row = rows[r];
                if (!row) continue;
                const cells: string[] = [];
                for (let c = rect.c1; c <= rect.c2; c += 1) cells.push(row.c[c] ?? "");
                lines.push(cells.join("\t"));
            }
            return lines.join("\n");
        },
        [rows],
    );
    const copySelection = useCallback(
        (mode: "copy" | "cut") => {
            if (!selRect) return;
            void navigator.clipboard?.writeText(rectToTsv(selRect)).catch(() => undefined);
            setClipboard({ rect: selRect, mode });
        },
        [rectToTsv, selRect],
    );

    /** 粘贴（Excel 口径：TSV 按选区左上铺；内容小循环铺满、内容大按内容铺；不足补行=出生地发号） */
    const applyPastedText = useCallback(
        (text: string) => {
            if (!selRect) return;
            const lines = String(text).replace(/\r\n/g, "\n").split("\n");
            while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
            if (!lines.length) return;
            const grid = lines.map((line) => line.split("\t"));
            const pasteRows = grid.length;
            const pasteCols = Math.max(...grid.map((cells) => cells.length), 1);
            const selRowsN = selRect.r2 - selRect.r1 + 1;
            const selColsN = selRect.c2 - selRect.c1 + 1;
            const fillRows = Math.max(selRowsN, pasteRows);
            const fillCols = Math.max(selColsN, pasteCols);
            const nextRows = [...rows];
            const usedRids = new Set(nextRows.map((r) => r.rid));
            for (let rowOffset = 0; rowOffset < fillRows; rowOffset += 1) {
                const targetIndex = selRect.r1 + rowOffset;
                while (nextRows.length <= targetIndex) {
                    const rid = ridOfUserRow(usedRids);
                    usedRids.add(rid);
                    nextRows.push({ rid, c: new Array<string>(columns.length).fill("") });
                }
                const target = nextRows[targetIndex];
                const c = [...target.c];
                while (c.length < columns.length) c.push("");
                const sourceRow = grid[rowOffset % pasteRows];
                for (let colOffset = 0; colOffset < fillCols; colOffset += 1) {
                    const col = selRect.c1 + colOffset;
                    if (col < 0 || col >= columns.length) continue;
                    c[col] = sourceRow[colOffset % pasteCols] ?? "";
                }
                nextRows[targetIndex] = { ...target, c, edited: true };
            }
            /** 剪切模式：源矩形清空 */
            const mark = clipboardRef.current;
            if (mark?.mode === "cut") {
                for (let r = mark.rect.r1; r <= mark.rect.r2; r += 1) {
                    const row = nextRows[r];
                    if (!row) continue;
                    if (inRect(selRect, r, 0) && r >= selRect.r1 && r <= selRect.r2) continue; // 与目标重叠的行已被覆盖，不再清
                    const c = [...row.c];
                    for (let col = mark.rect.c1; col <= mark.rect.c2; col += 1) if (col < c.length) c[col] = "";
                    nextRows[r] = { ...row, c };
                }
                setClipboard(null);
            }
            commitWithHistory(nextRows);
        },
        [columns.length, commitWithHistory, rows, selRect],
    );

    /** 清空选区内容（Delete） */
    const clearSelectionContent = useCallback(() => {
        if (!selRect) return;
        const nextRows = rows.map((row, rowIndex) => {
            if (rowIndex < selRect.r1 || rowIndex > selRect.r2) return row;
            const c = [...row.c];
            while (c.length < columns.length) c.push("");
            for (let col = selRect.c1; col <= selRect.c2; col += 1) c[col] = "";
            return { ...row, c };
        });
        commitWithHistory(nextRows);
    }, [columns.length, commitWithHistory, rows, selRect]);

    // ══════════ 行多选（右键菜单的批量目标：行级语义与矩形并存不冲突）══════════
    const [selectedRows, setSelectedRows] = useState<Set<string>>(() => new Set());
    const rowShiftRef = useRef<string | null>(null);
    /**
     * onRowClick 放进 ref：effect 里只用它、不把它当依赖 ——
     * 否则父组件每次渲染换个新函数，effect 就重跑、重复上报。
     */
    const onRowClickRef = useRef(onRowClick);
    onRowClickRef.current = onRowClick;

    /**
     * ★ 2026-11-21 **行选中 → 上报画布**（用户定甲：highlightedRid 为唯一真相）。
     *
     * ══════════ 为什么用 effect 而不是在 setSelectedRows 里顺手上报 ══════════
     *   `setSelectedRows` 有 **6 处**调用（行号点选 / Ctrl 多选 / Shift 扩选 /
     *   右键选行 / 删行后清空 / 关菜单清空）。若逐处补上报，必然漏一处 ——
     *   漏掉的那条路就是「表格里没选中了、画布还以为在核对」。
     *
     *   但也不能在 setState 的 updater 里调 onRowClick：
     *   React 的 updater 必须是纯函数，开发模式下会**调用两次**，
     *   副作用会重复执行（上报两次 / StrictMode 下行为不可预期）。
     *
     *   所以正确做法是：**状态收敛到一处，副作用用 effect 观察它**。
     *   这样 6 个写入口一个都不用改，且上报只发生在状态真的变化之后。
     *
     * ══════════ 上报规则 ══════════
     *   · 恰好选中 1 行 → 上报该行（进入/保持核对模式）
     *   · 选中 0 行     → 上报 null（**退出核对模式**）
     *   · 选中多行      → 上报 null（多选是为了批量删除/复制，看哪一行没有唯一答案；
     *                     硬挑一行会误导 —— 用户此前抱怨过放大窗位置不准就误导）
     */
    useEffect(() => {
        const only = selectedRows.size === 1 ? [...selectedRows][0] : null;
        const idx = only ? rows.findIndex((r) => r.rid === only) : -1;
        onRowClickRef.current?.(idx >= 0 ? idx : null);
        /* rows 变化不算"选中变化"换人：用 rid 判定更稳，避免每次行内容提交都重报 */
    }, [selectedRows, rows]);

    // ══════════ 编辑态 ══════════
    const [editing, setEditing] = useState<EditState>(null);
    const editInputRef = useRef<HTMLInputElement | null>(null);
    /**
     * 双击落点（caret）只**应用一次**：输入框每次挂载时把光标设到双击处，
     * 但不能每次渲染都设（那会把用户正在移动的光标拽回去）。
     * 进编辑/退出编辑时重置（见 editing 变化处）。
     */
    const caretAppliedRef = useRef(false);
    const editingRef = useRef<EditState>(null);
    editingRef.current = editing;
    /** 光标定位只在切格时做一次（value 进依赖会每帧重置光标 —— 源项目实测坑，保留） */
    useEffect(() => {
        const element = editInputRef.current;
        const current = editingRef.current;
        if (!element || !current) return;
        const caret = current.caret;
        const offset = caret === undefined || caret < 0 ? element.value.length : Math.min(caret, element.value.length);
        element.setSelectionRange(offset, offset);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [editing?.rid, editing?.col]);

    const caretOffsetFromPoint = useCallback((clientX: number, clientY: number) => {
        const doc2 = document as Document & {
            caretRangeFromPoint?: (x: number, y: number) => Range | null;
            caretPositionFromPoint?: (x: number, y: number) => { offset: number } | null;
        };
        try {
            const range = doc2.caretRangeFromPoint?.(clientX, clientY);
            if (range) return range.startOffset;
            const position = doc2.caretPositionFromPoint?.(clientX, clientY);
            return position ? position.offset : -1;
        } catch {
            return -1;
        }
    }, []);

    // ══════════ 候选词（语料 = 跨画布已保存的行；语料没到先退回本画布实时行）══════════
    // 取数与覆盖只在 vocab-store.ts，规则只在 vocab.ts —— 这里只负责"什么时候重算"。
    const [vocab, setVocab] = useState<Vocab>(() => new Map());
    useEffect(() => {
        /**
         * ⚠ 依赖只写 `rows`（内容是"当前表的行"），**不能写 doc / node / rowSource**：
         *   doc 是上下文对象，表格每次重渲染都可能是新引用 → effect 反复重建 →
         *   异步（hydrate + loadCorpus）回来时 `alive` 已被下一轮的 cleanup 置 false
         *   → setVocab 被丢弃 → 永远停在"只有本画布实时行"那一档，
         *   表现为「跨画布语料不生效 / 词汇表里有词但打字没有候选」（2026-11-13 用户反馈）。
         *   改成只在行数据变化时重算；语料与覆盖是模块级缓存，跨挂载复用。
         */
        const localGroups = doc
            .allNodes()
            .filter((n) => rowSource.isVocabSource(n))
            .map((n) => rowSource.rowsOf(n).map((r) => r.c));
        const recompute = () => setVocab(effectiveVocab(localGroups));
        /* ① 立刻用本地行顶上：不等网络也能有候选（后端慢/未登录时不至于什么都没有）*/
        recompute();
        /* ② 语料与覆盖到位后再换成"全量口径"（跨画布 + 人工屏蔽/新增生效）*/
        let cancelled = false;
        void (async () => {
            await hydrateVocabEdits();
            await loadCorpus();
            if (!cancelled) recompute();
        })();
        /* ③ 词汇表面板改了覆盖 → 已挂载的表格立刻重算（"改了没反应"那类坑）*/
        const unsubscribe = subscribeVocabEdits(() => {
            if (!cancelled) recompute();
        });
        return () => {
            cancelled = true;
            unsubscribe();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 见上方说明：doc/node/rowSource 不进依赖
    }, [rows]);
    const [suggestIndex, setSuggestIndex] = useState(-1);

    // ══════════ 材料字典（首次挂载取一次；模块缓存多处共用）══════════
    useEffect(() => {
        if (materialRulesSync() === null) void getMaterialRules();
    }, []);

    /**
     * 提交编辑（材料补全 + 手改列保护）。
     *
     * ★ 2026-11-20：手改列标记**写在行上**（`row.touched`），不再写节点级
     *   `business.touchedColumns`（按 rid 索引的旁路表 —— 删表重建/复制行换 rid
     *   后会与行失联，导致手改被材料补全重新覆盖）。
     *   写在行上后，提交走 commitTableRows 时整行浅拷贝会把它带到真身，天然不漂移。
     */
    const commitCell = useCallback(
        (overrideValue?: string) => {
            if (!editing) return;
            const rules = materialRulesSync() ?? [];
            const typed = typeof overrideValue === "string" ? overrideValue : editing.value;
            const nextRows = rows.map((row) => {
                if (row.rid !== editing.rid) return row;
                const c = [...row.c];
                while (c.length < columns.length) c.push("");
                c[editing.col] = typed;
                /* 手改列 = 原有的 ∪ 这次改的（与行同住）*/
                const touched = Array.from(new Set([...(row.touched ?? []), editing.col]));
                return fillAfterCellEdit({ ...row, c, touched }, editing.col, rules, touched) as ReviewRow;
            });
            /** 编辑提交也进撤销栈（Excel：改一格撤得回一格 —— 与粘贴/填充同纪律） */
            historyRef.current = [...historyRef.current.slice(-49), rows];
            futureRef.current = [];
            if (onCommitRows) {
                // 上报（同 commitRows 的口径）：一次算出整张画布
                onCommitRows(nextRows);
            } else {
                doc.updateNode(node.id, (cur) => rowSource.commitRows(cur, nextRows));
            }
            onAfterCommit?.(rows, nextRows);
            setEditing(null);
        },
        [columns.length, doc, editing, node.id, rows, rowSource, onAfterCommit, onCommitRows],
    );

    const startEditAt = useCallback(
        (rowIndex: number, colIndex: number, initialValue: string, caret?: number) => {
            if (readOnly) return;
            const row = rows[rowIndex];
            if (!row) return; // 末尾留白不是数据行
            /* 每次开始编辑都允许重新应用一次双击落点（否则第二次进编辑光标不会被设）*/
            caretAppliedRef.current = false;
            setEditing({ rid: row.rid, col: colIndex, value: initialValue, caret });
        },
        [readOnly, rows],
    );

    const focusTable = useCallback(() => {
        tableWrapRef.current?.focus();
    }, []);

    const moveSelection = useCallback(
        (rowDelta: number, colDelta: number) => {
            const current = anchor ?? { row: 0, col: 0 };
            const row = Math.min(Math.max(0, rows.length - 1), Math.max(0, current.row + rowDelta));
            const col = Math.min(columns.length - 1, Math.max(0, current.col + colDelta));
            if (rowDelta === 0 && colDelta === 0) {
                setRect(row, col, row, col);
            } else if (rowDelta !== 0 && colDelta !== 0) {
                setRect(current.row, col, row, col);
            } else {
                setAnchor({ row, col });
                setSelEnd({ row, col });
            }
            focusTable();
        },
        [anchor, columns.length, focusTable, rows.length, setRect],
    );

    const commitAndMove = useCallback(
        (rowDelta: number, colDelta: number) => {
            const current = editing;
            commitCell();
            if (!current) return;
            const rowIndex = rows.findIndex((row) => row.rid === current.rid);
            if (rowIndex < 0) return;
            const row = Math.min(Math.max(0, rows.length - 1), Math.max(0, rowIndex + rowDelta));
            const col = Math.min(columns.length - 1, Math.max(0, current.col + colDelta));
            setAnchor({ row, col });
            setSelEnd({ row, col });
            focusTable();
        },
        [columns.length, commitCell, editing, focusTable, rows],
    );

    /**
     * 键盘填充（Excel Ctrl+D 向下 / Ctrl+R 向右）：
     * 选区内以**首行/首列为源**铺满其余；单行/单列选区无对象 = 不响应。
     */
    const fillSelectionByCopy = useCallback(
        (axis: "down" | "right") => {
            if (!selRect) return;
            const { r1, r2, c1, c2 } = selRect;
            if (axis === "down" && r2 <= r1) return;
            if (axis === "right" && c2 <= c1) return;
            const nextRows = rows.map((row) => ({ ...row, c: [...row.c] }));
            let touched = false;
            for (let r = r1; r <= r2; r += 1) {
                const row = nextRows[r];
                if (!row) continue;
                for (let c = c1; c <= c2; c += 1) {
                    const src = axis === "down" ? nextRows[r1]?.c[c] : nextRows[r]?.c[c1];
                    if (src === undefined) continue;
                    if (axis === "down" ? r === r1 : c === c1) continue;
                    row.c[c] = src;
                    touched = true;
                }
            }
            if (touched) commitWithHistory(nextRows);
        },
        [commitWithHistory, rows, selRect],
    );

    // ══════════ 键盘唯一实现（表格容器与输入法代理共用）══════════
    const handleTableKey = useCallback(
        (input: { key: string; code?: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; target: EventTarget | null }): boolean => {
            if (readOnly) return false;
            const target = input.target as HTMLElement | null;
            /**
             * 什么时候把按键**让给浏览器原生**（Excel 口径，2026-11-07 修正）：
             *   · 只有「**正在编辑某格**」且焦点在该编辑框里 → 让给浏览器
             *     （此时 Ctrl+C 复制的是输入框里选中的文字，正是 Excel 行为）；
             *   · 只是"选中了格子"（没有编辑光标）→ **表格快捷键照常生效**，
             *     否则 Ctrl+C 永远复制不到选区（曾经的 bug：全屏单击进编辑后，
             *     焦点留在 input，表格复制/粘贴/方向键全部失效）。
             *
             * ★ 判据用内核**自持状态 editingRef**，不再用 DOM 猜"焦点是不是 input"：
             *   状态是自己有的唯一真相，DOM 上出现 input 的原因有很多（输入法代理、候选词层…），
             *   拿它反推业务状态必然误判。
             *   data-ime-proxy 是输入法代理的隐藏输入框，它不是"正在编辑"，必须排除。
             */
            const editableEl = target?.closest?.("input,textarea,[contenteditable='true']");
            const isImeProxy = editableEl?.hasAttribute("data-ime-proxy") ?? false;
            if (editableEl && !isImeProxy) {
                // 只有真的在编辑这一格才让路；否则继续走表格快捷键
                if (editingRef.current) return false;
            }
            const mod = input.ctrlKey || input.metaKey;
            const key = input.key.toLowerCase();
            // 撤销 / 重做（表内栈；Esc 见下两层）
            if (mod && key === "z") {
                if (input.shiftKey) redoRows();
                else undoRows();
                return true;
            }
            if (mod && key === "y") {
                redoRows();
                return true;
            }
            // 复制 / 剪切
            if (mod && key === "c") {
                copySelection("copy");
                return true;
            }
            if (mod && key === "x") {
                copySelection("cut");
                return true;
            }
            // 全选（Excel：Ctrl+A 第一次选数据区）
            if (mod && key === "a") {
                if (rows.length) setRect(0, 0, rows.length - 1, columns.length - 1);
                return true;
            }
            // 键盘填充（Excel Ctrl+D 向下 / Ctrl+R 向右）：不依赖鼠标点中 6px 小方块，
            // 手柄按不动时的等价出口
            if (mod && (key === "d" || key === "r")) {
                fillSelectionByCopy(key === "d" ? "down" : "right");
                return true;
            }
            // Home / Ctrl+Home
            if (input.key === "Home") {
                if (!anchor) return false;
                if (mod) setAnchor({ row: 0, col: 0 }), setSelEnd({ row: 0, col: 0 });
                else setRect(anchor.row, 0, anchor.row, 0);
                return true;
            }
            if (input.key === "Delete" || input.key === "Backspace") {
                clearSelectionContent();
                return true;
            }
            if (input.key === "Escape") {
                // Esc 三层：编辑中→退本格编辑；有选区→清选区；有选中行→清选中行（退出核对）
                if (editingRef.current) {
                    setEditing(null);
                    return true;
                }
                if (anchor) {
                    clearSelection();
                    /*
                     * ★ 2026-11-21 清选区**连带清行选中**（用户定：取消路径 B）。
                     *
                     * 为什么两个一起清：矩形选区与行选中是同一件事的两级粒度
                     *   （表格注释："行级语义与矩形并存"）。Esc 的语义是"退出当前选择状态"，
                     *   只清矩形、留着行选中 = 画布仍以为在核对（放大窗还挂着）——
                     *   那正是用户问的"取消选中后是不是就退出核对模式"要修的错位。
                     *
                     * 清空后 selectedRows 的 effect 会观察到 0 行 → 上报 null → 退出核对模式。
                     */
                    if (selectedRows.size) setSelectedRows(new Set());
                    return true;
                }
                /* 没有矩形但仍有行选中（右键选行过）→ 也要能 Esc 退出 */
                if (selectedRows.size) {
                    setSelectedRows(new Set());
                    return true;
                }
                return false; // 三层都空 → 放行（全屏可关）
            }
            if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(input.key)) {
                moveSelection(input.key === "ArrowUp" ? -1 : input.key === "ArrowDown" ? 1 : 0, input.key === "ArrowLeft" ? -1 : input.key === "ArrowRight" ? 1 : 0);
                return true;
            }
            if (input.key === "Tab") {
                moveSelection(0, input.shiftKey ? -1 : 1);
                return true;
            }
            if (input.key === "Enter") {
                const position = anchor ?? { row: 0, col: 0 };
                startEditAt(position.row, position.col, String(rows[position.row]?.c[position.col] ?? ""));
                return true;
            }
            if (input.key === "F2") {
                const position = anchor ?? { row: 0, col: 0 };
                startEditAt(position.row, position.col, String(rows[position.row]?.c[position.col] ?? ""));
                return true;
            }
            // 打字即编（替换原值；中文走输入法代理）
            if (!mod && !input.altKey && input.key.length === 1) {
                const position = anchor ?? { row: 0, col: 0 };
                if (!rows[position.row]) return false;
                startEditAt(position.row, position.col, input.key);
                return true;
            }
            return false;
        },
        [anchor, clearSelection, clearSelectionContent, columns.length, copySelection, fillSelectionByCopy, moveSelection, readOnly, redoRows, rows, setRect, startEditAt, undoRows],
    );

    // ══════════ 输入法代理（body 挂隐藏 input，只接管 td 上的点击 —— 源项目整块保留）══════════
    const imePendingRef = useRef<CellPosition | null>(null);
    const imeCtxRef = useRef<ImeCtx>({ anchor: null, editing: null, startEditAt: null, handleTableKey: null, pasteText: null });
    useEffect(() => {
        /**
         * 稳定对象只刷字段：activeImeCtx 认领的是这个**引用**（单例代理读它），
         * 若每次 render 换对象，认领到的会是过期快照（stale rows 写错行）。
         */
        imeCtxRef.current.anchor = anchor;
        imeCtxRef.current.editing = editing;
        imeCtxRef.current.startEditAt = startEditAt;
        imeCtxRef.current.handleTableKey = handleTableKey;
        /* 代理框收到粘贴时，转交给表格唯一的粘贴入口（见 ImeCtx.pasteText 的说明）*/
        imeCtxRef.current.pasteText = applyPastedText;
    });
    /** 卸载时若活跃上下文是自己 → 释放（代理单例留给其他表） */
    useEffect(
        () => () => {
            if (activeImeCtx === imeCtxRef.current) activeImeCtx = null;
        },
        [],
    );

    useEffect(() => {
        /**
         * 单例代理：全页只有一个隐藏 input（2026-11-07 架构修正 —— 源项目每页
         * 一张表没这个问题；我们 N 张表各挂一个代理互相抢焦点，实测键盘落错格）。
         * 第一个挂载的表创建并持有监听器；监听器只读 activeImeCtx
         * （最后与某表交互 = 该表接管键盘与上屏）。
         */
        if (document.querySelector(`input[${PROXY_ATTR}="review"]`)) return;
        const element = document.createElement("input");
        element.type = "text";
        element.autocomplete = "off";
        element.setAttribute(PROXY_ATTR, "review");
        element.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;border:0;padding:0;margin:0;z-index:9999;";
        const onCompositionStart = () => {
            imePendingRef.current = activeImeCtx?.anchor ?? null;
        };
        const onCompositionEnd = (event: Event) => {
            const text = String((event as CompositionEvent).data || "");
            try {
                element.value = "";
            } catch {
                /* 忽略 */
            }
            const pending = imePendingRef.current;
            imePendingRef.current = null;
            if (!text) return;
            const target = pending ?? activeImeCtx?.anchor;
            if (!target) return;
            activeImeCtx?.startEditAt?.(target.row, target.col, text);
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (activeImeCtx?.handleTableKey?.(event)) {
                event.preventDefault();
                // ★ 代理挂在 body（不在 ignore 容器内）：处理过的键必须截断，
                //   否则 Esc 会冒到全屏面板的 document 监听把面板关掉（实测）。
                event.stopPropagation();
            }
        };
        /**
         * 粘贴兜底：点单元格后焦点在代理框（真 input），Ctrl+V 的 paste 会落在这里。
         * 不接的话内容会粘进这个看不见的 1px 输入框，表格什么都不会发生 ——
         * 表现为"复制单格粘不进去，拖选多格反而能粘"（2026-11-13 用户反馈）。
         * 这里把文本转交给表格唯一的粘贴入口 applyPastedText，并阻止粘进隐藏框。
         */
        const onPaste = (event: ClipboardEvent) => {
            const text = event.clipboardData?.getData("text/plain") ?? "";
            if (!text) return;
            const ctx = activeImeCtx;
            /* 正在编辑某格时让浏览器原生处理（Excel 口径：粘进编辑框）；
               那种情况下焦点在编辑框上，代理框本来也收不到 paste，这里只是显式说明 */
            if (!ctx || ctx.editing || !ctx.pasteText) return;
            event.preventDefault();
            try {
                element.value = "";
            } catch {
                /* 忽略 */
            }
            ctx.pasteText(text);
        };
        element.addEventListener("compositionstart", onCompositionStart);
        element.addEventListener("compositionend", onCompositionEnd);
        element.addEventListener("keydown", onKeyDown);
        element.addEventListener("paste", onPaste);
        document.body.appendChild(element);
        const onDocClick = (event: MouseEvent) => {
            const target = event.target as HTMLElement | null;
            if (!target || typeof target.closest !== "function") return;
            if (target.closest("input,textarea,select,[contenteditable='true']")) return;
            const cell = target.closest("td");
            if (!cell) return;
            const ctx = activeImeCtx;
            if (!ctx || ctx.editing || !ctx.anchor) return;
            if (document.activeElement === element) return;
            const rect = cell.getBoundingClientRect();
            element.style.left = `${Math.round(rect.left)}px`;
            element.style.top = `${Math.round(rect.bottom - 2)}px`;
            try {
                element.focus({ preventScroll: true });
            } catch {
                /* 忽略 */
            }
        };
        document.addEventListener("click", onDocClick, false);
        // 单例常驻：卸载只释放在认领逻辑处处理（见 imeCtxRef 卸载 effect）
    }, []);

    useEffect(() => {
        // 焦点常驻补回：只给活跃实例补（多表互不抢），且焦点彻底丢了才补
        if (activeImeCtx !== imeCtxRef.current) return;
        const ctx = imeCtxRef.current;
        if (ctx.editing || !ctx.anchor) return;
        const proxy = document.querySelector(`input[${PROXY_ATTR}="review"]`) as HTMLInputElement | null;
        if (!proxy || document.activeElement === proxy) return;
        const active = document.activeElement;
        if (active && active !== document.body) return;
        try {
            proxy.focus({ preventScroll: true });
        } catch {
            /* 忽略 */
        }
    });

    // ══════════ 填充柄（L4）：选区右下角小方块；竖/横拖=复制或序列 ══════════
    const [fill, setFill] = useState<FillState>(null);
    const fillRef = useRef<FillState>(null);
    fillRef.current = fill;

    /** 数值 / 日期识别（序列用；认不出就退化成复制） */
    const parseNum = (s: string): number | null => {
        const t = s.trim();
        if (!t) return null;
        const n = Number(t);
        return Number.isFinite(n) ? n : null;
    };
    const DATE_RE = /^(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})日?$/;
    const parseDate = (s: string): number | null => {
        const m = DATE_RE.exec(s.trim());
        if (!m) return null;
        const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        return Number.isNaN(d.getTime()) ? null : d.getTime();
    };
    const fmtDate = (ms: number): string => {
        const d = new Date(ms);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };

    /** 从源矩形算每个目标格的填充值（列=竖向；行=横向；取主导方向） */
    const fillValueAt = useCallback(
        (src: SelectionRect, row: number, col: number): string | null => {
            const srcRowN = src.r2 - src.r1 + 1;
            const srcColN = src.c2 - src.c1 + 1;
            // 竖向为主 vs 横向为主：目标在源矩形外沿哪条边出去就走哪条填充轴
            const vertical = !(row >= src.r1 && row <= src.r2) && (col >= src.c1 && col <= src.c2 || srcRowN >= srcColN);
            if (!vertical) {
                // 横向填充
                const baseCol = col > src.c2 ? src.c2 : src.c1;
                const step = col - baseCol;
                if (srcColN === 1) {
                    const base = rows[src.r1]?.c[baseCol] ?? "";
                    const d0 = parseDate(base);
                    if (d0 !== null) return fmtDate(d0 + 86400000 * step);
                    return base;
                }
                const a = parseNum(rows[src.r1]?.c[src.c2 - 1] ?? "");
                const b = parseNum(rows[src.r1]?.c[src.c2] ?? "");
                if (a !== null && b !== null) return String(Math.round((b + (b - a) * step) * 1e6) / 1e6);
                const da = parseDate(rows[src.r1]?.c[src.c2 - 1] ?? "");
                const db = parseDate(rows[src.r1]?.c[src.c2] ?? "");
                if (da !== null && db !== null) return fmtDate(db + (db - da) * step);
                return rows[src.r1]?.c[src.c1 + (step % srcColN)] ?? "";
            }
            // 竖向填充
            const baseRow = row > src.r2 ? src.r2 : src.r1;
            const step = row - baseRow;
            if (srcRowN === 1) {
                const base = rows[baseRow]?.c[col] ?? "";
                // Excel：单格日期下拉=逐日；单格数字/文本=复制
                const d0 = parseDate(base);
                if (d0 !== null) return fmtDate(d0 + 86400000 * step);
                return base;
            }
            const a = parseNum(rows[src.r2 - 1]?.c[col] ?? "");
            const b = parseNum(rows[src.r2]?.c[col] ?? "");
            if (a !== null && b !== null) return String(Math.round((b + (b - a) * step) * 1e6) / 1e6);
            const da = parseDate(rows[src.r2 - 1]?.c[col] ?? "");
            const db = parseDate(rows[src.r2]?.c[col] ?? "");
            if (da !== null && db !== null) return fmtDate(db + (db - da) * step);
            return rows[src.r1 + (step % srcRowN)]?.c[col] ?? "";
        },
        [rows],
    );

    const applyFill = useCallback(
        (state: FillRects) => {
            const { from, preview } = state;
            const nextRows = [...rows];
            const usedRids = new Set(nextRows.map((r) => r.rid));
            const r1 = Math.min(from.r1, preview.r1);
            const r2 = Math.max(from.r2, preview.r2);
            const c1 = Math.min(from.c1, preview.c1);
            const c2 = Math.max(from.c2, preview.c2);
            for (let r = r1; r <= r2; r += 1) {
                while (nextRows.length <= r) {
                    const rid = ridOfUserRow(usedRids);
                    usedRids.add(rid);
                    nextRows.push({ rid, c: new Array<string>(columns.length).fill("") });
                }
                const row = nextRows[r];
                const c = [...row.c];
                while (c.length < columns.length) c.push("");
                for (let col = c1; col <= c2; col += 1) {
                    if (inRect(from, r, col)) continue;
                    const v = fillValueAt(from, r, col);
                    if (v !== null) c[col] = v;
                }
                nextRows[r] = { ...row, c };
            }
            commitWithHistory(nextRows);
            setRect(preview.r1, preview.c1, preview.r2, preview.c2);
        },
        [columns.length, commitWithHistory, fillValueAt, rows, setRect],
    );

    /** 填充柄拖动：window 级 mousemove 命中格 → 更新预览（夹在表格网格内） */
    const startFillDrag = useCallback(
        (event: React.MouseEvent) => {
            if (readOnly || !selRect) return;
            event.preventDefault();
            event.stopPropagation();
            setFill({ from: selRect, preview: selRect });
            /** 拖动期间让柄不吃指针：鼠标始终压在柄上，elementFromPoint 命中柄 = 找不到格子（实测） */
            (event.currentTarget as HTMLElement).style.pointerEvents = "none";
            const hitCell = (x: number, y: number): CellPosition | null => {
                const wrap = tableWrapRef.current;
                if (!wrap) return null;
                const el = document.elementFromPoint(x, y)?.closest("td[data-cell]");
                if (el && wrap.contains(el)) {
                    const [r, c] = (el as HTMLElement).getAttribute("data-cell")!.split(":").map(Number);
                    return { row: r, col: c };
                }
                /**
                 * 拖到表格下方留白：Excel 允许拖出表尾扩新行 —— 用最后一行的
                 * 底边 + 行高外推行号（列取鼠标所在列；出界列不扩）。
                 * 上限 200 行：防手抖拖出几千行的灾难。
                 */
                const lastCell = wrap.querySelector(`td[data-cell="${rows.length - 1}:0"]`);
                if (!lastCell) return null;
                const lr = lastCell.getBoundingClientRect();
                if (y <= lr.bottom) return null;
                if (x < lr.left || x > wrap.getBoundingClientRect().right) return null;
                const colEl = (document.elementFromPoint(x, lr.top + lr.height / 2) ?? null)?.closest?.("td[data-cell]");
                const col = colEl ? Number((colEl as HTMLElement).getAttribute("data-cell")!.split(":")[1]) : -1;
                if (col < 0) return null;
                // 用**真实行高**换算（列宽/行高可能被拖过，不能用常量 22 猜）
                const step = Math.max(1, Math.floor((y - lr.bottom) / lr.height) + 1);
                return { row: Math.min(rows.length - 1 + step, rows.length - 1 + 200), col };
            };
            const onMove = (e: MouseEvent) => {
                const hit = hitCell(e.clientX, e.clientY);
                if (!hit) return;
                const cur = fillRef.current;
                if (!cur) return;
                const from = cur.from;
                /**
                 * 轴向 = **你往哪拖**（Excel 规则；旧实现按选区长宽比判，
                 * 1 行×2 列往下拖走横轴分支 = 什么都不填 → 用户报"没生效"）。
                 * 行外扩量 vs 列外扩量，谁大走谁；斜拖行优先（Excel 同）。
                 */
                const growDown = Math.max(0, hit.row - from.r2);
                const growUp = Math.max(0, from.r1 - hit.row);
                const growRight = Math.max(0, hit.col - from.c2);
                const growLeft = Math.max(0, from.c1 - hit.col);
                const growV = Math.max(growDown, growUp);
                const growH = Math.max(growRight, growLeft);
                let preview: SelectionRect;
                if (growV === 0 && growH === 0) preview = from;
                else if (growV >= growH) preview = { r1: Math.min(from.r1, hit.row), c1: from.c1, r2: Math.max(from.r2, hit.row), c2: from.c2 };
                else preview = { r1: from.r1, c1: Math.min(from.c1, hit.col), r2: from.r2, c2: Math.max(from.c2, hit.col) };
                setFill({ from, preview });
            };
            const onUp = () => {
                window.removeEventListener("mousemove", onMove);
                window.removeEventListener("mouseup", onUp);
                const h = document.querySelector(".review-fill-handle") as HTMLElement | null;
                if (h) h.style.pointerEvents = "";
                const cur = fillRef.current;
                if (cur && (cur.preview.r2 !== cur.from.r2 || cur.preview.c2 !== cur.from.c2 || cur.preview.r1 !== cur.from.r1 || cur.preview.c1 !== cur.from.c1)) {
                    applyFill(cur);
                }
                setFill(null);
            };
            window.addEventListener("mousemove", onMove);
            window.addEventListener("mouseup", onUp);
        },
        [applyFill, readOnly, selRect],
    );

    // ══════════ 行号 / 表头：选整行 / 选整列 + 拖宽拖高 + 右键菜单 ══════════
    const [rowMenu, setRowMenu] = useState<{ x: number; y: number; rid: string } | null>(null);

    const handleRowHeadDown = useCallback(
        (event: React.MouseEvent<HTMLTableCellElement>, rid: string) => {
            if (event.button !== 0) return;
            event.stopPropagation();
            activeImeCtx = imeCtxRef.current; // 点行号也算与本表交互 → 接管键盘
            const clickedIndex = rows.findIndex((row) => row.rid === rid);
            if (clickedIndex < 0) return;
            if (event.shiftKey && rowShiftRef.current) {
                const anchorIndex = rows.findIndex((row) => row.rid === rowShiftRef.current);
                if (anchorIndex >= 0) {
                    const start = Math.min(anchorIndex, clickedIndex);
                    const end = Math.max(anchorIndex, clickedIndex);
                    setSelectedRows(new Set(rows.slice(start, end + 1).map((row) => row.rid)));
                    setRect(start, 0, end, columns.length - 1); // 矩形同步 = 复制/粘贴/删除可作用整行
                    return;
                }
            }
            if (event.ctrlKey || event.metaKey) {
                setSelectedRows((prev) => {
                    const next = new Set(prev);
                    if (next.has(rid)) next.delete(rid);
                    else next.add(rid);
                    return next;
                });
                return;
            }
            /*
             * ★ 2026-11-21 「再点同一行 = 取消选中」在这里实现（用户定：取消路径 A）。
             *
             * 为什么必须放在这里而不是画布侧的 highlightRid：
             *   画布侧已改成"设值/清空"（不再 toggle）—— 因为表格 effect 会上报，
             *   若画布也 toggle，同一行被上报两次就变成"开了又关"。
             *   所以"再点一次取消"这个**用户意图**必须在表格侧表达：
             *   同一行再点 → 选中清空 → effect 观察到 0 行 → 上报 null → 退出核对模式。
             */
            if (selectedRows.size === 1 && selectedRows.has(rid)) {
                setSelectedRows(new Set());
                rowShiftRef.current = null;
                setRect(clickedIndex, 0, clickedIndex, columns.length - 1);
                return;
            }
            setSelectedRows(new Set([rid]));
            rowShiftRef.current = rid;
            setRect(clickedIndex, 0, clickedIndex, columns.length - 1);
        },
        [columns.length, rows, setRect, selectedRows],
    );

    const handleColHeadClick = useCallback(
        (event: React.MouseEvent<HTMLTableCellElement>, colIndex: number) => {
            if (readOnly || !rows.length) return;
            event.stopPropagation();
            activeImeCtx = imeCtxRef.current; // 点列头也算与本表交互 → 接管键盘
            if (event.shiftKey && selRect) {
                // 连列扩选：行范围保持，列扩到点击处
                setRect(selRect.r1, Math.min(selRect.c1, colIndex), selRect.r2, Math.max(selRect.c2, colIndex));
                return;
            }
            setRect(0, colIndex, rows.length - 1, colIndex); // 点表头 = 选整列
        },
        [anchor, readOnly, rows.length, selEnd, setRect],
    );

    const targetRowIds = useCallback((fallbackRid: string) => (selectedRows.size > 0 ? [...selectedRows] : [fallbackRid]), [selectedRows]);

    const duplicateRow = useCallback(
        (rowIndex: number) => {
            const source = rows[rowIndex];
            if (!source) return;
            const used = new Set(rows.map((r) => r.rid));
            /**
             * 复制行 = 整条沿用源行的特征，只换身份：
             *   内容 / 文字框(box) / 手改标记(touched) / edited 全部继承，唯一不同的是新 rid。
             *   （只拿 c 会把 box 丢掉 → 复制出来的行点不到原图位置。）
             *
             * ★ 2026-11-20 修正：**必须去掉 src**（复制行是自有行，不是上游投影）。
             *   原因：derive 保留投影行的判据是「src 指向的上游行还在」——
             *   复制行继承 src 后仍指向图片节点，但它的 rid 是新号、上游没有这条数据
             *   → 判为"投影消失" → **重建核对表时被删掉**（用户实测）。
             *   口径依据：reviewRows.ts 的注释早写明「人工行/导入行/**复制行**：没有 src
             *   → 任何重算都不会删它」；tableModel.newUserRow（自有行标准做法）也只给 rid+c。
             *
             * ★ 2026-11-24 构造收进 rowParts.splitCopyOf（与行菜单「复制行」共用一份）：
             *   顺带记 splitOf（用户定稿「复制行自动算拆分」），轮廓卡据此把 4+2 认成同一个零件。
             */
            const copy = splitCopyOf(source, rows, ridOfUserRow(used));
            const nextRows = [...rows];
            nextRows.splice(rowIndex + 1, 0, copy);
            commitWithHistory(nextRows);
        },
        [commitWithHistory, rows],
    );
    /**
     * 删除行 → **同时从源头真身物理删除**（用户 2026-11-20 裁定：
     *   「直接物理删除，因为那是不要的东西，没有必要留」）。
     *
     * 为什么删除要单独走一条路，而不是交给"提交时比对差异"：
     *   business.rows 是被多张表共享的真身。若"本表没有的行"就被删，
     *   兄弟表还在用的数据会被静默抹掉（实测：表A 只投影 2 行 → 表B 第 3 行消失）。
     *   删除是**用户的显式动作**，所以在这里明确地做，不推断。
     *
     * 边界：
     *   · 只删**用户点掉的那几行 rid**，不扩散、不猜
     *   · 本表先删（commitWithHistory 进撤销栈，Ctrl+Z 可回退）
     *   · 再同步删真身（同一批 rid）—— 否则重建时又会从真身长回来
     *   · 重新识别是整体覆盖，与本路径无关
     */
    const deleteRows = useCallback(
        (rids: readonly string[]) => {
            const doomed = new Set(rids.map((r) => String(r ?? "")).filter(Boolean));
            if (!doomed.size) return;
            /* ① 本表删掉（走 commitWithHistory：进撤销栈 + 触发 onCommitRows）*/
            commitWithHistory(rows.filter((row) => !doomed.has(row.rid)));

            /*
             * ② 真身同步删：只有**上游是图片/图纸节点**（非表格）时才有真身可删。
             *    这里用 doc.allNodes() 现场取当前画布，不缓存（避免拿到旧快照）。
             */
            const roots = new Set<string>();
            for (const row of rows) {
                if (!doomed.has(row.rid)) continue;
                const src = row.src;
                if (!src?.nodeId || src.nodeId === node.id) continue;
                roots.add(src.nodeId);
            }
            if (!roots.size || !doc.patchNodes) return;
            doc.patchNodes((prev) =>
                prev.map((n) => {
                    if (!roots.has(n.id)) return n;
                    /* 只对"非表格"节点动手（表格节点不是真身，它的行由它自己管）*/
                    const biz = businessOf(n) as { rows?: { rid?: string }[] } | null;
                    if (!Array.isArray(biz?.rows)) return n;
                    const kept = biz!.rows!.filter((r) => !doomed.has(String(r?.rid ?? "")));
                    if (kept.length === biz!.rows!.length) return n;
                    return withBusiness(n, { rows: kept } as never);
                }),
            );
        },
        [commitWithHistory, doc, node.id, rows],
    );

    const deleteRow = useCallback(
        (rowIndex: number) => {
            const target = rows[rowIndex];
            if (!target) return;
            deleteRows([target.rid]);
        },
        [deleteRows, rows],
    );

    // ══════════ 单元格统一外观（唯一出处；数据行/留白共用）══════════
    const cellProps = (rowIndex: number, colIndex: number) => ({
        "data-cell": `${rowIndex}:${colIndex}`,
        onMouseDown: (event: React.MouseEvent<HTMLTableCellElement>) => {
            if (event.button !== 0) return;
            if ((event.target as HTMLElement | null)?.closest("input")) return;
            event.stopPropagation();
            /** 单例代理认领：最后交互的表接管键盘与上屏（多表/全屏同开不互抢） */
            activeImeCtx = imeCtxRef.current;
            selectingRef.current = true;
            downPosRef.current = { x: event.clientX, y: event.clientY };
            const cell = { row: rowIndex, col: colIndex };
            if (event.shiftKey) {
                // Shift+点 = 扩选（锚点不动）—— Excel 语义
                setSelEnd(cell);
            } else {
                setAnchor(cell);
                setSelEnd(cell);
                setEditing(null);
            }
            focusTable();
        },
        onMouseEnter: () => {
            if (selectingRef.current) setSelEnd({ row: rowIndex, col: colIndex });
        },
    });

    const widthOf = (i: number) => columnWidth(node, i, false, true);
    /**
     * 行高（Excel 手感的关键）：**默认紧凑 26px**，用户拖过就用存的值。
     * 为什么不用 measure.rowHeight：那是"卡片自动撑高"的逻辑（下限 44 + 内边距 26
     * ≈ 70px/行），对电子表格太胖 —— 一行占掉小半屏，看着就不像表格（用户实测反馈）。
     */
    const storedRowHeights = (protocolParamsOf(node).table as { rowHeights?: unknown[] } | undefined)?.rowHeights;
    /* 判据与 rowHeightOf 完全一致（>=20 有效、上限 1200、否则默认 26）——
       实现已移到 ./tableMetrics，BOM 表格用同一个函数，避免两处各写一遍。*/
    const rowHOf = (_row: string[], i: number) => rowHeightOf(storedRowHeights, i);
    /**
     * 列宽一律换算成百分比（全部 13 列一起算，合计恰好 100%）：
     * 表格 `width:100%` + `table-layout:fixed` → 无论卡片还是全屏、无论面板多宽，
     * 列永远不会溢出容器被裁掉（实测教训：px 累加 1628px > 面板 970px 时，
     * 右侧列既看不见也点不到）。用户拖过的列宽存 px，这里按比例折算，手感不变。
     */
    const pxW = columns.map((_c, i) => widthOf(i));
    const totalPx = ROW_HEAD_W + pxW.reduce((a, w) => a + w, 0) + ACTIONS_W;
    const pct = (w: number) => `${((w / totalPx) * 100).toFixed(4)}%`;

    /**
     * 填充柄位置：选区（含预览）右下角。
     *
     * ★ 2026-11-20 修「位置漂移」的三个根因（用户实测）：
     *   ① **坐标系混用**：原来 `cr.right - wr.left + scrollLeft` ——
     *      `getBoundingClientRect()` 返回的是**已被画布 scale 缩放**的视口坐标，
     *      而 `scrollLeft` 是**未缩放的原始像素**。两者相加，画布一缩放就偏。
     *      改用 `offsetLeft/offsetTop + offsetWidth/offsetHeight`：
     *      纯 layout 坐标，**不受 transform/scale/scroll 影响**（offsetParent = 表格容器）。
     *   ② **依赖漏项**：原来只依赖 [fill, selRect, rows.length]，
     *      滚动、拖列宽、窗口 resize 都不重算 → 柄停在旧位置。
     *      现在把滚动量/容器尺寸也纳入依赖（下面 scrollTick / sizeTick）。
     *   ③ **按坐标串查 DOM**：`querySelector(td[data-cell="r:c"])` 在该格被滚出视口时返回 null
     *      → 柄消失。offset 系同样要先找到该 td，但找不到时**保留上一次位置**而不是消失。
     *
     * 单位：offset 系是 CSS 像素 = 柄的定位单位，**不需要任何换算**。
     */
    const handlePos = useMemo(() => {
        const rect = fill?.preview ?? selRect;
        if (!rect || !rows.length) return null;
        const wrap = tableWrapRef.current;
        if (!wrap) return null;
        const cell = wrap.querySelector(`td[data-cell="${rect.r2}:${rect.c2}"]`) as HTMLElement | null;
        if (!cell) return lastHandlePosRef.current; // 滚出视口：保持上一帧位置，不闪没
        /*
         * offset 系相对 offsetParent。td 的 offsetParent 是最近的定位祖先，
         * 可能不是 wrap（table 有 position:relative 时是 table）。
         * 用「cell 相对于 wrap」的累计偏移：offsetLeft 链一路加，直到 wrap。
         */
        let x = 0;
        let y = 0;
        let el: HTMLElement | null = cell;
        while (el && el !== wrap) {
            x += el.offsetLeft;
            y += el.offsetTop;
            el = el.offsetParent as HTMLElement | null;
        }
        /* 柄中心压在选区右下角；柄 7px，故减 3.5px（视觉贴角，不探出太多被裁）*/
        const pos = { x: x + cell.offsetWidth - 3.5, y: y + cell.offsetHeight - 3.5 };
        lastHandlePosRef.current = pos;
        return pos;
        /* scrollTick/sizeTick：滚动与容器尺寸变化时重算（原来漏了这两项 = 漂移主因）*/
    }, [fill, selRect, rows.length, scrollTick, sizeTick]);

    /** 拖动中的填充计数徽标（Excel 的「填充 N 个单元格」反馈 —— 用户此前以为没生效就因缺它） */
    const fillBadgeText = useMemo(() => {
        if (!fill) return null;
        const a = (fill.preview.r2 - fill.preview.r1 + 1) * (fill.preview.c2 - fill.preview.c1 + 1);
        const b = (fill.from.r2 - fill.from.r1 + 1) * (fill.from.c2 - fill.from.c1 + 1);
        const n = a - b;
        return n > 0 ? `填充 ${n} 格` : null;
    }, [fill]);

    // ══════════ 渲染 ══════════
    return (
        <>
            {/* 卡片视图的悬浮「＋」= 添加行。
                ⚠ 必须放在 .table-node-grid **外面**（与网格同级）—— 结构照标的：
                  网格是 absolute inset:0 + 可滚动的 overflow 容器，
                  按钮放里面时 bottom:-15px 会被滚动容器裁掉（用户实测：看着"压在底下"）。
                全屏已有工具栏「+ 添加行」，这里不重复。*/}
            {variant !== "fullscreen" && editable ? (
                <button
                    type="button"
                    className="table-add-row"
                    title="添加行"
                    aria-label="添加行"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                        e.stopPropagation();
                        appendEmptyRow();
                    }}
                    {...V}
                >
                    +
                </button>
            ) : null}
        <div
            ref={tableWrapRef}
            className={["table-node-grid", "scrollable", "review-table-editor", variant === "fullscreen" ? "review-table-fullscreen" : "", rootClassName ?? ""].filter(Boolean).join(" ")}
            tabIndex={0}
            data-canvas-shortcuts-ignore=""
            /**
             * ★ 2026-11-20：滚动 / 尺寸变化 → 让填充柄重算位置（原来没有任何监听 = 漂移主因②）。
             *   只递增一个数字：handlePos 的依赖含它，值一变就重算（成本仅一次 useMemo）。
             */
            onScroll={() => setScrollTick((n) => n + 1)}
            /**
             * ★ 2026-11-20（用户定乙：悬停才显）：鼠标**靠近选区右下角**才显示填充柄，移开隐藏。
             *   判定用屏幕距离（12px 容差），不做 DOM 测量 —— 避免又一次坐标系统混用。
             */
            onMouseMove={(event) => {
                if (!selRect) return;
                const wrap = tableWrapRef.current;
                if (!wrap) return;
                const rect = fill?.preview ?? selRect;
                const cell = wrap.querySelector(`td[data-cell="${rect.r2}:${rect.c2}"]`) as HTMLElement | null;
                if (!cell) return;
                const cr = cell.getBoundingClientRect();
                setNearFillCorner(Math.abs(event.clientX - cr.right) <= 12 && Math.abs(event.clientY - cr.bottom) <= 12);
            }}
            onMouseLeave={() => setNearFillCorner(false)}
            onKeyDown={(event) => {
                if (handleTableKey(event)) {
                    event.preventDefault();
                    if (event.key === "Escape") event.stopPropagation(); // 两层 Esc 不外泄关全屏
                }
            }}
            onPaste={(event) => {
                if (readOnly) return;
                /*
                 * ★ 2026-11-20 **编辑态交回浏览器原生处理**（Excel 口径，用户实测反馈）。
                 *
                 * 现象：双击进单元格编辑后，选中一段文字按 Ctrl+V，本来想"替换这几个字"，
                 *   实际却把**整格**覆盖掉了 —— 和 Excel 不一样。
                 *
                 * 根因：paste 事件从编辑框 <input> 冒泡到这个容器，
                 *   容器无条件 preventDefault() 掐掉了浏览器"插入到光标处"的行为，
                 *   转而调 applyPastedText —— 那个函数是按**选区**批量写入的设计，
                 *   天然只能整格覆盖，不可能做局部替换。
                 *
                 * 为什么加这一行就对了：代理框那边（L728-730）早就有同一个判断
                 *   （"正在编辑某格时让浏览器原生处理"），只有这里漏了 ——
                 *   两条粘贴链路行为不一致，补齐后与 Excel 一致：
                 *     · 编辑态（光标在格内）→ 插入到光标处，可局部替换
                 *     · 非编辑态（选中单元格）→ 整格/批量覆盖（保持原设计）
                 */
                if (editing) return;
                const text = event.clipboardData?.getData("text/plain") ?? "";
                if (!text) return;
                event.preventDefault();
                applyPastedText(text);
            }}
            /** 手势归属：td/th/input/button 上拦（划选区/拖宽），空白冒泡=拖卡 */
            onPointerDown={(event) => {
                const target = event.target as HTMLElement | null;
                if (target?.closest("td,th,input,button")) event.stopPropagation();
            }}
            onMouseDown={(event) => {
                const target = event.target as HTMLElement | null;
                if (target?.closest("td,th,input,button")) event.stopPropagation();
                if (event.target === event.currentTarget) {
                    setAnchor(null);
                    setSelEnd(null);
                    setClipboard(null);
                }
            }}
            {...V}
        >
            <table className="review-table" style={{ width: "100%" }} {...V}>
                <colgroup {...V}>
                    <col style={{ width: pct(ROW_HEAD_W) }} {...V} />
                    {columns.map((column, i) => (
                        <col key={column.key} style={{ width: pct(pxW[i]) }} {...V} />
                    ))}
                    <col style={{ width: pct(ACTIONS_W) }} {...V} />
                </colgroup>
                <thead {...V}>
                    <tr {...V}>
                        <th className="review-row-head" {...V}>
                            #
                        </th>
                        {columns.map((column, i) => (
                            <th
                                key={column.key}
                                className={["review-col-head", inRect(selRect, -1, i) ? "" : "", selRect && selRect.c1 <= i && i <= selRect.c2 ? "review-col-head-on" : ""].filter(Boolean).join(" ")}
                                title={column.zh}
                                onClick={(event) => handleColHeadClick(event, i)}
                                {...V}
                            >
                                <span className="table-head-label" {...V}>
                                    {column.zh}
                                </span>
                                {editable ? (
                                    <span
                                        className="table-column-resize"
                                        title="拖动调整列宽，双击恢复自动"
                                        onPointerDown={(e) => {
                                            e.stopPropagation();
                                            const grid = (e.currentTarget as HTMLElement).closest(".table-node-grid") as HTMLElement | null;
                                            if (!grid) return;
                                            beginResizeDrag({
                                                gridEl: grid,
                                                startClient: e.clientX,
                                                startValue: widthOf(i),
                                                clamp: (v) => Math.max(64, Math.min(1600, v)),
                                                onMove: (w) => doc.runIntent({ type: "table.setColumnWidth", id: node.id, index: i, width: w, isInput: false }),
                                                onEnd: () => {},
                                            });
                                        }}
                                        onDoubleClick={(e) => {
                                            e.stopPropagation();
                                            doc.runIntent({ type: "table.resetSize", id: node.id, kind: "column", index: i });
                                        }}
                                        {...V}
                                    />
                                ) : null}
                            </th>
                        ))}
                        <th className="review-actions-head" aria-label="行操作" {...V} />
                    </tr>
                </thead>
                <tbody {...V}>
                    {rows.length === 0 ? (
                        <tr {...V}>
                            <td colSpan={columns.length + 2} className="review-empty-cell" {...V}>
                                <div className="biz-review-empty" {...V}>
                                    {/* 文案按表类型分支（原来写死"核对表"，用料表上也显示核对表，是错的）
                                        可编辑时给出明确入口，否则用户没有"产生第一行"的办法 */}
                                    {rowSource.role === "sheet"
                                        ? "用料表还没有行 —— 点右下角「＋」新增一行，或导入表格、连核对表自动汇总。"
                                        : "核对表还没有行 —— 点右下角「＋」新增一行，或连一张 DXF 图纸（自动解析）、从图片识别后同步。"}
                                </div>
                            </td>
                        </tr>
                    ) : (
                        rows.map((row, rowIndex) => {
                            return (
                                <tr
                                    key={row.rid}
                                    data-rid={row.rid}
                                    className={selectedRows.has(row.rid) ? "review-row-selected" : linkedRowIds?.has(row.rid) ? "review-row-linked" : ""}
                                    style={{ height: `${rowHOf(row.c, rowIndex)}px` }}
                                    onClick={(event) => {
                                        // 点行=焦点换行不换列；但 Shift/Ctrl 点选是「扩选/多选」语义，不许动锚点
                                        if (event.shiftKey || event.ctrlKey || event.metaKey) return;
                                        if (anchor && !selectedRows.has(row.rid)) setAnchor({ row: rowIndex, col: anchor.col });
                                        /**
                                         * ★ 2026-11-21 这里**不再**上报"点行"（用户实测反馈）。
                                         *
                                         * 原来 `onRowClick` 挂在本 <tr> 上 → 点**任何单元格**都会冒泡上来
                                         * → 画布高亮 + 放大窗弹出，而那个窗的位置又不够准，
                                         * 于是「会误导用户，而且点击每个单元格都跳出来会影响用户输入操作」。
                                         *
                                         * 现在只保留本行自己的职责（换行不换列），
                                         * "上报点行"移到**行号格**（见下面 <td className="review-row-head">）：
                                         * 只有**选中整行**才出放大窗，点单元格完全不打扰输入。
                                         *
                                         * 双层击保护（detail>1）仍保留：双击进入编辑时不该动锚点。
                                         */
                                        if (event.detail > 1) return;
                                    }}
                                    onContextMenu={(event) => {
                                        if (readOnly) return;
                                        event.preventDefault();
                                        event.stopPropagation();
                                        if (!selectedRows.has(row.rid)) {
                                            setSelectedRows(new Set([row.rid]));
                                            rowShiftRef.current = row.rid;
                                        }
                                        const MENU_W = 200;
                                        const MENU_H = 160;
                                        const x = Math.min(event.clientX, Math.max(0, window.innerWidth - MENU_W - 8));
                                        const y = Math.min(event.clientY, Math.max(0, window.innerHeight - MENU_H - 8));
                                        setRowMenu({ x, y, rid: row.rid });
                                    }}
                                    {...V}
                                >
                                    <td
                                        className="review-row-head"
                                        data-row-head=""
                                        /**
                                         * ★ 2026-11-21 这里**不再直接**上报点行。
                                         *
                                         * 上报已收敛到 `selectedRows` 的 effect（见文件上方）：
                                         *   行选中的 6 个写入口（行号点选/Ctrl/Shift/右键/删行清空/关菜单清空）
                                         *   都会经过那一个 effect，一处不漏。
                                         *
                                         * 若这里再报一次，会出现"同一行报两次"：
                                         *   第一次是 click，第二次是 effect 观察到 selectedRows 变化 ——
                                         *   而画布的 highlightRid 是 toggle 语义，报两次 = 开了又关。
                                         * 所以行号格的 click 只负责"选整行"（由 handleRowHeadDown 做），
                                         * 不再自己上报。
                                         */
                                        onMouseDown={(event) => handleRowHeadDown(event, row.rid)}
                                        {...V}
                                    >
                                        {rowIndex + 1}
                                        {editable ? (
                                            <span
                                                className="table-row-resize"
                                                title="拖动调整行高，双击恢复自动"
                                                onPointerDown={(e) => {
                                                    e.stopPropagation();
                                                    const grid = (e.currentTarget as HTMLElement).closest(".table-node-grid") as HTMLElement | null;
                                                    if (!grid) return;
                                                    beginResizeDrag({
                                                        gridEl: grid,
                                                        startClient: e.clientY,
                                                        axis: "y",
                                                        startValue: rowHOf(row.c, rowIndex),
                                                        clamp: (v) => Math.max(32, Math.min(1200, v)),
                                                        onMove: (h) => doc.runIntent({ type: "table.setRowHeight", id: node.id, index: rowIndex, height: h }),
                                                        onEnd: () => {},
                                                    });
                                                }}
                                                onDoubleClick={(e) => {
                                                    e.stopPropagation();
                                                    doc.runIntent({ type: "table.resetSize", id: node.id, kind: "row", index: rowIndex });
                                                }}
                                                {...V}
                                            />
                                        ) : null}
                                    </td>
                                    {columns.map((column, colIndex) => {
                                        const value = row.c[colIndex] ?? "";
                                        const isEditing = editing?.rid === row.rid && editing?.col === colIndex;
                                        /**
                                         * 候选词的匹配依据：**光标前的输入前缀**，不是整格原文。
                                         *
                                         * ★2026-11-13 修的 bug：双击进编辑时 editing.value 是**该格原有全部内容**
                                         *   （startEditAt 就是这么设的），拿它当 needle 去匹配会导致：
                                         *     · rankCandidates 里 `value.trim() === raw.trim()` 直接跳过"自己"
                                         *     · 其它词几乎不可能包含这整串 → 候选恒为空
                                         *   实测正是这样：词表 6 列 / 名称 98 词 / isSuggestCol=true，
                                         *   但 suggestions 永远是 []（用户在 Console 里看到的就是这组值）。
                                         * 现在取「从行首到光标」作为匹配前缀（还没移动光标时就是原文，
                                         * 与旧行为一致；一旦开始打字/定位，候选立刻跟着变）。
                                         */
                                        const suggestTyped = (() => {
                                            if (!isEditing) return "";
                                            const text = String(editing.value ?? "");
                                            const caret = typeof editing.caret === "number" ? editing.caret : text.length;
                                            return text.slice(0, Math.max(0, Math.min(caret, text.length)));
                                        })();
                                        const suggestions = isEditing ? candidatesFor(vocab, colIndex, suggestTyped) : [];
                                        const selected = inRect(selRect, rowIndex, colIndex);
                                        const marked = inRect(clipboard?.rect ?? null, rowIndex, colIndex);
                                        const fillPrev = fill && fillRef.current ? !(inRect(fill.from, rowIndex, colIndex)) && inRect(fill.preview, rowIndex, colIndex) : false;
                                        return (
                                            <td
                                                key={column.key}
                                                {...cellProps(rowIndex, colIndex)}
                                                className={[
                                                    "review-cell",
                                                    selected ? "review-cell-selected" : "",
                                                    selected && anchor?.row === rowIndex && anchor?.col === colIndex ? "review-cell-anchor" : "",
                                                    isEditing ? "review-cell-editing" : "",
                                                    marked ? "review-cell-mark" : "",
                                                    fillPrev ? "review-cell-fill" : "",
                                                ]
                                                    .filter(Boolean)
                                                    .join(" ")}
                                                /**
                                                 * 选区描边只画**外沿**（Excel 手感：整块一个框，不是每格一个框）。
                                                 * · 当前选区 / 填充预览：box-shadow 四边（实线，标的蓝）
                                                 * · 复制来源区：改用 clipboardDashStyle（1px 虚线，最浅令牌，不铺底）
                                                 *   —— 用户 2026-11-13 反馈原来的 ink35% 2px 实线 + 5% 铺底"太重、
                                                 *      没对齐令牌"；box-shadow 本身画不出虚线，故换成渐变描边。
                                                 */
                                                style={
                                                    selected
                                                        ? { boxShadow: selectionEdgeShadow(rowIndex, colIndex, selRect!) }
                                                        : fillPrev
                                                          ? { boxShadow: selectionEdgeShadow(rowIndex, colIndex, fill!.preview) }
                                                          : marked
                                                            ? clipboardDashStyle(rowIndex, colIndex, clipboard!.rect)
                                                            : undefined
                                                }
                                                title={value}
                                                onDoubleClick={(event) => {
                                                    if (readOnly) return;
                                                    if (Date.now() < suppressDblRef.current) return;
                                                    startEditAt(rowIndex, colIndex, value, caretOffsetFromPoint(event.clientX, event.clientY));
                                                    setSuggestIndex(-1);
                                                }}
                                                {...V}
                                            >
                                                {isEditing ? (
                                                    <div className="review-edit-wrap" {...V}>
                                                        {/*
                                                          * ★ 2026-11-20 去掉裸 autoFocus（用户实测：双击单元格画布会跳动）。
                                                          *
                                                          * 为什么：autoFocus 由浏览器把聚焦元素滚进视口（scrollIntoView 语义），
                                                          *   而表格在可缩放画布里，一滚就整块画布跳动 —— 核对时无法接受。
                                                          * 做法：改为手动 focus({ preventScroll: true })，
                                                          *   与本文件 L757/L776 的既有写法保持一致（项目已有这个防护惯例）。
                                                          */}
                                                        <input
                                                            ref={(el) => {
                                                                editInputRef.current = el;
                                                                if (!el) return;
                                                                /* 聚焦但不滚动（只在这一元素首次拿到时做）*/
                                                                if (!caretAppliedRef.current) {
                                                                    try {
                                                                        el.focus({ preventScroll: true });
                                                                    } catch {
                                                                        /* 忽略：某些浏览器对未挂载元素会抛 */
                                                                    }
                                                                }
                                                                /**
                                                                 * 把双击落点（caret）真正应用到输入框。
                                                                 * 不应用的话光标位置由浏览器决定（通常在末尾或全选），
                                                                 * 而候选词按"光标前的前缀"匹配 → 前缀会是整段原文 → 候选恒为空
                                                                 * （2026-11-13 排查到的一处确定缺陷）。
                                                                 * 只在**首次挂载**时设一次，避免每次渲染都重置用户光标。
                                                                 */
                                                                if (typeof editing.caret === "number" && !caretAppliedRef.current) {
                                                                    caretAppliedRef.current = true;
                                                                    const at = Math.max(0, Math.min(editing.caret, el.value.length));
                                                                    try {
                                                                        el.setSelectionRange(at, at);
                                                                    } catch {
                                                                        /* 忽略：某些浏览器对隐藏/未聚焦元素会抛 */
                                                                    }
                                                                }
                                                            }}
                                                            className="review-edit-input"
                                                            style={{ userSelect: "text", WebkitUserSelect: "text" }}
                                                            value={editing.value}
                                                            onMouseDown={(event) => event.stopPropagation()}
                                                            onChange={(event) => {
                                                                /* caret 必须跟着更新：候选词按"光标前的输入前缀"匹配，
                                                                   不同步的话前缀永远停在进编辑时的旧位置（2026-11-13 修）*/
                                                                setEditing({ ...editing, value: event.target.value, caret: event.target.selectionStart ?? event.target.value.length });
                                                                setSuggestIndex(-1);
                                                            }}
                                                            onBlur={() => commitCell()}
                                                            onKeyDown={(event) => {
                                                                if (suggestions.length) {
                                                                    if (event.key === "ArrowDown") {
                                                                        event.preventDefault();
                                                                        setSuggestIndex((c) => (c + 1) % suggestions.length);
                                                                        return;
                                                                    }
                                                                    if (event.key === "ArrowUp") {
                                                                        event.preventDefault();
                                                                        setSuggestIndex((c) => (c <= 0 ? suggestions.length - 1 : c - 1));
                                                                        return;
                                                                    }
                                                                    if (event.key === "Enter" || event.key === "Tab") {
                                                                        const picked = suggestions[suggestIndex] ?? suggestions[0];
                                                                        /**
                                                                         * ⚠ `!picked.fallback` 不能少（2026-11-14）：
                                                                         *   中文输入法一次上屏整词 → 候选走"整词命中回退"，
                                                                         *   回退第一条常是**以该词开头**的更长词（如打完「环保板材」
                                                                         *   第一条是「环保板材-15MM」），`enterCompletes` 会判成"前缀扩展"
                                                                         *   → 用户按回车提交自己打的词，却被顶成别的词。
                                                                         *   所以：回退候选只有按 ↓/↑ 主动选中（suggestIndex >= 0）才替换。
                                                                         */
                                                                        if (picked && (suggestIndex >= 0 || (!picked.fallback && enterCompletes(picked, editing.value)))) {
                                                                            event.preventDefault();
                                                                            commitCell(picked.v);
                                                                            return;
                                                                        }
                                                                    }
                                                                }
                                                                if (event.key === "Enter") {
                                                                    event.preventDefault();
                                                                    commitAndMove(1, 0);
                                                                    return;
                                                                }
                                                                if (event.key === "Tab") {
                                                                    event.preventDefault();
                                                                    commitAndMove(0, event.shiftKey ? -1 : 1);
                                                                    return;
                                                                }
                                                                if (event.key === "Escape") {
                                                                    event.preventDefault();
                                                                    event.stopPropagation();
                                                                    setEditing(null);
                                                                }
                                                            }}
                                                            {...V}
                                                        />
                                                        {suggestions.length ? (
                                                            <div className="review-suggest-pop" onMouseDown={(event) => event.stopPropagation()} {...V}>
                                                                {suggestions.map((item, index) => (
                                                                    <button
                                                                        type="button"
                                                                        key={item.v}
                                                                        className={index === suggestIndex ? "on" : ""}
                                                                        onMouseDown={(event) => {
                                                                            event.preventDefault();
                                                                            event.stopPropagation();
                                                                            commitCell(item.v);
                                                                        }}
                                                                        {...V}
                                                                    >
                                                                        {item.v}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        ) : null}
                                                    </div>
                                                ) : (
                                                    <span className="review-cell-value" {...V}>
                                                        {value || <span className="review-cell-dash" {...V}>-</span>}
                                                    </span>
                                                )}
                                            </td>
                                        );
                                    })}
                                    <td className="review-actions" {...V}>
                                        {readOnly ? null : (
                                            <div className="review-row-btns" {...V}>
                                                <button
                                                    type="button"
                                                    title="复制行"
                                                    aria-label="复制行"
                                                    onMouseDown={(event) => event.stopPropagation()}
                                                    onClick={(event) => {
                                                        event.stopPropagation();
                                                        duplicateRow(rowIndex);
                                                    }}
                                                    {...V}
                                                >
                                                    ⧉
                                                </button>
                                                <button
                                                    type="button"
                                                    className="danger"
                                                    title="删除行"
                                                    aria-label="删除行"
                                                    onMouseDown={(event) => event.stopPropagation()}
                                                    onClick={(event) => {
                                                        event.stopPropagation();
                                                        deleteRow(rowIndex);
                                                    }}
                                                    {...V}
                                                >
                                                    ×
                                                </button>
                                            </div>
                                        )}
                                    </td>
                                </tr>
                            );
                        })
                    )}
                </tbody>
            </table>

            {/* 填充柄：选区右下角小方块（Excel 招牌件） */}
            {(nearFillCorner || fill) && handlePos && !readOnly ? (
                <div
                    className="review-fill-handle"
                    style={{ left: handlePos.x, top: handlePos.y }}
                    title="拖动填充（复制 / 数字日期序列）"
                    onMouseDown={startFillDrag}
                    {...V}
                />
            ) : null}
            {/* 拖动填充时的计数徽标（Excel「填充 N 个单元格」同款反馈位） */}
            {fill && fillBadgeText ? (
                <div className="review-fill-badge" style={{ left: handlePos!.x, top: handlePos!.y + 16 }} {...V}>
                    {fillBadgeText}
                </div>
            ) : null}

            {/* 末尾留白：不是行（按下冒泡=拖卡；Excel 的"下方永远有格子"手感） */}
            <div aria-hidden style={{ height: TAIL_BLANK_ROWS * ROW_HEIGHT_PX }} {...V} />

            {/* 行右键菜单：Portal 挂 body（画布 transform 会让 fixed 包含块变形） */}
            {rowMenu
                ? createPortal(
                      <>
                          <div
                              className="review-menu-backdrop"
                              onMouseDown={() => setRowMenu(null)}
                              onContextMenu={(event) => {
                                  event.preventDefault();
                                  setRowMenu(null);
                              }}
                          />
                          <div className="review-row-menu" style={{ left: rowMenu.x, top: rowMenu.y }} role="menu" onMouseDown={(event) => event.stopPropagation()}>
                              <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                      const targets = new Set(targetRowIds(rowMenu.rid));
                                      const next = [...rows];
                                      const used = new Set(next.map((r) => r.rid));
                                      for (let i = next.length - 1; i >= 0; i -= 1) {
                                          if (!targets.has(next[i].rid)) continue;
                                          const rid = ridOfUserRow(used);
                                          used.add(rid);
                                          /*
                                           * 与 duplicateRow 同一个构造（rowParts.splitCopyOf）：整条浅拷贝、去 src、记 splitOf。
                                           * 零件身份按**复制前**的整表算（rows），连续复制同一行都指回原行。
                                           */
                                          next.splice(i + 1, 0, splitCopyOf(next[i], rows, rid));
                                      }
                                      commitWithHistory(next);
                                      setRowMenu(null);
                                  }}
                              >
                                  复制行{targetRowIds(rowMenu.rid).length > 1 ? ` ×${targetRowIds(rowMenu.rid).length}` : ""}
                              </button>
                              <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                      const targets = new Set(targetRowIds(rowMenu.rid));
                                      const next = [...rows];
                                      const used = new Set(next.map((r) => r.rid));
                                      for (let i = next.length - 1; i >= 0; i -= 1) {
                                          if (!targets.has(next[i].rid)) continue;
                                          const rid = ridOfUserRow(used);
                                          used.add(rid);
                                          next.splice(i, 0, { rid, c: new Array<string>(columns.length).fill("") });
                                      }
                                      commitWithHistory(next);
                                      setRowMenu(null);
                                  }}
                              >
                                  插入行{targetRowIds(rowMenu.rid).length > 1 ? ` ×${targetRowIds(rowMenu.rid).length}` : ""}
                              </button>
                              <div className="review-menu-sep" />
                              <button
                                  type="button"
                                  role="menuitem"
                                  className="danger"
                                  onClick={() => {
                                      const targets = targetRowIds(rowMenu.rid);
                                      deleteRows(targets);
                                      setSelectedRows(new Set());
                                      setRowMenu(null);
                                  }}
                              >
                                  删除行{targetRowIds(rowMenu.rid).length > 1 ? ` ×${targetRowIds(rowMenu.rid).length}` : ""}
                              </button>
                              <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                      setRowMenu(null);
                                      setSelectedRows(new Set());
                                  }}
                              >
                                  取消
                              </button>
                          </div>
                      </>,
                      document.body,
                  )
                : null}
        </div>
        </>
    );
}

/**
 * 选区外沿描边（Excel 口径）：只给矩形四条外边画线，内部格子不画。
 * @param color 线色（选区=标的蓝；剪贴板来源区=弱化的 ink-soft）
 */
function selectionEdgeShadow(row: number, col: number, rect: SelectionRect, color = "var(--review-selection)"): string {
    const parts: string[] = [];
    if (row === rect.r1) parts.push(`inset 0 2px 0 0 ${color}`);
    if (row === rect.r2) parts.push(`inset 0 -2px 0 0 ${color}`);
    if (col === rect.c1) parts.push(`inset 2px 0 0 0 ${color}`);
    if (col === rect.c2) parts.push(`inset -2px 0 0 0 ${color}`);
    return parts.join(", ");
}

/**
 * 复制来源区的**虚线**外沿（只画矩形四条外边）。
 *
 * 为什么不用 selectionEdgeShadow：box-shadow 画不出虚线，而用户 2026-11-13 反馈
 * 原来的标记"太重、没对齐令牌"（当时是 --ink 35% 的 2px 实线 + 5% 铺底）。
 * 这里改用标的自己的虚线语言（.upload-dropzone / .new-project-tile 都是
 * `1px dashed var(--line)` 那一档），用 repeating-linear-gradient 逐边画：
 *   · 线宽 1px、颜色取最浅的文字令牌 --ink-faint，不铺底色
 *   · 横向边用 90deg 渐变、纵向边用 0deg 渐变，3px 实 / 3px 空 = 虚线节奏
 * 只设 background-image/size/position/repeat，不动 background-color，
 * 因此不会盖掉单元格自身的底色。
 */
function clipboardDashStyle(row: number, col: number, rect: SelectionRect): React.CSSProperties | undefined {
    const color = "var(--ink-faint)";
    /** 虚线段：3px 实 + 3px 空 */
    const dash = (deg: number) => `repeating-linear-gradient(${deg}, ${color} 0 3px, transparent 3px 6px)`;
    const images: string[] = [];
    const sizes: string[] = [];
    const positions: string[] = [];
    const push = (img: string, size: string, pos: string) => {
        images.push(img);
        sizes.push(size);
        positions.push(pos);
    };
    if (row === rect.r1) push(dash(90), "100% 1px", "0 0");          // 上边
    if (row === rect.r2) push(dash(90), "100% 1px", "0 100%");       // 下边
    if (col === rect.c1) push(dash(0), "1px 100%", "0 0");           // 左边
    if (col === rect.c2) push(dash(0), "1px 100%", "100% 0");        // 右边
    if (!images.length) return undefined;
    return {
        backgroundImage: images.join(", "),
        backgroundSize: sizes.join(", "),
        backgroundPosition: positions.join(", "),
        backgroundRepeat: "no-repeat",
    };
}

/**
 * 说明：本内核对**任何具体业务类型零依赖**（不导出某张表的表头、不 import 任何行存储）。
 * 需要"12 列表头"的地方请直接用 `business/reviewRows` 的 REVIEW_HEADERS，
 * 或从 `tableRowSourceOf(node).headers` 取 —— 那两处才是唯一来源。
 */
