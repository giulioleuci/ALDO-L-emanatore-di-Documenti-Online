import type {
  EmailSendOptions,
  EmailSendResult,
  BounceMessage,
  IGmailFacade
} from '../../application/ports/IGmailFacade';

export class GmailServiceFacade implements IGmailFacade {
  constructor(private readonly mail: MailService) {}

  getRemainingQuota(): number {
    return this.mail.getQuotaUsage();
  }

  sendEmail(opts: EmailSendOptions): EmailSendResult {
    const mailOpts: MailSendOptions = {
      to: opts.to,
      subject: opts.subject,
      body: '',
      htmlBody: opts.htmlBody
    };
    if (opts.cc !== undefined) mailOpts.cc = opts.cc;
    if (opts.bcc !== undefined) mailOpts.bcc = opts.bcc;
    if (opts.replyTo !== undefined) mailOpts.replyTo = opts.replyTo;
    if (opts.noReply !== undefined) mailOpts.noReply = opts.noReply;
    if (opts.attachments !== undefined) mailOpts.attachments = opts.attachments;
    const result = this.mail.send(mailOpts);
    return result.error === undefined
      ? { success: result.success }
      : { success: result.success, error: result.error };
  }

  searchBounceMessages(lookbackDays: number): BounceMessage[] {
    return this.mail
      .searchMessages(`from:mailer-daemon newer_than:${Math.max(1, Math.ceil(lookbackDays))}d`, 100)
      .filter((m) => /mailer-daemon|postmaster/i.test(m.from)) // threads also hold the original message
      .map((m) => ({ id: m.id, date: m.date, subject: m.subject, body: m.plainBody }));
  }
}
