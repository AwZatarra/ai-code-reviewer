import { env } from "../../config/env.js";
import { AppError } from "../../shared/errors/app-error.js";
import type {
  GithubPullRequestDetails,
  GithubPullRequestFile
} from "./github.types.js";
import type { GithubFileContent } from "./github.file-content.js";

interface GithubContentApiResponse {
  content: string;
  encoding: string;
  path: string;
}

interface GithubIssueCommentResponse {
  id: number;
  html_url: string;
  body: string;
}

export class GithubClient {
  private readonly baseUrl = env.GITHUB_API_BASE_URL;
  private readonly token = env.GITHUB_TOKEN;

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${this.token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        ...(init?.headers ?? {})
      }
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new AppError({
        message: `GitHub API request failed: ${response.status}`,
        statusCode: 502,
        code: "GITHUB_API_ERROR",
        details: {
          path,
          status: response.status,
          body: errorBody
        }
      });
    }

    return (await response.json()) as T;
  }

  async getPullRequest(owner: string, repo: string, pullNumber: number): Promise<GithubPullRequestDetails> {
    return this.request<GithubPullRequestDetails>(`/repos/${owner}/${repo}/pulls/${pullNumber}`);
  }

  async listPullRequestFiles(owner: string, repo: string, pullNumber: number): Promise<GithubPullRequestFile[]> {
    return this.request<GithubPullRequestFile[]>(`/repos/${owner}/${repo}/pulls/${pullNumber}/files?per_page=100`);
  }

  async getFileContent(
    owner: string,
    repo: string,
    path: string,
    ref: string
  ): Promise<GithubFileContent> {
    const encodedPath = path
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");

    const result = await this.request<GithubContentApiResponse>(
      `/repos/${owner}/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(ref)}`
    );

    const decodedContent =
      result.encoding === "base64"
        ? Buffer.from(result.content, "base64").toString("utf8")
        : result.content;

    return {
      path: result.path,
      content: decodedContent,
      encoding: result.encoding
    };
  }

    async createIssueComment(
    owner: string,
    repo: string,
    issueNumber: number,
    body: string
  ): Promise<GithubIssueCommentResponse> {
    return this.request<GithubIssueCommentResponse>(
      `/repos/${owner}/${repo}/issues/${issueNumber}/comments`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ body })
      }
    );
  }
}