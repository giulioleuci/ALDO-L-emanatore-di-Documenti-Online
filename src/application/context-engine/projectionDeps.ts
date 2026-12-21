/** One ExpressionEngineService + LoggerService shared by every ALDO CollectionProjector. */
const logger = new LoggerService();
const expressionEngine = new ExpressionEngineService({ logger });

export const projectionDeps = { expressionEngine, logger } as const;
