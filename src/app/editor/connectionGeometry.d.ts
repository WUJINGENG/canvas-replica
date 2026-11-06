/**
 * 连线几何的类型声明 —— 实现见 connectionGeometry.js（移植自源码，公式一字未改）。
 * 来源行号：_w L66624 / r0 L66641 / u0 L66647 / TC L66701 / cx L61159 / ms L6766
 *          谓词 Gi L52712 / Ss L54367 / Ii L58427 / To L56520 / II L57997 / Lp L58001 / Nt L56492 / zi L56486
 */

export type GeoCard = {
    id: string;
    kind?: string;
    nodeType?: string;
    appId?: string;
    x: number;
    y: number;
    w: number;
    h: number;
    inputs?: unknown[];
    result?: unknown;
    pluginDefinition?: { inputs?: { id: string }[]; outputs?: { id: string }[] } | null;
};

export type GeoCtx = {
    /** 源码 rn(t) */
    visualH: (card: GeoCard) => number;
    /** 源码 Kn(t)：表格输入通道 */
    channelsOf?: (card: GeoCard) => { id: string }[];
    /** 源码 Nc 格口 DOM 实测；缺省 null 表示未命中（走 u0 后续分支） */
    cellRectOf?: (
        key: string,
    ) => {
        cellLeft: number;
        cellTop: number;
        cellWidth: number;
        cellHeight: number;
        cardLeft: number;
        cardTop: number;
        cardWidth: number;
    } | null;
};

export function parseCellPort(portId?: string): { channelId: string; row: number } | null;
export function isColorRestore(card: GeoCard): boolean;
export function isMosaic(card: GeoCard): boolean;
export function isImageCompare(card: GeoCard): boolean;
export function pluginDefinition(card: GeoCard): { inputs?: { id: string }[]; outputs?: { id: string }[] } | null;
export function isGenerator(card: GeoCard): boolean;
export function zi(card: GeoCard): unknown;
export function toGeoCard(node: { id: string; kind?: string; nodeType?: string; appId?: string; x: number; y: number; w: number; h: number; inputs?: unknown[]; result?: unknown; pluginDefinition?: { inputs?: { id: string }[]; outputs?: { id: string }[] } | null } | null | undefined): GeoCard | null;
export function acceptsInput(card: GeoCard): boolean;
export function producesOutput(card: GeoCard): boolean;
export function portOffset(
    card: GeoCard,
    portId: string | undefined,
    dir: "input" | "output",
    visualH: (c: GeoCard) => number,
): number;
export function outputAnchor(card: GeoCard, portId: string | undefined, visualH: (c: GeoCard) => number): { x: number; y: number };
export function inputAnchor(card: GeoCard, portId: string | undefined, ctx: GeoCtx): { x: number; y: number };
export function connectionPath(
    fromCard: GeoCard | null,
    toCard: GeoCard | null,
    toPort: string | undefined,
    fromPort: string | undefined,
    ctx: GeoCtx,
): string;
export function connectionMidpoint(
    conn: { from: string; to: string; fromPort?: string; toPort?: string },
    cardById: (id: string) => GeoCard | null,
    ctx: GeoCtx,
): { x: number; y: number };
/** 正向 draft 路径（源码 d0 L66714） */
export function draftForward(fromCard: GeoCard | null, fromPort: string | undefined, pointerX: number, pointerY: number, visualH: (c: GeoCard) => number): string;
/** 反向 draft 路径（源码 eN） */
export function draftReverse(toCard: GeoCard | null, toPort: string | undefined, pointerX: number, pointerY: number, ctx: GeoCtx): string;
/** isMidjourney L51738 */
export function isMidjourney(card: GeoCard): boolean;
/** Fa L51741：protocolParams[key] 字符串化（null/空 → fallback） */
export function protocolParamString(card: { params?: { protocolParams?: Record<string, unknown> } }, key: string, fallback?: string): string;
/** fi L62383 / Gt L56495 */
export function fi(card: GeoCard): "video" | "image";
export function Gt(card: GeoCard): "audio" | "video" | "image";
/** Ir L60647：图片输出列表（group 分支未实现，返回空） */
export function imageOutputs(card: GeoCard): { kind: "image"; [k: string]: unknown }[];

/** br L60450：输入项是否仍由上游连接提供（group 分支未定位 → false） */
export function br(card: GeoCard, item: { nodeId?: string }, helpers: { connections: () => { to: string; from: string }[]; nodeById: (id: string) => GeoCard | undefined }): boolean;

/** Go L46521：缩略图地址（Iu/up 未注入时取 url 原值） */
export function Go(item: { nodeId?: string; url?: string } | null | undefined, resolve?: (nodeId: string) => string): string;

/** findResultGroup L50697 / iJ L32144：找到接管本生成节点结果的「生成结果」组卡 */
export function findResultGroup(document: { cards: GeoCard[]; connections: { from: string; to: string }[] }, cardId: string): GeoCard | undefined;
/** rL L57423：源码 `C.value ? findResultGroup(C.value, t.id) : undefined` */
export function rL(card: GeoCard, document?: { cards: GeoCard[]; connections: { from: string; to: string }[] }): GeoCard | undefined;
/** Un L56504：算比例用的媒体（document 可选，传入后才能判 rL 子条件） */
export function Un(card: GeoCard, document?: { cards: GeoCard[]; connections: { from: string; to: string }[] }): { kind?: string; w?: number; h?: number; url?: string; nodeId?: string } | null;

/** kr L60523：卡片可被下游引用的文本（k7 未定位 → prompt 退化取原文） */
export function kr(card: GeoCard, helpers: { connections: () => { to: string; from: string }[]; nodeById: (id: string) => GeoCard | undefined; groupChildren?: (card: GeoCard) => GeoCard[]; tableRows?: (card: GeoCard) => string[][] }, seen?: Set<string>): string;
