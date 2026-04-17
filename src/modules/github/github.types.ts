export type GithubPullRequestWebhookAction =
  | "opened"
  | "synchronize"
  | "reopened"
  | "edited"
  | string;

export interface GithubRepositoryRef {
  full_name: string;
  owner: {
    login: string;
  };
  name: string;
}

export interface GithubPullRequestRef {
  number: number;
  title: string;
  body: string | null;
  html_url: string;
  diff_url: string;
}

export interface GithubPullRequestWebhookPayload {
  action: GithubPullRequestWebhookAction;
  repository: GithubRepositoryRef;
  pull_request: GithubPullRequestRef;
}

export interface GithubPullRequestFile {
  sha: string;
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  changes: number;
  patch?: string;
}

export interface GithubPullRequestDetails {
  number: number;
  title: string;
  body: string | null;
  state: string;
  html_url: string;
  diff_url: string;
  base: {
    ref: string;
    sha: string;
  };
  head: {
    ref: string;
    sha: string;
  };
}

export interface GithubPullRequestContext {
  repoFullName: string;
  owner: string;
  repo: string;
  pullRequestNumber: number;
  title: string;
  body: string | null;
  htmlUrl: string;
  diffUrl: string;
  changedFiles: GithubPullRequestFile[];
  prDetails: GithubPullRequestDetails;
}