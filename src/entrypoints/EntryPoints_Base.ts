// Base entry points. This file remains readable in production as
// EntryPoints_Base.gs.

/**
 * Time budget of each JobRunnerLib execution. Must stay BELOW the account's hard GAS limit
 * (30 minutes here), with room for the slowest single target: the runner checks the clock only
 * between targets, and a script killed by GAS saves no checkpoint and schedules no resume.
 */
const MAX_JOB_EXECUTION_TIME_MS = 25 * 60 * 1000;

/** Lightweight deployment smoke check. */
function aldoPing(): string {
  return 'ALDO OK';
}

/** JobRunnerLib trigger target: resumes the job associated with this trigger. */
function resumeJob(): void {
  try {
    riprendiJobSospeso(initAldo(), creaJobRunner(), '', MAX_JOB_EXECUTION_TIME_MS);
  } catch (error) {
    const message = BaseError.messageOf(error);
    console.error(`resumeJob: ripresa job fallita — ${message}`);
  }
}

/** Starts retry of failed email sends; intended for a time-driven trigger. */
function menu_avvioRetryEmail(): void {
  avviaRetryEmailDataDriven(initAldo(), creaJobRunner(), MAX_JOB_EXECUTION_TIME_MS);
}

/** Starts batch document generation for a CONF_DOC id. Use a zero-argument User wrapper for triggers. */
function menu_avvioGenerazioneChunked(configId: string): void {
  avviaGenerazioneDataDriven(initAldo(), configId, creaJobRunner(), MAX_JOB_EXECUTION_TIME_MS);
}

/** Starts mass email send for a CONF_MAIL pattern. Use a zero-argument User wrapper for triggers. */
function menu_avvioComunicazioniChunked(patternId: string): void {
  avviaInvioNotificheDataDriven(initAldo(), patternId, creaJobRunner(), MAX_JOB_EXECUTION_TIME_MS);
}

/** Starts a configured resumable import. Use a zero-argument User wrapper for triggers. */
function menu_avvioImportazioneChunked(configId: string): void {
  avviaImportazioneChunkedDataDriven(
    initAldo(),
    configId,
    creaJobRunner(),
    MAX_JOB_EXECUTION_TIME_MS
  );
}

Object.assign(globalThis, {
  MAX_JOB_EXECUTION_TIME_MS,
  aldoPing,
  resumeJob,
  menu_avvioRetryEmail,
  menu_avvioGenerazioneChunked,
  menu_avvioComunicazioniChunked,
  menu_avvioImportazioneChunked
});
