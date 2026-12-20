import { AggregatoreDati } from '../../src/application/services/AggregatoreDati';
import { CarenzaRepository } from '../../src/infrastructure/repositories/CarenzaRepository';
import { ClasseRepository } from '../../src/infrastructure/repositories/ClasseRepository';
import { DipartimentoRepository } from '../../src/infrastructure/repositories/DipartimentoRepository';
import { LogCartellaRepository } from '../../src/infrastructure/repositories/LogCartellaRepository';
import { LogDocumentoRepository } from '../../src/infrastructure/repositories/LogDocumentoRepository';
import { MateriaRepository } from '../../src/infrastructure/repositories/MateriaRepository';

/** AggregatoreDati over concrete repositories of one fake database (what Bootstrap wires). */
export function aggregatoreFor(db: RepositoryDatabase): AggregatoreDati {
  const classi = new ClasseRepository(db);
  return new AggregatoreDati({
    classi,
    carenze: new CarenzaRepository(db),
    logDocs: new LogDocumentoRepository(db, new LazyRef(() => classi)),
    logFold: new LogCartellaRepository(db),
    dipartimenti: new DipartimentoRepository(db),
    materie: new MateriaRepository(db)
  });
}
