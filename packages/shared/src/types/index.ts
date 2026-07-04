export interface BaseJobPayload extends Record<string, unknown> {}
export interface UserIdentity {
  id: string;
  email: string;
  organizationId?: string;
}
