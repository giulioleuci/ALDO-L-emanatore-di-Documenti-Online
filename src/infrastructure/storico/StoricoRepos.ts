import type { StoricoRepos } from '../../application/storico/StoricoDatabaseProvider';
import { AldoTeachingAssignmentResolver } from '../role-resolution/AldoTeachingAssignmentResolver';
import { AlunnoRepository } from '../repositories/AlunnoRepository';
import { CarenzaRepository } from '../repositories/CarenzaRepository';
import { ClasseRepository } from '../repositories/ClasseRepository';
import { DocenteRepository } from '../repositories/DocenteRepository';
import { MateriaRepository } from '../repositories/MateriaRepository';
import { MovimentoAlunnoRepository } from '../repositories/MovimentoAlunnoRepository';
import { PianoRepository } from '../repositories/PianoRepository';
import { ProgettoRepository } from '../repositories/ProgettoRepository';
import { SupplenzaRepository } from '../repositories/SupplenzaRepository';
import { VariazioneCattedraRepository } from '../repositories/VariazioneCattedraRepository';

/** Repositories over one year's database, each built on first use and then reused. */
export function buildStoricoRepos(db: RepositoryDatabase): StoricoRepos {
  const factories: { [K in keyof StoricoRepos]: () => StoricoRepos[K] } = {
    classi: () => new ClasseRepository(db),
    alunni: () => new AlunnoRepository(db),
    docenti: () => new DocenteRepository(db),
    progetti: () => new ProgettoRepository(db),
    carenze: () => new CarenzaRepository(db),
    piani: () => new PianoRepository(db),
    movimenti: () => new MovimentoAlunnoRepository(db),
    materie: () => new MateriaRepository(db),
    variazioni: () => new VariazioneCattedraRepository(db),
    supplenze: () => new SupplenzaRepository(db),
    teaching: () => new AldoTeachingAssignmentResolver(db)
  };
  const repos = {} as StoricoRepos;
  for (const key of Object.keys(factories) as Array<keyof StoricoRepos>) {
    const ref = new LazyRef<unknown>(factories[key]);
    Object.defineProperty(repos, key, { get: () => ref.get(), enumerable: true });
  }
  return repos;
}
