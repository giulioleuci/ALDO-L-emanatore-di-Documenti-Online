import type { IAlunnoRepository } from '../../domain/repositories/IAlunnoRepository';
import type { ICarenzaRepository } from '../../domain/repositories/ICarenzaRepository';
import type { IClasseRepository } from '../../domain/repositories/IClasseRepository';
import type { IDocenteRepository } from '../../domain/repositories/IDocenteRepository';
import type { ILogDocumentoRepository } from '../../domain/repositories/ILogDocumentoRepository';
import type { IMateriaRepository } from '../../domain/repositories/IMateriaRepository';
import type { IMovimentoAlunnoRepository } from '../../domain/repositories/IMovimentoAlunnoRepository';
import type { IPianoRepository } from '../../domain/repositories/IPianoRepository';
import type { IProgettoRepository } from '../../domain/repositories/IProgettoRepository';
import type { ISupplenzaRepository } from '../../domain/repositories/ISupplenzaRepository';
import type { IVariazioneCattedraRepository } from '../../domain/repositories/IVariazioneCattedraRepository';
import type { ITeachingAssignmentResolver } from '../ports/ITeachingAssignmentResolver';

/**
 * Repositories over one prior-year database. The infrastructure builds each lazily and once per
 * year (see `buildStoricoRepos`), so a year's tables are indexed and cached once per execution.
 */
export interface StoricoRepos {
  classi: IClasseRepository;
  alunni: IAlunnoRepository;
  docenti: IDocenteRepository;
  progetti: IProgettoRepository;
  carenze: ICarenzaRepository;
  piani: IPianoRepository;
  movimenti: IMovimentoAlunnoRepository;
  materie: IMateriaRepository;
  variazioni: IVariazioneCattedraRepository;
  supplenze: ISupplenzaRepository;
  teaching: ITeachingAssignmentResolver;
}

/** A prior school year and its (lazily opened) database. */
export interface AnnoStorico {
  anno: string;
  db: RepositoryDatabase;
  logDocs: ILogDocumentoRepository;
  repos: StoricoRepos;
}

/**
 * Seam over the prior-year databases (13 §1/§7). The Master Sheet records the
 * spreadsheet id of each past school year; this provider turns the top
 * `profondita` of them into open databases, most recent first. Injected so the
 * historical services are testable offline with fake year databases.
 */
export interface StoricoDatabaseProvider {
  anniStorici(profondita: number): AnnoStorico[];
}
