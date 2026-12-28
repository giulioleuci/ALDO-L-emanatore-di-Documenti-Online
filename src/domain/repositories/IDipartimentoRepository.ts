import type { MateriaSpecificaId } from '../value-objects/MateriaSpecificaId';
import type { Dipartimento } from '../entities/Dipartimento';
import type { DipartimentoId } from '../value-objects/DipartimentoId';
import type { MateriaId } from '../value-objects/MateriaId';

export interface IDipartimentoRepository {
  /** The department whose MATERIE list contains `materiaId`, or null. */
  findByMateria(materiaId: MateriaId | MateriaSpecificaId): Dipartimento | null;
  /** Session-cached lookup by id. */
  findByIdCached(id: DipartimentoId): Dipartimento | null;
  /** Inherited from GasLibraryFactory's ambient base `Repository<Dipartimento>`. */
  findAll(): Dipartimento[];
}
