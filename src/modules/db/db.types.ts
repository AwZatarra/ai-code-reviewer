export interface UpsertRepositoryInput {
  provider: string;
  owner: string;
  name: string;
  fullName: string;
}

export interface UpsertPullRequestInput {
  repositoryId: string;
  externalNumber: number;
  title: string;
  description: string | null;
  state: string;
  htmlUrl: string;
  diffUrl: string;
  baseRef: string;
  baseSha: string;
  headRef: string;
  headSha: string;
  changedFilesCount: number;
  changedFilesJson: unknown;
}

export interface CreateWebhookDeliveryInput {
  provider: string;
  deliveryId: string;
  eventType: string;
  action?: string | null;
  payloadJson: unknown;
  signatureValid: boolean;
  processingStatus: string;
  processingError?: string | null;
  pullRequestId?: string | null;
}