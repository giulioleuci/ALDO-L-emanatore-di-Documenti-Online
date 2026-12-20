import { Indirizzo } from '../../domain/entities/Indirizzo';
import type { IndirizzoId } from '../../domain/value-objects/IndirizzoId';
import { TABLE } from '../../domain/schema';

/**
 * INDIRIZZI repository on the DomainRepositoryLib Repository base. INDIRIZZI is a
 * small, stable lookup table: it is loaded once and cached in memory for the
 * session (ref 06 §Caching).
 */
export class IndirizzoRepository extends Repository<Indirizzo> {
  private readonly tutte = new LazyRef(() => this.findAll());

  constructor(database: RepositoryDatabase) {
    super(database, TABLE.INDIRIZZI, Indirizzo);
  }

  /** All indirizzi, loaded once and cached for the session. */
  private all(): Indirizzo[] {
    return this.tutte.get();
  }

  findByIdCached(id: IndirizzoId): Indirizzo | null {
    return this.all().find((i) => i.id === id.value) ?? null;
  }
}
