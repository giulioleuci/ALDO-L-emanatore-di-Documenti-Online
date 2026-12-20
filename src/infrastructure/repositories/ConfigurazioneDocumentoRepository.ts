import { ConfigurazioneDocumento } from '../../domain/entities/ConfigurazioneDocumento';
import { TABLE } from '../../domain/schema';

/** CONF_DOC repository on the DomainRepositoryLib Repository base (PK = ID, ref 06 §8). */
export class ConfigurazioneDocumentoRepository extends Repository<ConfigurazioneDocumento> {
  constructor(database: RepositoryDatabase) {
    super(database, TABLE.CONF_DOC, ConfigurazioneDocumento);
  }
}
