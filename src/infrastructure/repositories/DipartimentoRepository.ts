import type { MateriaSpecificaId } from '../../domain/value-objects/MateriaSpecificaId';
import { Dipartimento } from '../../domain/entities/Dipartimento';
import type { IDipartimentoRepository } from '../../domain/repositories/IDipartimentoRepository';
import type { DipartimentoId } from '../../domain/value-objects/DipartimentoId';
import type { MateriaId } from '../../domain/value-objects/MateriaId';
import { TABLE } from '../../domain/schema';

/**
 * DIPART repository on the DomainRepositoryLib Repository base. Small, stable
 * lookup table: loaded once and cached for the session (ref 06 §6/§Caching).
 * getCapo()→Docente and getDocenti() are wired once DocenteRepository lands (R2);
 * here we expose the CAPO email and the department's MateriaId list.
 */
export class DipartimentoRepository
  extends Repository<Dipartimento>
  implements IDipartimentoRepository
{
  private readonly tutte = new LazyRef(() => this.findAll());

  constructor(database: RepositoryDatabase) {
    super(database, TABLE.DIPART, Dipartimento);
  }

  private all(): Dipartimento[] {
    return this.tutte.get();
  }

  findByIdCached(id: DipartimentoId): Dipartimento | null {
    return this.all().find((d) => d.id === id.value) ?? null;
  }

  /** The department whose MATERIE list contains `materiaId`, or null (ref 06 §6, 14 §1 CAPO_DIPARTIMENTO). */
  findByMateria(materiaId: MateriaId | MateriaSpecificaId): Dipartimento | null {
    return (
      this.all().find((d) => d.getMaterieIds().some((m) => m.value === materiaId.value)) ?? null
    );
  }
}
