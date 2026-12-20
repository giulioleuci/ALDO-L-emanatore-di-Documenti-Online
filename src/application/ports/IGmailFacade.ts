/**
 * Gmail port (ref 11 §8). The real facade routes through the vendored
 * GoogleApiWrapper `MailService` global (GmailApp abstraction with retry and
 * rate limiting); ALDO never talks to GmailApp directly. `sendEmail` never
 * throws: failures surface as `{ success:false, error }` so SendEmailStep can
 * collect them without breaking the pipeline (11 §8).
 */
export interface EmailSendOptions {
  to: string[];
  subject: string;
  htmlBody: string;
  cc?: string[];
  bcc?: string[];
  replyTo?: string;
  noReply?: boolean;
  attachments?: unknown[];
}

export interface EmailSendResult {
  success: boolean;
  error?: string;
}

export interface BounceMessage {
  id: string;
  date: Date;
  subject: string;
  body: string;
}

export interface IGmailFacade {
  sendEmail(opts: EmailSendOptions): EmailSendResult;
  getRemainingQuota(): number;
  searchBounceMessages(lookbackDays: number): BounceMessage[];
}
