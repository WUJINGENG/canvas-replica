// name-category.d.ts —— 给 business/dxf/name-category.js 补类型
// 从文件名推断「类别 / 名称」；字段含义见 name-category.js 内注释。

export declare function detectFromFileName(fileName: string): { category: string; name: string };
