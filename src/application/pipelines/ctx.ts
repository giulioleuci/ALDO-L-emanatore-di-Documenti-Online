import type { Cdu } from '../context-engine/Cdu';
import type { Row } from '../ports/IDatabase';

/** Accessors shared by the document and email pipelines (keys are set by the owning service). */
export const cfg = (ctx: PipelineContext): Row => ctx.get<Row>('config')!;
export const cdu = (ctx: PipelineContext): Cdu => ctx.get<Cdu>('cdu')!;
export const cduRecord = (ctx: PipelineContext): Record<string, unknown> =>
  cdu(ctx) as unknown as Record<string, unknown>;
/** Step gate: true when the boolean context flag `key` was set by an earlier step. */
export const gate = (key: string) => (ctx: PipelineContext) => ctx.get(key) === true;
