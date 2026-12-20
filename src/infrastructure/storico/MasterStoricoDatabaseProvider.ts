import type { IMasterSheetRepository } from '../../domain/repositories/IMasterSheetRepository';
import type {
  AnnoStorico,
  StoricoDatabaseProvider
} from '../../application/storico/StoricoDatabaseProvider';
import { TABLE } from '../../domain/schema';
import { SheetDbAdapter } from '../db/SheetDbAdapter';
import { LogDocumentoRepository } from '../repositories/LogDocumentoRepository';
import { ClasseRepository } from '../repositories/ClasseRepository';
import { buildStoricoRepos } from './StoricoRepos';

/**
 * Production provider: reads the historical years from the Master Sheet and
 * opens each prior-year database through the same SheetDBLib→adapter stack as
 * the current year. Databases are opened lazily inside `anniStorici` and only
 * when the requested depth needs them.
 */
export class MasterStoricoDatabaseProvider implements StoricoDatabaseProvider {
  /**
   * One `DatabaseService` per historical spreadsheet, for the lifetime of the
   * provider. Each construction costs a `spreadsheets.get` plus a
   * `values.batchGet` schema probe, and the six storico call sites re-enter
   * `anniStorici` several times per CDU build — that is what tripped the Sheets
   * "Read requests per minute per user" quota in the 2026-08-21 batch 3 run.
   */
  private readonly opened = new Map<string, AnnoStorico>();

  constructor(
    private readonly master: IMasterSheetRepository,
    private readonly logger: LoggerService
  ) {}

  anniStorici(profondita: number): AnnoStorico[] {
    if (profondita <= 0) return [];
    return this.master.findAnniStorici(profondita).map((config) => {
      const cached = this.opened.get(config.idSpreadsheet);
      if (cached !== undefined) return cached;
      const db = new SheetDbAdapter(
        new DatabaseService(
          config.idSpreadsheet,
          this.logger,
          ServiceFactory.getUtils(),
          ServiceFactory.getCacheService().getScriptCache(),
          ServiceFactory.getExceptionService(),
          {
            verifyTables: [
              TABLE.CLASSI,
              TABLE.DOCENTI,
              TABLE.VARIAZIONI_CATTEDRA,
              TABLE.SUPPLENZE,
              TABLE.LOG_DOCS
            ]
          }
        )
      );
      const anno: AnnoStorico = {
        anno: config.annoScolasticoRaw,
        db,
        logDocs: new LogDocumentoRepository(db, new LazyRef(() => new ClasseRepository(db))),
        repos: buildStoricoRepos(db)
      };
      this.opened.set(config.idSpreadsheet, anno);
      return anno;
    });
  }
}
