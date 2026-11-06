// piece-id.d.ts —— 给 business/dxf/piece-id.js 补类型
// 裁片几何身份（内容哈希）；字段含义见 piece-id.js 内注释。

import type { DxfPart } from "./parts";

/** 几何内容身份：12 位十六进制短哈希 */
export declare function geometryDigestOf(part: DxfPart): string;

/** 裁片几何身份（pieceId） */
export declare function pieceIdOf(part: DxfPart): string;

/** 裁片引用（pieceId 或 pieceId#出现序号） */
export declare function pieceRefOf(fileName: string, pieceId: string, occurrence?: number): string;

/** 解析裁片引用 */
export declare function parsePartRef(ref: string): { pieceId: string; occurrence: number } | null;

/** 给一组裁片分配 pieceId / pieceOccurrence */
export declare function assignPieceIds(parts?: DxfPart[]): DxfPart[];

/** 源文件内容指纹 */
export declare function sourceDigestOf(input: Uint8Array | ArrayBuffer | string): string;
