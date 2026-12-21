import type { IMasterSheetRepository } from '../domain/repositories/IMasterSheetRepository';
import type { IGmailFacade } from '../application/ports/IGmailFacade';
import type { IDriveFacade } from '../application/ports/IDriveFacade';
import type { ITemplateEngine } from '../application/ports/ITemplateEngine';
import { ExpressionEngineFacade } from '../infrastructure/facades/ExpressionEngineFacade';
import { AlunnoRepository } from '../infrastructure/repositories/AlunnoRepository';
import { CarenzaRepository } from '../infrastructure/repositories/CarenzaRepository';
import { ClasseRepository } from '../infrastructure/repositories/ClasseRepository';
import { ConfigurazioneEmailRepository } from '../infrastructure/repositories/ConfigurazioneEmailRepository';
import { DipartimentoRepository } from '../infrastructure/repositories/DipartimentoRepository';
import { DocenteRepository } from '../infrastructure/repositories/DocenteRepository';
import { LogCartellaRepository } from '../infrastructure/repositories/LogCartellaRepository';
import { LogDocumentoRepository } from '../infrastructure/repositories/LogDocumentoRepository';
import { LogEmailRepository } from '../infrastructure/repositories/LogEmailRepository';
import { MasterSheetRepository } from '../infrastructure/repositories/MasterSheetRepository';
import { MateriaRepository } from '../infrastructure/repositories/MateriaRepository';
import { MovimentoAlunnoRepository } from '../infrastructure/repositories/MovimentoAlunnoRepository';
import { OreASLRepository } from '../infrastructure/repositories/OreASLRepository';
import { ProgettoRepository } from '../infrastructure/repositories/ProgettoRepository';
import { RuoloSpecialeRepository } from '../infrastructure/repositories/RuoloSpecialeRepository';
import { SupplenzaRepository } from '../infrastructure/repositories/SupplenzaRepository';
import { VariazioneCattedraRepository } from '../infrastructure/repositories/VariazioneCattedraRepository';
import { AldoTeachingAssignmentResolver } from '../infrastructure/role-resolution/AldoTeachingAssignmentResolver';
import {
  ContextEngineFactory,
  type ContextEngineDependencies
} from '../application/context-engine/ContextEngineFactory';
import type { ContextBuilder } from '../application/context-engine/ContextBuilder';
import {
  RisolutoreRuoliService,
  type RisolutoreRuoliDependencies
} from '../application/services/RisolutoreRuoliService';
import {
  EmailNotificationService,
  type EmailDb,
  type EmailNotificationDeps
} from '../application/services/EmailNotificationService';
import { AggregatoreDati } from '../application/services/AggregatoreDati';
import type { ITeachingAssignmentResolver } from '../application/ports/ITeachingAssignmentResolver';
import { MasterStoricoDatabaseProvider } from '../infrastructure/storico/MasterStoricoDatabaseProvider';
import type { StoricoDatabaseProvider } from '../application/storico/StoricoDatabaseProvider';
import { registerRepositories } from './Repositories';
import { ServiceContainer } from './ServiceContainer';

/** One container per composition: each repository is built once and shared by every dependent below. */
function repositories(db: RepositoryDatabase): ServiceContainer {
  const c = new ServiceContainer();
  registerRepositories(c, db as EmailDb);
  return c;
}

function contextDependencies(
  c: ServiceContainer,
  master: IMasterSheetRepository,
  teachingAssignments: ITeachingAssignmentResolver,
  storicoDb?: StoricoDatabaseProvider
): ContextEngineDependencies {
  return {
    master,
    teachingAssignments,
    ruoli: c.get<RuoloSpecialeRepository>('ruoliSpeciali'),
    docenti: c.get<DocenteRepository>('docenti'),
    classi: c.get<ClasseRepository>('classi'),
    alunni: c.get<AlunnoRepository>('alunni'),
    materie: c.get<MateriaRepository>('materie'),
    oreAsl: c.get<OreASLRepository>('oreAsl'),
    movimenti: c.get<MovimentoAlunnoRepository>('movimenti'),
    logDocs: c.get<LogDocumentoRepository>('logDocumenti'),
    progetti: c.get<ProgettoRepository>('progetti'),
    dipartimenti: c.get<DipartimentoRepository>('dipartimenti'),
    variazioni: c.get<VariazioneCattedraRepository>('variazioni'),
    supplenze: c.get<SupplenzaRepository>('supplenze'),
    storicoDb: storicoDb ?? new MasterStoricoDatabaseProvider(master, new LoggerService())
  };
}

