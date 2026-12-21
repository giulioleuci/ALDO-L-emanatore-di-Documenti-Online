import { SheetDbAdapter } from './SheetDbAdapter';

/** Opens one spreadsheet as an ALDO database, verifying that `verifyTables` exist. */
export function openSheetDb(
  spreadsheetId: string,
  verifyTables: string[],
  logger: LoggerService = ServiceFactory.getLogger()
): SheetDbAdapter {
  return new SheetDbAdapter(
    new DatabaseService(
      spreadsheetId,
      logger,
      ServiceFactory.getUtils(),
      ServiceFactory.getCacheService().getScriptCache(),
      ServiceFactory.getExceptionService(),
      { verifyTables }
    )
  );
}
