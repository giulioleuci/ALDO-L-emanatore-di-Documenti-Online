import { ConfigurazioneImport } from '../../domain/entities/ConfigurazioneImport';
import type { IConfigurazioneImportRepository } from '../../domain/repositories/IConfigurazioneImportRepository';
import { TABLE } from '../../domain/schema';

/**
 * CONF_IMP repository on the DomainRepositoryLib Repository base (PK = ID,
 * ref 06 §10). Small, stable config table, cached for the session.
 */
export class ConfigurazioneImportRepository
  extends Repository<ConfigurazioneImport>
  implements IConfigurazioneImportRepository
{
  private readonly tutte = new LazyRef(() => this.findAll());

  constructor(database: RepositoryDatabase) {
    super(database, TABLE.CONF_IMP, ConfigurazioneImport);
  }

  private all(): ConfigurazioneImport[] {
    return this.tutte.get();
  }

  /** Enabled import jobs (ref 06 §10). */
  findAttivi(): ConfigurazioneImport[] {
    return this.all().filter((c) => c.isAttivo());
  }
}
