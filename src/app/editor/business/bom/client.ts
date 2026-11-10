/**
 * bom/client.ts —— 核算引擎调用（**唯一入口**，传输层）
 *
 * ══════════ 契约照抄后端原文，不自己发明 ══════════
 *   路由：CostPro-Backend-V2/src/routes/api.js:86  →  POST /api/costing/process（需登录）
 *   请求：costingController.js:17  →  { table1Data, scheme='A', batchSize=5 }
 *   校验：:26  →  scheme 只接受 'A' | 'B'，否则 400
 *   响应：:35-39  →  { success, message, data: { scheme, batchSize, valueData, bomData, anomalies, stats, errors } }
 *   只算不存：calculationService.js:191-192 注释原话「落库统一走 save-result」→ 我们不调那个口
 *
 * 【为什么这里不传 batchSize】
 *   用户 2026-11-10 口径：批次先不做。
 *   技术上安全：方案 B 的后处理签名是 `postProcessSummaryRowsB(valueRows)`（calculatorB.js:148），
 *   **根本没有 batchSize 形参**；而控制器默认值 5 正好等于源项目常量 COSTING_BATCH=5（constants/batch.js）。
 *   所以"不传"= 拿源项目的批次口径，不是我们偷懒。将来做方案 A 的精确工时时再显式传。
 */
import { requestBase } from "../../../platform/backend";
import type { CostingScheme } from "./bomModel";

/** BOM 单条（bom.js:121-132 逐字段）*/
export type BomItem = {
    index: number;
    system: string;
    process: string;
    category: string;
    name: string;
    desc: string;
    unit: string;
    quantity: number;
    price: number;
    amount: number;
};

/** 价格异常（bom.js:34-47 逐字段；severity 由差额与变异系数分三档）*/
export type PriceAnomaly = {
    category: string;
    name: string;
    desc: string;
    unit: string;
    system: string;
    process: string;
    priceRange: string;
    avgPrice: string;
    absoluteDiff: string;
    variation: string;
    occurrences: number;
    uniquePriceCount: number;
    allPrices: string;
    message: string;
    severity: "high" | "medium" | "low";
};

/** 逐行核算状态（calculationService.js:149-152）*/
export type CostingStat = {
    rowIndex: number;
    category: string;
    name: string;
    status: string;
    generatedRows: number;
};

/** 引擎报错（:113 数据验证 / :155 处理异常；rowIndex 见 table1.rowOfEngineRowIndex）*/
export type CostingError = {
    rowIndex: number;
    type: string;
    message: string;
};

export type CostingOutcome = {
    scheme: string;
    batchSize: number;
    /** 核算表（31 项/行，第 0 行是表头）。**只在内存里用**，不在画布上显示 */
    valueData: unknown[][];
    bomData: BomItem[];
    anomalies: PriceAnomaly[];
    stats: CostingStat[];
    errors: CostingError[];
};

/**
 * 跑一次核算。
 *
 * ⚠ 不做静默兜底（backend.ts 文件头第 16-18 行的既有规矩）：
 *   非 2xx 一律抛 CanvasApiError，由调用方（BOM 卡）显示错误。
 */
export async function runCosting(table1Data: string[][], scheme: CostingScheme): Promise<CostingOutcome> {
    const res = await requestBase<{ success: boolean; message?: string; data: CostingOutcome }>("/api", "/costing/process", {
        method: "POST",
        body: JSON.stringify({ table1Data, scheme }),
    });
    if (!res || !res.success || !res.data) {
        throw new Error(`核算失败：${res?.message || "后端没有返回结果"}`);
    }
    return res.data;
}
