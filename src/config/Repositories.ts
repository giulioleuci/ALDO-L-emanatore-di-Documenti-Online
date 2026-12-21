import type { EmailDb } from '../application/services/EmailNotificationService';
import { AlunnoRepository } from '../infrastructure/repositories/AlunnoRepository';
import { CarenzaRepository } from '../infrastructure/repositories/CarenzaRepository';
import { ClasseRepository } from '../infrastructure/repositories/ClasseRepository';
import { ConfigurazioneEmailRepository } from '../infrastructure/repositories/ConfigurazioneEmailRepository';
import { DipartimentoRepository } from '../infrastructure/repositories/DipartimentoRepository';
import { DocenteRepository } from '../infrastructure/repositories/DocenteRepository';
import { LogCartellaRepository } from '../infrastructure/repositories/LogCartellaRepository';
import { LogDocumentoRepository } from '../infrastructure/repositories/LogDocumentoRepository';
import { LogEmailRepository } from '../infrastructure/repositories/LogEmailRepository';
import { LogJobRepository } from '../infrastructure/repositories/LogJobRepository';
import { MateriaRepository } from '../infrastructure/repositories/MateriaRepository';
import { MovimentoAlunnoRepository } from '../infrastructure/repositories/MovimentoAlunnoRepository';
import { OreASLRepository } from '../infrastructure/repositories/OreASLRepository';
import { PianoRepository } from '../infrastructure/repositories/PianoRepository';
import { ProgettoRepository } from '../infrastructure/repositories/ProgettoRepository';
import { RuoloSpecialeRepository } from '../infrastructure/repositories/RuoloSpecialeRepository';
import { SupplenzaRepository } from '../infrastructure/repositories/SupplenzaRepository';
import { VariazioneCattedraRepository } from '../infrastructure/repositories/VariazioneCattedraRepository';
import { AldoTeachingAssignmentResolver } from '../infrastructure/role-resolution/AldoTeachingAssignmentResolver';
import type { ServiceContainer } from './ServiceContainer';

/** Domain repositories, one shared instance per table. */
export function registerRepositories(c: ServiceContainer, db: EmailDb): void {
  c.register('classi', () => new ClasseRepository(db));
  c.register('docenti', () => new DocenteRepository(db));
  c.register('alunni', () => new AlunnoRepository(db));
  c.register('piani', () => new PianoRepository(db));
  c.register('materie', () => new MateriaRepository(db));
  c.register('variazioni', () => new VariazioneCattedraRepository(db));
  c.register('supplenze', () => new SupplenzaRepository(db));
  c.register('ruoliSpeciali', () => new RuoloSpecialeRepository(db));
  c.register('dipartimenti', () => new DipartimentoRepository(db));
  c.register('oreAsl', () => new OreASLRepository(db));
  c.register('movimenti', () => new MovimentoAlunnoRepository(db));
  c.register('carenze', () => new CarenzaRepository(db));
  c.register(
    'logDocumenti',
    (container) =>
      new LogDocumentoRepository(db, new LazyRef(() => container.get<ClasseRepository>('classi')))
  );
  c.register('logCartelle', () => new LogCartellaRepository(db));
  c.register('progetti', () => new ProgettoRepository(db));
  c.register('logEmail', () => new LogEmailRepository(db));
  c.register('logJob', () => new LogJobRepository(db));
  c.register('configurazioniEmail', () => new ConfigurazioneEmailRepository(db));
  c.register('teachingAssignmentResolver', () => new AldoTeachingAssignmentResolver(db));
}
