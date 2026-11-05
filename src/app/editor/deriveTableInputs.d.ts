/** 表格 inputs 派生（移植源码 Tf L59741–59905；调用时机对应 Op L60796 → Xi 第 11 步） */
export type DeriveCard = {
    id: string;
    kind?: string;
    nodeType?: string;
    appId?: string;
    inputs?: any[];
    result?: any;
    textResult?: { text?: string } | null;
    params?: { protocolParams?: Record<string, any> } & Record<string, any>;
};
export type DeriveCtx = { cards: DeriveCard[]; connections: { to: string; from: string; toPort?: string; kind?: string }[] };
export type DeriveHelpers = {
    /** 表格配置读取（唯一口径由调用方给：复刻的 tableModel.tableConfigOf） */
    configOf: (c: DeriveCard) => { columns: string[]; rows: string[][]; [k: string]: unknown };
    /** 输入通道读取（同上：tableModel.inputChannelsOf） */
    channelsOf: (c: DeriveCard) => { id: string; mode?: string; items?: unknown[] }[];
    isImageCompare: (c: DeriveCard) => boolean;
    isMosaic: (c: DeriveCard) => boolean;
    isColorRestore: (c: DeriveCard) => boolean;
    isGenerator: (c: DeriveCard) => boolean;
};
export function deriveTableInputs(node: DeriveCard, ctx: DeriveCtx | null, helpers: DeriveHelpers): { changed: boolean; node: DeriveCard };
export function tableConfigOfNode(node: DeriveCard, helpers?: Partial<DeriveHelpers>): { columns: string[]; rows: string[][]; [k: string]: unknown };
export function channelsOfNode(node: DeriveCard, helpers?: Partial<DeriveHelpers>): { id: string; mode?: string; items?: unknown[] }[];
/** 源码 to(t) L60502：卡片输出项 */
export function cardOutput(card: DeriveCard, helpers: DeriveHelpers): unknown;
