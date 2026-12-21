import type { IDatabase } from '../ports/IDatabase';
import type { ITemplateEngine } from '../ports/ITemplateEngine';
import { cduRecord, cfg } from './ctx';
import { eseguiAzioni, type AzioneHandler, type PostProcessDb } from './standaloneActions';

/** POST_PROCESSO runner shared by the CONF_DOC and CONF_MAIL pipelines: parse → `eseguiAzioni` → results. */
export abstract class PostProcessBase extends Step {
  constructor(
    name: string,
    logger: LoggerService,
    shouldExecuteCondition: (ctx: PipelineContext) => boolean,
    protected readonly db: IDatabase & PostProcessDb,
    private readonly templates: ITemplateEngine,
    private readonly column: string
  ) {
    super(name, logger, { shouldExecuteCondition });
  }

  protected runPostProcess(
    ctx: PipelineContext,
    now: Date,
    handlers?: Record<string, AzioneHandler>
  ): void {
    const azioni = String(cfg(ctx)[this.column]);
    const updated = eseguiAzioni({
      azioni,
      cdu: cduRecord(ctx),
      db: this.db,
      templates: this.templates,
      now,
      logger: this.logger,
      ...(handlers === undefined ? {} : { handlers })
    });
    this.afterRun();
    this.setResult(ctx, 'postProcessUpdated', updated);
    this.setResult(
      ctx,
      'postProcessActions',
      (JSON.parse(azioni) as Array<{ tipo?: unknown }>).flatMap((a) =>
        typeof a.tipo === 'string' ? [a.tipo] : []
      )
    );
  }

  /** Hook run after the actions and before results are stored (email persists explicitly). */
  protected afterRun(): void {}

  protected override _getLogDetails(ctx: PipelineContext): { Actions: string[]; Updated: number } {
    return {
      Actions: ctx.get<string[]>('postProcessActions') ?? [],
      // Mixes "rows updated" (DB actions) and "files granted" (AGGIORNA_PERMESSI_STORICI) in one number.
      Updated: ctx.get<number>('postProcessUpdated') ?? 0
    };
  }
}
