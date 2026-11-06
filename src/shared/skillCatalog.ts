/**
 * Skill 目录条目的**共享类型**（唯一声明处）。
 *
 * 【源码依据】
 *   GET /api/skill-agent-catalog 的响应形状：
 *     server/skillAgentRoutes.ts L18–L24（标的后端是可读 TS，不是反编译产物）
 *   画布侧读取字段的位置：
 *     _s()  L58548   e.enabled / e.builtin / e.kind
 *     yr()  L58551   e.group?.id / e.source.metadata.packId / e.builtin
 *     DI()  L58557   e.group?.name / e.source.metadata.packName
 *     lc()  L58582   e.id / e.name / e.description
 *
 * 只声明画布真正会读的字段；后端还返回 inputSchema 等，画布不读，故不声明。
 */
export type SkillCatalogItem = {
    id: string;
    name: string;
    description?: string;
    /** 服务器给的 "text"（功能 Skill）或 "procedure"（系统 Skill 库） */
    kind?: string;
    enabled?: boolean;
    /** 服务器统一给 false（连系统 Skill 库也给 false）→ 因此 builtin 判据不会把它们排除 */
    builtin?: boolean;
    group?: { id?: string; name?: string };
    source?: { metadata?: { packId?: string; packName?: string } };
};
