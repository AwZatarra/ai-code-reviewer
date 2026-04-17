import { GithubClient } from "./github.client.js";

export class GithubCommentService {
  constructor(private readonly githubClient: GithubClient) {}

  async publishIssueComment(params: {
    owner: string;
    repo: string;
    issueNumber: number;
    body: string;
  }) {
    return this.githubClient.createIssueComment(
      params.owner,
      params.repo,
      params.issueNumber,
      params.body
    );
  }
}