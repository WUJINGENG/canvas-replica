/**
 * DXF 相关类型 —— 承接源项目 `@/types/canvas` 与 `@/lib/review-rows` 的引用。
 *
 * 【为什么单独一个文件】
 *   移植时把源项目 `dxf/part-link.ts`、`dxf/use-dxf-parts.ts` 里
 *   `from "@/types/canvas"` 的 import 指向本文件，**不改源文件里的任何逻辑行**，
 *   只改依赖指向。
 *
 * 【字段口径照抄源项目 types/canvas.ts L245-266（metadata.dxf）】
 *   · fileName        原始文件名
 *   · path            后端附件仓库相对路径（attachments/<账号id>/<文件名>-<sha1前16位>.dxf）
 *                     几何不进画布文档，打开时按 path 取回原文重解析
 *   · sourceSha256    源文件字节指纹（判断"是不是当初那份图纸"）
 *   · parserVersion   解析口径版本（口径变了要 +1）
 *   · rows            12 列行（与核对表同结构，rid 稳定）
 *   · partIds         与 rows 一一对应的轮廓序号（重数据索引，不存几何）
 *   · pieceKeys       与 rows 一一对应的**裁片稳定身份**（几何身份，顺序变了也不变）
 */
import type { ReviewRow } from "../reviewRows";

/** metadata.dxf 的结构（照抄源项目 types/canvas.ts L245-266） */
export type CanvasNodeMetadataDxf = {
    fileName: string;
    /**
     * 原始图纸在**后端附件仓库**的相对路径。
     * 几何不进画布文档，打开时按此路径取回原文重新解析。
     */
    path?: string;
    /** 源文件字节指纹（判断"是不是当初那份图纸"） */
    sourceSha256: string;
    /** 解析口径版本（口径变了要 +1，便于判断结果差异来源） */
    parserVersion: string;
    /** 12 列行（与核对表同结构，rid 稳定） */
    rows: Array<{ rid: string; c: string[]; box?: [number, number, number, number]; edited?: boolean; locked?: boolean }>;
    /** 与 rows 一一对应的轮廓序号（重数据索引，不存几何） */
    partIds?: number[];
    /** 与 rows 一一对应的裁片稳定身份（几何身份：pieceId 或 pieceId#出现序号） */
    pieceKeys?: string[];
};

/** 节点 metadata（照抄源项目 CanvasNodeMetadata 的必要子集） */
export type CanvasNodeMetadata = {
    status?: string;
    errorDetails?: string;
    /** DXF 节点的数据 */
    dxf?: CanvasNodeMetadataDxf;
    [k: string]: unknown;
};

/** 节点类型 id */
export type CanvasNodeTypeId = string;

/** 画布节点（照抄源项目 CanvasNodeData 的必要子集） */
export type CanvasNodeData = {
    id: string;
    type: CanvasNodeTypeId;
    title: string;
    position: { x: number; y: number };
    width: number;
    height: number;
    metadata?: CanvasNodeMetadata;
};

/** 行类型再导出（方便调用方只引本文件） */
export type { ReviewRow };
