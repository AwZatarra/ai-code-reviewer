import { AstService } from "../ast/ast.service.js";
import type { GithubClient } from "../github/github.client.js";
import type { GithubPullRequestContext, GithubPullRequestFile } from "../github/github.types.js";
import type { PullRequestReviewContext, ReviewableFileContext } from "./review-context.types.js";

export class ReviewContextService {
  constructor(
    private readonly githubClient: GithubClient,
    private readonly astService: AstService
  ) {}

  async build(prContext: GithubPullRequestContext): Promise<PullRequestReviewContext> {
    const reviewableFiles: ReviewableFileContext[] = [];
    const skippedFiles: Array<{ filePath: string; reason: string }> = [];

    for (const file of prContext.changedFiles) {
      if (!this.isSupportedFile(file)) {
        skippedFiles.push({
          filePath: file.filename,
          reason: "unsupported_file_type"
        });
        continue;
      }

      if (file.status === "removed") {
        skippedFiles.push({
          filePath: file.filename,
          reason: "removed_file"
        });
        continue;
      }

      try {
        const fileContent = await this.githubClient.getFileContent(
          prContext.owner,
          prContext.repo,
          file.filename,
          prContext.prDetails.head.sha
        );

        const parsed = this.astService.parseFile(file.filename, fileContent.content);

        reviewableFiles.push({
          filePath: file.filename,
          status: file.status,
          additions: file.additions,
          deletions: file.deletions,
          changes: file.changes,
          patch: file.patch,
          symbols: parsed?.symbols ?? [],
          sourceCode: fileContent.content
        });
      } catch {
        skippedFiles.push({
          filePath: file.filename,
          reason: "failed_to_fetch_or_parse"
        });
      }
    }

    return {
      repoFullName: prContext.repoFullName,
      owner: prContext.owner,
      repo: prContext.repo,
      pullRequestNumber: prContext.pullRequestNumber,
      title: prContext.title,
      description: prContext.body,
      htmlUrl: prContext.htmlUrl,
      diffUrl: prContext.diffUrl,
      baseRef: prContext.prDetails.base.ref,
      baseSha: prContext.prDetails.base.sha,
      headRef: prContext.prDetails.head.ref,
      headSha: prContext.prDetails.head.sha,
      reviewableFiles,
      skippedFiles
    };
  }

  private isSupportedFile(file: GithubPullRequestFile): boolean {
    return (
      file.filename.endsWith(".ts") ||
      file.filename.endsWith(".tsx") ||
      file.filename.endsWith(".js") ||
      file.filename.endsWith(".jsx") ||
      file.filename.endsWith(".mjs") ||
      file.filename.endsWith(".cjs")
    );
  }
}