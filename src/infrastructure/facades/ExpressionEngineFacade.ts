import type { IExpressionEngine } from '../../application/ports/IExpressionEngine';

export class ExpressionEngineFacade implements IExpressionEngine {
  private readonly engine: ExpressionEngineService;

  constructor(engine?: ExpressionEngineService) {
    this.engine = engine ?? new ExpressionEngineService({ logger: new LoggerService() });
  }

  evaluateBoolean(expression: string, context: Record<string, unknown>): boolean {
    return this.engine.evaluate(expression, context) === true;
  }
}
