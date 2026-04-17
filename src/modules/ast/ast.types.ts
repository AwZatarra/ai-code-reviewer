export type AstSymbolType = "function" | "class" | "method";

export interface AstSymbolInfo {
  type: AstSymbolType;
  name: string;
  startLine: number;
  endLine: number;
}

export interface ParsedFileAst {
  filePath: string;
  language: "typescript" | "javascript";
  symbols: AstSymbolInfo[];
}