/**
 * Convenience composition for isolated tests and online checks. Runtime
 * production wiring uses Bootstrap's container-owned singleton graph.
 * `storicoDb` is an optional override: a real `MasterStoricoDatabaseProvider`
 * over `master` is built when it's omitted. Offline
 * unit tests that exercise `includiStorico: true` should pass a fake here
 * instead — this offline harness has no ambient Advanced Sheets API, so a
 * real `MasterStoricoDatabaseProvider` can never actually open a historical
 * year's database under Jest (see test/setup/load-gaslibs.cjs's `CacheService`
 * stub comment for the related, narrower `Logger`/`CacheService` gap).
 */
export function composeContextBuilder(
  db: RepositoryDatabase,
  master: IMasterSheetRepository = new MasterSheetRepository(db),
  teachingAssignments: ITeachingAssignmentResolver = new AldoTeachingAssignmentResolver(db),
  storicoDb?: StoricoDatabaseProvider
): ContextBuilder {
  return ContextEngineFactory.create(
    contextDependencies(repositories(db), master, teachingAssignments, storicoDb)
  );
}

function risolutoreDependencies(
  c: ServiceContainer,
  teachingAssignments: ITeachingAssignmentResolver
): RisolutoreRuoliDependencies {
  return {
    classi: c.get<ClasseRepository>('classi'),
    docenti: c.get<DocenteRepository>('docenti'),
    alunni: c.get<AlunnoRepository>('alunni'),
    dipartimenti: c.get<DipartimentoRepository>('dipartimenti'),
    materie: c.get<MateriaRepository>('materie'),
    ruoli: c.get<RuoloSpecialeRepository>('ruoliSpeciali'),
    teachingAssignments
  };
}

export function composeRisolutoreRuoliDependencies(
  db: RepositoryDatabase,
  teachingAssignments: ITeachingAssignmentResolver = new AldoTeachingAssignmentResolver(db)
): RisolutoreRuoliDependencies {
  return risolutoreDependencies(repositories(db), teachingAssignments);
}

export function composeRisolutoreRuoli(
  db: RepositoryDatabase,
  teachingAssignments: ITeachingAssignmentResolver = new AldoTeachingAssignmentResolver(db)
): RisolutoreRuoliService {
  return new RisolutoreRuoliService(composeRisolutoreRuoliDependencies(db, teachingAssignments));
}

export function composeEmailNotificationService(
  db: EmailDb,
  gmail: IGmailFacade,
  templates: ITemplateEngine,
  now: Date,
  drive: IDriveFacade,
  teachingAssignments: ITeachingAssignmentResolver,
  logger?: LoggerService,
  master: IMasterSheetRepository = new MasterSheetRepository(db)
): EmailNotificationService {
  const c = repositories(db);
  const classi = c.get<ClasseRepository>('classi');
  const carenze = c.get<CarenzaRepository>('carenze');
  const dipartimenti = c.get<DipartimentoRepository>('dipartimenti');
  const logDocs = c.get<LogDocumentoRepository>('logDocumenti');
  const materie = c.get<MateriaRepository>('materie');
  const base: EmailNotificationDeps = {
    db,
    gmail,
    drive,
    templates,
    now,
    contextBuilder: ContextEngineFactory.create(
      contextDependencies(c, master, teachingAssignments)
    ),
    expressionEngine: new ExpressionEngineFacade(),
    docenti: c.get<DocenteRepository>('docenti'),
    alunni: c.get<AlunnoRepository>('alunni'),
    dipartimenti,
    classi,
    carenze,
    confMail: c.get<ConfigurazioneEmailRepository>('configurazioniEmail'),
    logMail: c.get<LogEmailRepository>('logEmail'),
    logDocs,
    master,
    materie,
    aggregatoreDati: new AggregatoreDati({
      classi,
      carenze,
      logDocs,
      logFold: c.get<LogCartellaRepository>('logCartelle'),
      dipartimenti,
      materie
    }),
    teachingAssignments,
    logger: logger ?? new LoggerService()
  };
  return new EmailNotificationService(base);
}
