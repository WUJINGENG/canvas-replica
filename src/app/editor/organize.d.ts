/** 一键整理（移植自源码 Qh，L41556–42045；逻辑体未改，仅改名 + 落位改收集 updates） */
export type OrganizeCard = {
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
    kind?: string;
    groupId?: string | null;
    params?: { protocolParams?: Record<string, unknown> };
};
export type OrganizeConnection = { from: string; to: string };
export type OrganizeResult = {
    ok: boolean;
    message: string;
    /** 位置更新（源码 Jh(be, x, y)） */
    updates?: Array<{ id: string; x: number; y: number }>;
};
export function organizeCanvas(
    selection: string[] | undefined,
    ctx: {
        cards: OrganizeCard[];
        connections: OrganizeConnection[];
        canEdit: boolean;
        visualH: (card: OrganizeCard) => number;
    },
): OrganizeResult;
