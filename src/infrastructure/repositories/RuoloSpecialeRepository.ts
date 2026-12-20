import { RuoloSpeciale } from '../../domain/entities/RuoloSpeciale';
import type { IRuoloSpecialeRepository } from '../../domain/repositories/IRuoloSpecialeRepository';
import { TABLE } from '../../domain/schema';

/**
 * RUOLI repository on the DomainRepositoryLib Repository base. Small, stable
 * lookup table: loaded once and cached for the session (ref 06 §7/§Caching).
 */
export class RuoloSpecialeRepository
  extends Repository<RuoloSpeciale>
  implements IRuoloSpecialeRepository
{
  private readonly tutte = new LazyRef(() => this.findAll());

  constructor(database: RepositoryDatabase) {
    super(database, TABLE.RUOLI, RuoloSpeciale);
  }

  private all(): RuoloSpeciale[] {
    return this.tutte.get();
  }

  findAllCached(): RuoloSpeciale[] {
    return this.all().slice();
  }
}
