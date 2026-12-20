import type { Classe } from '../entities/Classe';
import type { Progetto } from '../entities/Progetto';

export interface IProgettoRepository {
  /** Projects assigned to a class (ref 06 §13). */
  findByClasse(classe: Classe): Progetto[];
}
