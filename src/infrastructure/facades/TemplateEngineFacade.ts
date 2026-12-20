import type { ITemplateEngine } from '../../application/ports/ITemplateEngine';

export class TemplateEngineFacade implements ITemplateEngine {
  private readonly service: PlaceholderService;

  constructor(service?: PlaceholderService) {
    if (service !== undefined) {
      this.service = service;
    } else {
      const logger = new LoggerService();
      this.service = new PlaceholderService({ logger, mustache: new Mustache({ logger }) });
    }
  }

  processString(template: string, context: Record<string, unknown>): string {
    return this.service.processString(template, context);
  }

  processStringEscaped(template: string, context: Record<string, unknown>): string {
    return this.service.processString(template, HtmlSanitizer.escapeContextDeep(context));
  }

  processDocument(fileId: string, context: Record<string, unknown>): void {
    const success = this.service.processDocument(fileId, context);
    if (!success)
      throw new Error(
        `TemplateEngineFacade.processDocument(${fileId}): PlaceholderService.processDocument returned false`
      );
  }

  processSheet(
    sheetId: string,
    context: Record<string, unknown>,
    sheetName?: string
  ): SheetColumnLayout[] {
    const result = this.service.processSheet(sheetId, context, sheetName ?? undefined);
    if (!result.success)
      throw new Error(
        `TemplateEngineFacade.processSheet(${sheetId}): PlaceholderService.processSheet returned success:false`
      );
    return result.layouts.flatMap((l) => l.columns);
  }
}
