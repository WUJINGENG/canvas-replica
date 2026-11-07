/**
 * ReviewTableEditor —— 核对表的「12 列表格编辑能力唯一实现」。
 *
 * 【定位】核对表不再套多维表格的 TableGrid（套层架构不行 —— 用户 2026-11-07 定：
 *   「直接换普通表格，然后用多维表格样式，实现核对表源项目编辑能力」）。
 *   本组件 = 源项目 `shared/table-editor-view.tsx`（1154 行）的编辑能力全量移植：
 *     格子编辑（双击/Enter/打字即编）· 键盘导航（方向键/Tab/Enter/Shift+Tab）·
 *     拖选矩形选区 · Ctrl+C/Ctrl+V（Excel 平铺粘贴）· Delete 清空 · 表格内撤销 ·
 *     候选词（从全画布核对表学词频）· 材料补全（改类别/名称按字典补，保护手改列）·
 *     行多选（点行号/Shift 连选/Ctrl 切换）· 右键菜单（复制/插入/标记锁定/删除）·
 *     标记=锁定（锁定行不可编辑、字体变成功色）· 末尾 15 行留白 · 输入法代理。
 *
 * 【样式】视觉基线 = 标的 .table-node-grid 那套（同一批 CSS 类直接复用：
 *   table-node-grid / scrollable / th / td / table-row-actions…），
 *   新结构只加 .review-table-* 前缀的增量类（选区/编辑框/行号/菜单/候选），
 *   颜色全部走我们项目的设计令牌（--ink/--accent/--line…），不新造色值。
 *
 * 【数据】行 = reviewRowsOf(node)（标准模型 + 平行 rowRids，换算唯一在
 *   review-rows-store.ts）；一切写回走 commitReviewRows → 8 个读取方零漂移。
 *   touchedColumns / verifiedRids 存 params.business（业务命名空间唯一入口）。
 *
 * 【手势归属】本项目铁律：一种手势一个 owner。
 *   · 表格容器 pointerdown/mousedown：td/th/input/button 上 stopPropagation
 *     （要用来划选区）；空白处放行 → 冒泡给卡片 = 拖节点（源项目同口径）。
 *   · 滚轮：容器不拦 → 画布缩放照旧（源项目 data-canvas-no-zoom 的语义我们
 *     暂不引入 —— 画布滚轮豁免表 eventBoundary 里没有表格项，行为保持一致）。
 *   · 键盘：容器 tabIndex + onKeyDown 自己处理；舞台全局 keydown 有
 *     isTypingTarget 与「选中卡才拦 Ctrl+C/V/Delete」的既有豁免，不冲突。
 *
 * 【不做的事】不读 node 之外的数据、不认识"核对/用料"之外的业务 ——
 *   它只认「行 + 回调」（源项目同边界，将来用料表直接复用本组件）。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { V } from "@/shared/scopes";
import type { NodeModel } from "../../nodes/nodeModel";
import { useBodyDoc } from "../../nodes/BodyContext";
import { tableConfigOf } from "../../nodes/table/tableModel";
import { REVIEW_COLUMNS, REVIEW_HEADERS, type ReviewRow } from "../reviewRows";
import { businessOf, withBusiness } from "../types";
import { commitReviewRows, newUserRid, reviewRowsOf } from "./review-rows-store";
import { resolveSelectionRect, type CellPosition } from "./selection-rect";
import { VERIFIED_ROW_COLOR, isRowVerified, toggleRowsVerified } from "./verified-rows";
import { buildVocab, candidatesFor, enterCompletes, type Vocab } from "./vocab";
import { fillAfterCellEdit } from "./material-rules";
import { getMaterialRules, materialRulesSync } from "./material-store";

/** 表格末尾固定留白的空行数（源项目口径：至少 15 行，可框选可粘贴） */
const TAIL_BLANK_ROWS = 15;
/** 单行高度（px）：留白高度按行数×行高换算（源项目同值） */
const ROW_HEIGHT_PX = 22;
/** 行号列宽（源项目 40；核对表下标短，40 足够） */
const ROW_HEAD_W = 40;
/** 操作列宽（复制+删除两钮，源项目 44） */
const ACTIONS_W = 44;

