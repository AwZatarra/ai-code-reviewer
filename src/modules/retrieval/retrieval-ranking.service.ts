import type { PullRequestReviewContext } from "../review/review-context.types.js";
import type { RetrievedHistoricalFinding } from "./retrieval.types.js";

interface RankedHistoricalFinding extends RetrievedHistoricalFinding {
  heuristicScore: number;
  relevanceReasons: string[];
}

export class RetrievalRankingService {
  rankFindings(
    currentContext: PullRequestReviewContext,
    historicalFindings: RetrievedHistoricalFinding[]
  ): RetrievedHistoricalFinding[] {
    const ranked = historicalFindings.map((finding) =>
      this.rankSingleFinding(currentContext, finding)
    );

    ranked.sort((a, b) => {
      if ((b.heuristicScore ?? 0) !== (a.heuristicScore ?? 0)) {
        return (b.heuristicScore ?? 0) - (a.heuristicScore ?? 0);
      }

      return new Date(b.feedbackCreatedAt).getTime() - new Date(a.feedbackCreatedAt).getTime();
    });

    return ranked;
  }

  private rankSingleFinding(
    currentContext: PullRequestReviewContext,
    finding: RetrievedHistoricalFinding
  ): RankedHistoricalFinding {
    let score = 0;
    const reasons: string[] = [];

    const reviewableFiles = currentContext.reviewableFiles;

    for (const file of reviewableFiles) {
      if (file.filePath === finding.file) {
        score += 10;
        reasons.push("same_file");
      }

      const currentDir = this.getDirectory(file.filePath);
      const historicalDir = this.getDirectory(finding.file);

      if (currentDir && historicalDir && currentDir === historicalDir) {
        score += 4;
        reasons.push("same_directory");
      }

      const sameTypeSymbols = file.symbols.some((symbol) =>
        finding.title.toLowerCase().includes(symbol.name.toLowerCase())
      );

      if (sameTypeSymbols) {
        score += 3;
        reasons.push("symbol_name_overlap");
      }
    }

    if (
      currentContext.reviewableFiles.some((file) =>
        file.patch?.toLowerCase().includes(finding.file.split("/").pop()?.toLowerCase() ?? "")
      )
    ) {
      score += 2;
      reasons.push("patch_mentions_similar_target");
    }

    if (finding.type === "bug") {
      score += 1;
      reasons.push("bug_priority");
    }

    return {
      ...finding,
      heuristicScore: score,
      relevanceScore: score,
      relevanceReasons: [...new Set(reasons)]
    };
  }

  private getDirectory(filePath: string): string {
    const parts = filePath.split("/");
    if (parts.length <= 1) {
      return "";
    }

    return parts.slice(0, -1).join("/");
  }
}