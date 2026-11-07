/**
 * 材料配置表 —— 资产库页里的「材料清单字典」视图。
 *
 * 【为什么放这】用户口径 2026-11-07：
 *   「后端都有表的，不用重复建表，前端表就这个页面改造」
 *   —— 数据源 = 后端现成的 GET /api/v2/materials（materialsController），
 *   前端只做只读展示；核对表的「材料补全」用的就是同一份数据（material-store.ts），
 *   一处真相，不另建表、不本地编辑。
 *
 * 【样式】视觉基线 = 标的 .table-node-grid（核对表编辑内核同一套：
 *   表头底色、边框、字号、滚动条都由既有 CSS 规则承担），
 *   增量类只加 .material-table-* 前缀，颜色全走我们项目令牌。
 */
import { useEffect, useState } from "react";
import { V } from "@/shared/scopes";
import { getMaterialRules } from "../editor/business/table/material-store";
import type { MaterialRule } from "../platform/backend";

/** 列口径与核对表一致（类别/名称是查表键；其余是补全目标） */
const COLS: { key: keyof MaterialRule; label: string; w: number }[] = [
    { key: "category", label: "类别", w: 110 },
    { key: "name", label: "名称", w: 160 },
    { key: "subPart", label: "子部件名称", w: 150 },
    { key: "remarks", label: "备注", w: 180 },
    { key: "utilization", label: "利用率", w: 80 },
    { key: "unitPrice", label: "单价", w: 80 },
];

export function MaterialConfigTable() {
    const [rules, setRules] = useState<MaterialRule[] | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let alive = true;
        getMaterialRules()
            .then((list) => {
                if (!alive) return;
                setRules(list);
                // 空数组且未登录 → 给出可读提示（getMaterialRules 把失败吞成空表）
                if (!list.length) setError(null);
            })
            .catch((e) => {
                if (!alive) return;
                setError(e instanceof Error ? e.message : String(e));
            });
        return () => {
            alive = false;
        };
    }, []);

    if (error) {
        return (
            <div className="material-table-wrap" {...V}>
                <div className="material-table-note" {...V}>
                    材料配置表读不到后端（{error}）。登录或后端可用后刷新本页即可。
                </div>
            </div>
        );
    }
    if (rules === null) {
        return (
            <div className="material-table-wrap" {...V}>
                <div className="material-table-note" {...V}>
                    正在读取材料清单…
                </div>
            </div>
        );
    }

    return (
        <div className="material-table-wrap table-node-grid scrollable" {...V}>
            <div className="material-table-head" {...V}>
                <b {...V}>材料配置表</b>
                <small {...V}>
                    后端材料清单（{rules.length} 条）· 核对表改「类别/名称」时按这张字典自动补 子部件/备注/利用率/单价
                </small>
            </div>
            {rules.length === 0 ? (
                <div className="material-table-note" {...V}>
                    材料清单还是空的 —— 在业务后端导入材料数据后，这里与核对表的自动补全会同时生效。
                </div>
            ) : (
                <table className="material-table" {...V}>
                    <colgroup {...V}>
                        {COLS.map((c) => (
                            <col key={c.key} style={{ width: c.w }} {...V} />
                        ))}
                    </colgroup>
                    <thead {...V}>
                        <tr {...V}>
                            {COLS.map((c) => (
                                <th key={c.key} {...V}>
                                    <span className="table-head-label" {...V}>
                                        {c.label}
                                    </span>
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody {...V}>
                        {rules.map((rule) => (
                            <tr key={rule.id} {...V}>
                                {COLS.map((c) => (
                                    <td key={c.key} title={String(rule[c.key] ?? "")} {...V}>
                                        <span className="review-cell-value" {...V}>
                                            {String(rule[c.key] ?? "") || <span className="review-cell-dash" {...V}>-</span>}
                                        </span>
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </div>
    );
}
