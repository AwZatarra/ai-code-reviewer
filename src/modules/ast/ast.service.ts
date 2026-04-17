import { parse } from "@babel/parser";
import traverse from "@babel/traverse";
import type { File } from "@babel/types";
import type { AstSymbolInfo, ParsedFileAst } from "./ast.types.js";

export class AstService {
  parseFile(filePath: string, sourceCode: string): ParsedFileAst | null {
    const language = this.detectLanguage(filePath);
    if (!language) {
      return null;
    }

    const ast = parse(sourceCode, {
      sourceType: "unambiguous",
      errorRecovery: true,
      plugins: [
        "typescript",
        "jsx",
        "classProperties",
        "decorators-legacy"
      ]
    }) as File;

    const symbols: AstSymbolInfo[] = [];

    traverse(ast, {
      FunctionDeclaration(path) {
        const node = path.node;
        if (!node.id?.name || !node.loc) return;

        symbols.push({
          type: "function",
          name: node.id.name,
          startLine: node.loc.start.line,
          endLine: node.loc.end.line
        });
      },

      ClassDeclaration(path) {
        const node = path.node;
        if (!node.id?.name || !node.loc) return;

        symbols.push({
          type: "class",
          name: node.id.name,
          startLine: node.loc.start.line,
          endLine: node.loc.end.line
        });
      },

      ClassMethod(path) {
        const node = path.node;
        if (!node.loc) return;

        let methodName = "anonymous";

        if (node.key.type === "Identifier") {
          methodName = node.key.name;
        } else if (node.key.type === "StringLiteral") {
          methodName = node.key.value;
        }

        symbols.push({
          type: "method",
          name: methodName,
          startLine: node.loc.start.line,
          endLine: node.loc.end.line
        });
      }
    });

    return {
      filePath,
      language,
      symbols
    };
  }

  private detectLanguage(filePath: string): "typescript" | "javascript" | null {
    if (
      filePath.endsWith(".ts") ||
      filePath.endsWith(".tsx")
    ) {
      return "typescript";
    }

    if (
      filePath.endsWith(".js") ||
      filePath.endsWith(".jsx") ||
      filePath.endsWith(".mjs") ||
      filePath.endsWith(".cjs")
    ) {
      return "javascript";
    }

    return null;
  }
}