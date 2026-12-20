import type { LogJobEntryInput } from '../../domain/repositories/ILogJobRepository';

/** Accounting fields every batch checkpoint carries so the next execution can continue it. */
export interface RunCheckpoint {
  runCount?: number;
  totalDurationMs?: number;
  eseguitoDa?: string;
  esecuzioneIniziata?: string;
}

type RunWindow = Pick<
  LogJobEntryInput,
  'esecuzione' | 'durataSec' | 'inizio' | 'fine' | 'eseguitoDa'
>;

/**
 * Per-execution accounting shared by every JobRunnerLib batch service: how many
 * container executions this job launch has run across, cumulative busy time, who
 * started it, and the LOG_JOB window (ESECUZIONE = runCount - 1) of each execution.
 * The state lives in the checkpoint, not in JobRunnerLib, because EmailBatchService's
 * quota-suspend restart re-seeds `resumeState` outside JobRunnerLib's own resume.
 */
export class JobRunTracker {
  private startedAt = Date.now();
  runCount = 1;
  private priorDurationMs = 0;
  private eseguitoDa = '';
  private inizio = '';

  /** Call once at generator entry. */
  begin(resume: RunCheckpoint | null, eseguitoDa: string | undefined): void {
    this.startedAt = Date.now();
    this.runCount = (resume?.runCount ?? 0) + 1;
    this.priorDurationMs = resume?.totalDurationMs ?? 0;
    this.eseguitoDa = eseguitoDa ?? resume?.eseguitoDa ?? '';
    this.inizio = new Date(this.startedAt).toISOString();
  }

  /** Prior runs' busy time plus elapsed time in the run currently in progress. */
  elapsedTotalMs(): number {
    return this.priorDurationMs + (Date.now() - this.startedAt);
  }

  /** Spread into every yielded checkpoint. */
  checkpoint(): Required<RunCheckpoint> {
    return {
      runCount: this.runCount,
      totalDurationMs: this.elapsedTotalMs(),
      eseguitoDa: this.eseguitoDa,
      esecuzioneIniziata: this.inizio
    };
  }

  /** LOG_JOB window of the execution in progress. */
  window(): RunWindow {
    return {
      esecuzione: this.runCount - 1,
      durataSec: Math.max(0, (Date.now() - this.startedAt) / 1000),
      inizio: this.inizio,
      fine: new Date().toISOString(),
      eseguitoDa: this.eseguitoDa
    };
  }

  /**
   * LOG_JOB window of the execution JobRunnerLib cut off just before this resume (the app
   * generator never gets to log at the actual timeout). Null when it never recorded its start.
   */
  cutOffWindow(resume: RunCheckpoint): RunWindow | null {
    if (resume.esecuzioneIniziata === undefined) return null;
    const fine = new Date().toISOString();
    return {
      esecuzione: this.runCount - 2,
      durataSec: Math.max(0, (Date.parse(fine) - Date.parse(resume.esecuzioneIniziata)) / 1000),
      inizio: resume.esecuzioneIniziata,
      fine,
      eseguitoDa: resume.eseguitoDa ?? ''
    };
  }
}
