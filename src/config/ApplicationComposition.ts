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

function contextDependencies(
  db: RepositoryDatabase,
  master: IMasterSheetRepository,
  teachingAssignments: ITeachingAssignmentResolver,
  storicoDb?: StoricoDatabaseProvider
): ContextEngineDependencies {
  const classi = new ClasseRepository(db);
  return {
    master,
    teachingAssignments,
    ruoli: new RuoloSpecialeRepository(db),
    docenti: new DocenteRepository(db),
    classi,
    alunni: new AlunnoRepository(db),
    materie: new MateriaRepository(db),
    oreAsl: new OreASLRepository(db),
    movimenti: new MovimentoAlunnoRepository(db),
    logDocs: new LogDocumentoRepository(db, new LazyRef(() => classi)),
    progetti: new ProgettoRepository(db),
    dipartimenti: new DipartimentoRepository(db),
    variazioni: new VariazioneCattedraRepository(db),
    supplenze: new SupplenzaRepository(db),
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
    contextDependencies(db, master, teachingAssignments, storicoDb)
  );
}

export function composeRisolutoreRuoliDependencies(
  db: RepositoryDatabase,
  teachingAssignments: ITeachingAssignmentResolver = new AldoTeachingAssignmentResolver(db)
): RisolutoreRuoliDependencies {
  return {
    classi: new ClasseRepository(db),
    docenti: new DocenteRepository(db),
    alunni: new AlunnoRepository(db),
    dipartimenti: new DipartimentoRepository(db),
    materie: new MateriaRepository(db),
    ruoli: new RuoloSpecialeRepository(db),
    teachingAssignments
  };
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
  const classi = new ClasseRepository(db);
  const carenze = new CarenzaRepository(db);
  const dipartimenti = new DipartimentoRepository(db);
  const logDocs = new LogDocumentoRepository(db, new LazyRef(() => classi));
  const materie = new MateriaRepository(db);
  const base: EmailNotificationDeps = {
    db,
    gmail,
    drive,
    templates,
    now,
    contextBuilder: composeContextBuilder(db, master, teachingAssignments),
    expressionEngine: new ExpressionEngineFacade(),
    docenti: new DocenteRepository(db),
    alunni: new AlunnoRepository(db),
    dipartimenti,
    classi,
    carenze,
    confMail: new ConfigurazioneEmailRepository(db),
    logMail: new LogEmailRepository(db),
    logDocs,
    master,
    materie,
    aggregatoreDati: new AggregatoreDati({
      classi,
      carenze,
      logDocs,
      logFold: new LogCartellaRepository(db),
      dipartimenti,
      materie
    }),
    teachingAssignments
  };
  if (logger !== undefined) base.logger = logger;
  return new EmailNotificationService(base);
}
