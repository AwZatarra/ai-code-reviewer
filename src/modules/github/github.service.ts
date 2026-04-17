import { GithubClient } from "./github.client.js";
import type {
  GithubPullRequestContext,
  GithubPullRequestWebhookPayload
} from "./github.types.js";

export class GithubService {
  constructor(private readonly githubClient: GithubClient) {}

  async buildPullRequestContextFromWebhook(
    payload: GithubPullRequestWebhookPayload
  ): Promise<GithubPullRequestContext> {
    const owner = payload.repository.owner.login;
    const repo = payload.repository.name;
    const repoFullName = payload.repository.full_name;
    const pullRequestNumber = payload.pull_request.number;

    const [prDetails, changedFiles] = await Promise.all([
      this.githubClient.getPullRequest(owner, repo, pullRequestNumber),
      this.githubClient.listPullRequestFiles(owner, repo, pullRequestNumber)
    ]);

    return {
      repoFullName,
      owner,
      repo,
      pullRequestNumber,
      title: prDetails.title,
      body: prDetails.body,
      htmlUrl: prDetails.html_url,
      diffUrl: prDetails.diff_url,
      changedFiles,
      prDetails
    };
  }
}