type EditState = { rid: string; col: number; value: string; caret?: number } | null;

export function ReviewTableEditor({ node, variant = "card", rootClassName }: { node: NodeModel; variant?: "card" | "fullscreen"; rootClassName?: string }) {
    const doc = useBodyDoc();
    const editable = doc.editable(node.id);
    const readOnly = !editable;

    /** 工作视图：带 rid 的行（换算唯一在 review-rows-store） */
    const rows = useMemo(() => reviewRowsOf(node), [node]);
    const columns = REVIEW_COLUMNS;
    const touchedColumns = businessOf(node)?.touchedColumns ?? {};
    const verifiedRids = businessOf(node)?.verifiedRids ?? [];

    // ── 写库（一切数据改动经这里，先快照后可撤销 —— 源项目 commitRows 同构）──
    const commitRows = useCallback(
        (next: ReviewRow[]) => {
            doc.updateNode(node.id, (cur) => commitReviewRows(cur, next));
        },
        [doc, node.id],
    );
    /**
     * 表格内的撤销历史（只存本组件内存，不写文档 —— 源项目同口径）。
     * 为什么自己管：原生 Ctrl+Z 是画布撤销；表格容器带 data-canvas-shortcuts-ignore，
     * 原生那套不接管这块区域，所以表格编辑的撤销必须由表格自己做。
     * 用 ref 不用 state：栈内容不渲染，避免无谓重绘。
     */
    const historyRef = useRef<ReviewRow[][]>([]);
    const commitWithHistory = useCallback(
        (next: ReviewRow[]) => {
            historyRef.current = [...historyRef.current.slice(-49), rows];
            commitRows(next);
        },
        [commitRows, rows],
    );
    const undoRows = useCallback(() => {
        const stack = historyRef.current;
        if (!stack.length) return;
        commitRows(stack[stack.length - 1]);
        historyRef.current = stack.slice(0, -1);
    }, [commitRows]);

    // ── 选区：锚点+终点 → 矩形（源项目 anchor/selEnd 模型）──
    const [anchor, setAnchor] = useState<CellPosition | null>(null);
    const [selEnd, setSelEnd] = useState<CellPosition | null>(null);
    const selectingRef = useRef(false);
    /** 按下坐标：位移 >5px 才算"真的拖选"（源项目 2026-11-03 修双击失效的口径） */
    const downPosRef = useRef<{ x: number; y: number } | null>(null);
    /** 拖选松手 350ms 内不响应双击（防浏览器把拖选尾判成 dblclick） */
    const suppressDblRef = useRef(0);
    const tableWrapRef = useRef<HTMLDivElement | null>(null);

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

    // ── 编辑态 ──
    const [editing, setEditing] = useState<EditState>(null);
    const editInputRef = useRef<HTMLInputElement | null>(null);
    const editingRef = useRef<EditState>(null);
    editingRef.current = editing;
    /** 光标定位只在切格时做一次（源项目：内联 ref 每帧重置会冲掉用户划选 —— 照抄守卫） */
    useEffect(() => {
        const element = editInputRef.current;
        const current = editingRef.current;
        if (!element || !current) return;
        const caret = current.caret;
        const offset = caret === undefined || caret < 0 ? element.value.length : Math.min(caret, element.value.length);
        element.setSelectionRange(offset, offset);
        // 依赖故意只放 rid/col：value 每敲一个字都变，放进依赖就会每帧重置光标
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [editing?.rid, editing?.col]);

    /** 双击屏幕坐标 → 文本字符下标（"点哪落哪"） */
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

    // ── 候选词：学习源 = 画布上所有核对表的行（源项目 use-vocab-store 口径）。
    //    本表数据变化（node 引用变）也要重学 —— 一个 effect 一个口径，不另建缓存。
    const [vocab, setVocab] = useState<Vocab>(() => new Map());
    useEffect(() => {
        const groups = doc
            .allNodes()
            .filter((n) => n.nodeType === "infinite-canvas.review")
            .map((n) => reviewRowsOf(n).map((r) => r.c));
        setVocab(buildVocab(groups));
    }, [doc, node]);
    const [suggestIndex, setSuggestIndex] = useState(-1);

    // ── 材料字典：首次挂载取一次（模块缓存，多处共用一次请求）──
    useEffect(() => {
        if (materialRulesSync() === null) void getMaterialRules();
    }, []);

    // ── 提交编辑（含材料补全 + 手改列保护 —— 源项目 commitCell 逐句照搬）──
    const commitCell = useCallback(
        (overrideValue?: string) => {
            if (!editing) return;
            const rules = materialRulesSync() ?? [];
            const nextTouched: Record<string, number[]> = {};
            const typed = typeof overrideValue === "string" ? overrideValue : editing.value;
            const nextRows = rows.map((row) => {
                if (row.rid !== editing.rid) return row;
                const c = [...row.c];
                while (c.length < columns.length) c.push("");
                c[editing.col] = typed;
                const touched = Array.from(new Set([...(touchedColumns[row.rid] ?? []), editing.col]));
                nextTouched[row.rid] = touched;
                return fillAfterCellEdit({ ...row, c }, editing.col, rules, touched) as ReviewRow;
            });
            /**
             * 行数据与手改列记录**必须一次写完**：
             * 两次 updateNode 的 updater 都基于闭包里的旧快照，第二次会把第一次盖掉
             * （本项目实测过的覆盖坑 —— 不重演）。
             */
            doc.updateNode(node.id, (cur) => {
                const withRows = commitReviewRows(cur, nextRows);
                return withBusiness(withRows, { role: "review", touchedColumns: { ...touchedColumns, ...nextTouched } });
            });
            setEditing(null);
        },
        [columns.length, doc, editing, node.id, rows, touchedColumns],
    );

    /** 选中格 → 进入编辑（Enter/打字/双击/输入法 四条路都走这里；只读/锁定行拦住） */
    const startEditAt = useCallback(
        (rowIndex: number, colIndex: number, initialValue: string, caret?: number) => {
            if (readOnly) return;
            const row = rows[rowIndex];
            if (!row) return; // 末尾留白行不是数据行
            if (isRowVerified(verifiedRids, row.rid)) return; // 锁定行不许编辑
            setEditing({ rid: row.rid, col: colIndex, value: initialValue, caret });
        },
        [readOnly, rows, verifiedRids],
    );

    const focusTable = useCallback(() => {
        tableWrapRef.current?.focus();
    }, []);

    const selRect = useMemo(() => resolveSelectionRect(anchor, selEnd, null), [anchor, selEnd]);

    const moveSelection = useCallback(
        (rowDelta: number, colDelta: number) => {
            const current = anchor ?? { row: 0, col: 0 };
            const row = Math.min(Math.max(0, rows.length - 1), Math.max(0, current.row + rowDelta));
            const col = Math.min(columns.length - 1, Math.max(0, current.col + colDelta));
            setAnchor({ row, col });
            setSelEnd({ row, col });
            focusTable();
        },
        [anchor, columns.length, focusTable, rows.length],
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

    // ── 复制选区（TSV）/ 粘贴（Excel 平铺）/ 清空选区 ──
    const copySelection = useCallback(() => {
        if (!selRect) return;
        const lines: string[] = [];
        for (let r = selRect.r1; r <= selRect.r2; r += 1) {
            const row = rows[r];
            if (!row) continue;
            const cells: string[] = [];
            for (let c = selRect.c1; c <= selRect.c2; c += 1) cells.push(row.c[c] ?? "");
            lines.push(cells.join("\t"));
        }
        void navigator.clipboard?.writeText(lines.join("\n")).catch(() => undefined);
    }, [rows, selRect]);

    const applyPastedText = useCallback(
        (text: string) => {
            if (!selRect) return;
            const lines = String(text).replace(/\r\n/g, "\n").split("\n");
            while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
            if (!lines.length) return;
            const grid = lines.map((line) => line.split("\t"));
            const pasteRows = grid.length;
            const pasteCols = Math.max(...grid.map((cells) => cells.length), 1);
            const selRows = selRect.r2 - selRect.r1 + 1;
            const selCols = selRect.c2 - selRect.c1 + 1;
            // 内容比选区小 → 循环铺满；比选区大 → 按内容铺（Excel 口径）
            const fillRows = Math.max(selRows, pasteRows);
            const fillCols = Math.max(selCols, pasteCols);
            const nextRows = [...rows];
            const usedRids = new Set(nextRows.map((r) => r.rid));
            for (let rowOffset = 0; rowOffset < fillRows; rowOffset += 1) {
                const targetIndex = selRect.r1 + rowOffset;
                while (nextRows.length <= targetIndex) {
                    // 不够就补用户造的空行：新行在出生地发号（源项目同口径）
                    const rid = newUserRid(usedRids);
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
            commitWithHistory(nextRows);
        },
        [columns.length, commitWithHistory, rows, selRect],
    );

    const clearSelection = useCallback(() => {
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

    // ── 键盘唯一实现（表格容器与输入法代理共用 —— 源项目 handleTableKey 逐句）──
    const handleTableKey = useCallback(
        (input: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; target: EventTarget | null }): boolean => {
            if (readOnly) return false;
            const target = input.target as HTMLElement | null;
            // 真编辑框里不抢键；输入法代理框（data-ime-proxy）除外（源项目实测坑）
            const editableEl = target?.closest?.("input,textarea,[contenteditable='true']");
            if (editableEl && !editableEl.hasAttribute("data-ime-proxy")) return false;
            const mod = input.ctrlKey || input.metaKey;
            if (mod && input.key.toLowerCase() === "z") {
                undoRows();
                return true;
            }
            if (mod && input.key.toLowerCase() === "c") {
                copySelection();
                return true;
            }
            if (input.key === "Delete" || input.key === "Backspace") {
                clearSelection();
                return true;
            }
            if (input.key === "Escape") {
                setAnchor(null);
                setSelEnd(null);
                return false;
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
            // 选中后直接打字 = 进入编辑并替换原值（英文/数字走这里；中文走输入法代理）
            if (!mod && !input.altKey && input.key.length === 1) {
                const position = anchor ?? { row: 0, col: 0 };
                if (!rows[position.row]) return false;
                startEditAt(position.row, position.col, input.key);
                return true;
            }
            return false;
        },
        [anchor, clearSelection, copySelection, moveSelection, readOnly, rows, startEditAt, undoRows],
    );

    // ── 输入法代理（源项目整块照搬：body 挂隐藏 input，只接管 td 上的点击）──
    const imePendingRef = useRef<CellPosition | null>(null);
    const imeCtxRef = useRef<{
        anchor: CellPosition | null;
        editing: EditState;
        startEditAt: ((row: number, col: number, value: string) => void) | null;
        handleTableKey: ((input: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; target: EventTarget | null }) => boolean) | null;
    }>({ anchor: null, editing: null, startEditAt: null, handleTableKey: null });
    useEffect(() => {
        imeCtxRef.current = { anchor, editing, startEditAt, handleTableKey };
    });

    useEffect(() => {
        const element = document.createElement("input");
        element.type = "text";
        element.autocomplete = "off";
        element.setAttribute("data-ime-proxy", "table");
        element.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;border:0;padding:0;margin:0;z-index:9999;";

        const onCompositionStart = () => {
            imePendingRef.current = imeCtxRef.current.anchor ?? null;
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
            if (!text) return; // 空上屏（取消）→ 什么都不做
            const target = pending ?? imeCtxRef.current.anchor;
            if (!target) return;
            imeCtxRef.current.startEditAt?.(target.row, target.col, text);
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (imeCtxRef.current.handleTableKey?.(event)) event.preventDefault();
        };
        element.addEventListener("compositionstart", onCompositionStart);
        element.addEventListener("compositionend", onCompositionEnd);
        element.addEventListener("keydown", onKeyDown);
        document.body.appendChild(element);

        const onDocClick = (event: MouseEvent) => {
            const target = event.target as HTMLElement | null;
            if (!target || typeof target.closest !== "function") return;
            if (target.closest("input,textarea,select,[contenteditable='true']")) return;
            // 只接管单元格上的点击（卡片按钮点了不抢 —— 源项目收窄过的口径）
            const cell = target.closest("td");
            if (!cell) return;
            const ctx = imeCtxRef.current;
            if (ctx.editing || !ctx.anchor) return;
            if (document.activeElement === element) return;
            // 代理挪到当前格下沿：否则输入法候选窗飘到屏幕左上角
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

        return () => {
            element.removeEventListener("compositionstart", onCompositionStart);
            element.removeEventListener("compositionend", onCompositionEnd);
            element.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("click", onDocClick, false);
            element.remove();
        };
        // 组件卸载即回收；同一页多个核对表各挂一个代理会重复接管焦点 ——
        // 源项目是单页单表场景，画布上同时只编辑一张表，卡片+全屏各一个实例时
        // 由「只在有 anchor 时接管」自然收敛，不影响正确性。
    }, []);

    // 焦点常驻补回（源项目：非编辑 + 有选中格 + 焦点彻底丢了才补，别的情况不抢）
    useEffect(() => {
        const ctx = imeCtxRef.current;
        if (ctx.editing || !ctx.anchor) return;
        const proxy = document.querySelector('[data-ime-proxy="table"]') as HTMLInputElement | null;
        if (!proxy || document.activeElement === proxy) return;
        const active = document.activeElement;
        if (active && active !== document.body) return;
        try {
            proxy.focus({ preventScroll: true });
        } catch {
            /* 忽略 */
        }
    });

    // ── 行多选 + 右键菜单（源项目 onRowHeadDown / openRowCtx 逐条）──
    const [selectedRows, setSelectedRows] = useState<Set<string>>(() => new Set());
    const rowShiftRef = useRef<string | null>(null);
    const [rowMenu, setRowMenu] = useState<{ x: number; y: number; rid: string } | null>(null);

    const handleRowHeadDown = useCallback(
        (event: React.MouseEvent<HTMLTableCellElement>, rid: string) => {
            if (event.button !== 0) return;
            event.stopPropagation();
            const clickedIndex = rows.findIndex((row) => row.rid === rid);
            if (clickedIndex < 0) return;
            if (event.shiftKey && rowShiftRef.current) {
                const anchorIndex = rows.findIndex((row) => row.rid === rowShiftRef.current);
                if (anchorIndex >= 0) {
                    const start = Math.min(anchorIndex, clickedIndex);
                    const end = Math.max(anchorIndex, clickedIndex);
                    setSelectedRows(new Set(rows.slice(start, end + 1).map((row) => row.rid)));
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
            setSelectedRows(new Set([rid]));
            rowShiftRef.current = rid;
        },
        [rows],
    );

    const targetRowIds = useCallback((fallbackRid: string) => (selectedRows.size > 0 ? [...selectedRows] : [fallbackRid]), [selectedRows]);

    const duplicateRow = useCallback(
        (rowIndex: number) => {
            const source = rows[rowIndex];
            if (!source) return;
            const used = new Set(rows.map((r) => r.rid));
            const copy: ReviewRow = { rid: newUserRid(used), c: [...source.c] };
            const nextRows = [...rows];
            nextRows.splice(rowIndex + 1, 0, copy);
            commitWithHistory(nextRows);
        },
        [commitWithHistory, rows],
    );

    const deleteRow = useCallback(
        (rowIndex: number) => {
            const target = rows[rowIndex];
            if (!target) return;
            commitWithHistory(rows.filter((row) => row.rid !== target.rid));
        },
        [commitWithHistory, rows],
    );

    const setVerified = useCallback(
        (rids: readonly string[], next: string[]) => {
            doc.updateNode(node.id, (cur) => withBusiness(cur, { role: "review", verifiedRids: next }));
            void rids;
        },
        [doc, node.id],
    );

    // ── 单元格统一外观与交互（源项目 cellProps 唯一出处）──
    const cellProps = (rowIndex: number, colIndex: number) => ({
        className: "review-cell",
        "data-cell": `${rowIndex}:${colIndex}`,
        onMouseDown: (event: React.MouseEvent<HTMLTableCellElement>) => {
            if (event.button !== 0) return;
            // 编辑框里的按下直接放行（划选文字 —— 源项目实测坑）
            if ((event.target as HTMLElement | null)?.closest("input")) return;
            event.stopPropagation();
            selectingRef.current = true;
            downPosRef.current = { x: event.clientX, y: event.clientY };
            setAnchor({ row: rowIndex, col: colIndex });
            setSelEnd({ row: rowIndex, col: colIndex });
            const clicked = rows[rowIndex];
            if (clicked) setEditing(null);
            focusTable();
        },
        onMouseEnter: () => {
            if (selectingRef.current) setSelEnd({ row: rowIndex, col: colIndex });
        },
    });

    const inSelection = (rowIndex: number, colIndex: number) =>
        !!selRect && rowIndex >= selRect.r1 && rowIndex <= selRect.r2 && colIndex >= selRect.c1 && colIndex <= selRect.c2;

    const cfgWidths = tableConfigOf(node).columnWidths as (number | string | null)[] | undefined;
    const widthOf = (i: number) => Number(cfgWidths?.[i] ?? 96) || 96;

    return (
        <div
            ref={tableWrapRef}
            className={["table-node-grid", "scrollable", "review-table-editor", variant === "fullscreen" ? "review-table-fullscreen" : "", rootClassName ?? ""].filter(Boolean).join(" ")}
            tabIndex={0}
            data-canvas-shortcuts-ignore=""
            onKeyDown={(event) => {
                if (handleTableKey(event)) event.preventDefault();
            }}
            onPaste={(event) => {
                if (readOnly) return;
                const text = event.clipboardData?.getData("text/plain") ?? "";
                if (!text) return;
                event.preventDefault();
                applyPastedText(text);
            }}
            /**
             * 手势归属（源项目口径）：只拦"有交互内容"的按下（td/th/input/button）；
             * 表格空白处放行冒泡给卡片 = 抓手拖节点。
             */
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
                }
            }}
            {...V}
        >
            <table className="review-table" style={{ width: `${ROW_HEAD_W + columns.reduce((a, _c, i) => a + widthOf(i), 0) + ACTIONS_W}px` }} {...V}>
                <colgroup {...V}>
                    <col style={{ width: ROW_HEAD_W }} {...V} />
                    {columns.map((column, i) => (
                        <col key={column.key} style={{ width: widthOf(i) }} {...V} />
                    ))}
                    <col style={{ width: ACTIONS_W }} {...V} />
                </colgroup>
                <thead {...V}>
                    <tr {...V}>
                        <th className="review-row-head" {...V}>
                            #
                        </th>
                        {columns.map((column) => (
                            <th key={column.key} className="review-col-head" title={column.zh} {...V}>
                                <span className="table-head-label" {...V}>
                                    {column.zh}
                                </span>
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
                                    核对表还没有行 —— 连一张 DXF 图纸（自动解析），或从图片识别后同步过来。
                                </div>
                            </td>
                        </tr>
                    ) : (
                        rows.map((row, rowIndex) => {
                            const verified = isRowVerified(verifiedRids, row.rid);
                            return (
                                <tr
                                    key={row.rid}
                                    data-rid={row.rid}
                                    data-verified={verified ? "1" : undefined}
                                    className={selectedRows.has(row.rid) ? "review-row-selected" : ""}
                                    onClick={() => {
                                        // 点行 = 焦点换行不换列（源项目：焦点只有一个出口）
                                        if (anchor) setAnchor({ row: rowIndex, col: anchor.col });
                                    }}
                                    onContextMenu={(event) => {
                                        if (readOnly) return;
                                        event.preventDefault();
                                        event.stopPropagation();
                                        if (!selectedRows.has(row.rid)) {
                                            setSelectedRows(new Set([row.rid]));
                                            rowShiftRef.current = row.rid;
                                        }
                                        // 贴边夹取（源项目：菜单不会被屏幕边裁掉）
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
                                        style={verified ? { color: VERIFIED_ROW_COLOR } : undefined}
                                        onMouseDown={(event) => handleRowHeadDown(event, row.rid)}
                                        {...V}
                                    >
                                        {rowIndex + 1}
                                    </td>
                                    {columns.map((column, colIndex) => {
                                        const value = row.c[colIndex] ?? "";
                                        const isEditing = editing?.rid === row.rid && editing?.col === colIndex;
                                        const suggestions = isEditing ? candidatesFor(vocab, colIndex, editing.value) : [];
                                        return (
                                            <td
                                                key={column.key}
                                                {...cellProps(rowIndex, colIndex)}
                                                className={["review-cell", inSelection(rowIndex, colIndex) ? "review-cell-selected" : "", verified ? "review-cell-verified" : ""]
                                                    .filter(Boolean)
                                                    .join(" ")}
                                                title={value}
                                                onDoubleClick={(event) => {
                                                    if (readOnly) return;
                                                    if (Date.now() < suppressDblRef.current) return;
                                                    // 锁定行不许编辑：走统一入口 startEditAt（它一处拦住
                                                    // 只读/锁定/留白行 —— 源项目「三条编辑入口全走一处」的口径；
                                                    // 实测曾漏拦双击，已收口）
                                                    startEditAt(rowIndex, colIndex, value, caretOffsetFromPoint(event.clientX, event.clientY));
                                                    setSuggestIndex(-1);
                                                }}
                                                {...V}
                                            >
                                                {isEditing ? (
                                                    <div className="review-edit-wrap" {...V}>
                                                        <input
                                                            autoFocus
                                                            ref={editInputRef}
                                                            className="review-edit-input"
                                                            style={{ userSelect: "text", WebkitUserSelect: "text" }}
                                                            value={editing.value}
                                                            onMouseDown={(event) => event.stopPropagation()}
                                                            onChange={(event) => {
                                                                setEditing({ ...editing, value: event.target.value });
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
                                                                        if (picked && (suggestIndex >= 0 || enterCompletes(picked, editing.value))) {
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
                                                                if (event.key === "Escape") setEditing(null);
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
            {/* 末尾留白：不是行（源项目口径：没有 tr/td 语义，按下冒泡=拖节点） */}
            <div aria-hidden style={{ height: TAIL_BLANK_ROWS * ROW_HEIGHT_PX }} {...V} />

            {/* 行右键菜单：Portal 挂 body（画布 transform 会让 fixed 包含块变形 —— 源项目实测坑） */}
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
                                      let next = [...rows];
                                      const used = new Set(next.map((r) => r.rid));
                                      for (let i = next.length - 1; i >= 0; i -= 1) {
                                          if (!targets.has(next[i].rid)) continue;
                                          const rid = newUserRid(used);
                                          used.add(rid);
                                          next.splice(i + 1, 0, { rid, c: [...next[i].c] });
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
                                      let next = [...rows];
                                      const used = new Set(next.map((r) => r.rid));
                                      for (let i = next.length - 1; i >= 0; i -= 1) {
                                          if (!targets.has(next[i].rid)) continue;
                                          const rid = newUserRid(used);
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
                                  className={isRowVerified(verifiedRids, rowMenu.rid) ? "on" : ""}
                                  onClick={() => {
                                      setVerified(targetRowIds(rowMenu.rid), toggleRowsVerified(verifiedRids, targetRowIds(rowMenu.rid)));
                                      setRowMenu(null);
                                  }}
                              >
                                  {isRowVerified(verifiedRids, rowMenu.rid) ? "取消标记（解锁）" : "标记（锁定行）"}
                              </button>
                              <div className="review-menu-sep" />
                              <button
                                  type="button"
                                  role="menuitem"
                                  className="danger"
                                  onClick={() => {
                                      const targets = new Set(targetRowIds(rowMenu.rid));
                                      commitWithHistory(rows.filter((row) => !targets.has(row.rid)));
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
    );
}

/** 表头文案（全屏工具栏等处复用，避免第二处手写 12 列名） */
export const REVIEW_TABLE_HEADERS = REVIEW_HEADERS;
