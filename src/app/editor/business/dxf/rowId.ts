/**
 * dxf/rowId.ts —— DXF 行身份的**唯一生成器**（设计：docs/DXF行身份统一-设计与改动.md）
 *
 * 规则：DXF 卡真身 `business.rows[i].rid = dxfRowIdOf(图纸 sha256, i)`。
 *   · 解析时用它发号（dxf-business.ts）
 *   · 下游 producer **原样转发真身 rid**，不再自己算（flow/producers.ts dxfProducer）
 *   · 老核对表 `dxf-<n>` 归位用它（flow/derivers/review.ts）
 *   · Agent 直建核对表 `newTaskRow(columns, sha, i)` 与它逐字相同（同一个 ridOfTaskRow + 完整 sha）
 *
 * 为什么是**完整 sha**：下游已落库的全部引用（核对表行、用料表行、轮廓 partRowId、用量账本）
 *   用的都是完整 sha 这一套。2026-11-25 之前真身用的是 sha 前 8 位 → 两套 rid 永不相等，
 *   导致选中联动失效、核对表编辑写不回真身、提交时真身行被整批追加。
 */
import { ridOfTaskRow } from "../../nodes/table/tableModel";

/** DXF 第 index 个裁片行的身份（全项目唯一口径）*/
export function dxfRowIdOf(sha256: string, index: number): string {
    return ridOfTaskRow(String(sha256 ?? ""), index);
}

/**
 * 2026-11-25 之前真身的旧号（sha 前 8 位做种子）。
 * ⚠ **只给载入迁移识别老数据用**（business/migrate.ts migrateDxfRowIds），任何新代码不得用它发号。
 */
export function legacyDxfRowIdOf(sha256: string, index: number): string {
    return ridOfTaskRow(String(sha256 ?? "").slice(0, 8), index);
}
