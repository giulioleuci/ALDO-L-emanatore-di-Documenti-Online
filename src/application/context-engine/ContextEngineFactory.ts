import { ContextBuilder } from './ContextBuilder';
import { SchoolProvider } from './providers/SchoolProvider';
import { ClasseProvider } from './providers/ClasseProvider';
import { StudentiProvider } from './providers/StudentiProvider';
import { AlunnoProvider } from './providers/AlunnoProvider';
import { TutorProvider } from './providers/TutorProvider';
import { ConsiglioClasseProvider } from './providers/ConsiglioClasseProvider';
import { MaterieClasseProvider } from './providers/MaterieClasseProvider';
import { EsameProvider } from './providers/EsameProvider';
import { ProgettiProvider } from './providers/ProgettiProvider';
import { PartnerProjectionProvider } from './providers/PartnerProjectionProvider';
import { CarenzeProvider } from './providers/CarenzeProvider';
import { PianiProvider } from './providers/PianiProvider';
import { PianoFocusProvider } from './providers/PianoFocusProvider';
import { DocumentiProvider } from './providers/DocumentiProvider';
import { CarenzaFocusProvider } from './providers/CarenzaFocusProvider';
import { RappresentantiProvider } from './providers/RappresentantiProvider';
import { StatisticheProvider } from './providers/StatisticheProvider';
import { StoricoProvider } from './providers/StoricoProvider';
import { StoricoClasseProvider } from './providers/StoricoClasseProvider';
import { PianiPersClasseProvider } from './providers/PianiPersClasseProvider';
import { DocumentiClasseProvider } from './providers/DocumentiClasseProvider';
import { DocenteClasseMateriaFocusProvider } from './providers/DocenteClasseMateriaFocusProvider';
import { DocenteClasseFocusProvider } from './providers/DocenteClasseFocusProvider';
import { ClasseMateriaFocusProvider } from './providers/ClasseMateriaFocusProvider';
import { DipartimentoProvider } from './providers/DipartimentoProvider';
import { DocenteAggregatoFocusProvider } from './providers/DocenteAggregatoFocusProvider';
import { MovimentiProvider } from './providers/MovimentiProvider';
import type { ITeachingAssignmentResolver } from '../ports/ITeachingAssignmentResolver';
import type { StoricoDatabaseProvider } from '../storico/StoricoDatabaseProvider';
import type { IMasterSheetRepository } from '../../domain/repositories/IMasterSheetRepository';
import type { IRuoloSpecialeRepository } from '../../domain/repositories/IRuoloSpecialeRepository';
import type { IDocenteRepository } from '../../domain/repositories/IDocenteRepository';
import type { IClasseRepository } from '../../domain/repositories/IClasseRepository';
import type { IAlunnoRepository } from '../../domain/repositories/IAlunnoRepository';
import type { IMateriaRepository } from '../../domain/repositories/IMateriaRepository';
import type { IOreASLRepository } from '../../domain/repositories/IOreASLRepository';
import type { IMovimentoAlunnoRepository } from '../../domain/repositories/IMovimentoAlunnoRepository';
import type { ILogDocumentoRepository } from '../../domain/repositories/ILogDocumentoRepository';
import type { IProgettoRepository } from '../../domain/repositories/IProgettoRepository';
import type { IDipartimentoRepository } from '../../domain/repositories/IDipartimentoRepository';
import type { ISupplenzaRepository } from '../../domain/repositories/ISupplenzaRepository';
import type { IVariazioneCattedraRepository } from '../../domain/repositories/IVariazioneCattedraRepository';

export interface ContextEngineDependencies {
  master: IMasterSheetRepository;
  teachingAssignments: ITeachingAssignmentResolver;
  ruoli: IRuoloSpecialeRepository;
  docenti: IDocenteRepository;
  classi: IClasseRepository;
  alunni: IAlunnoRepository;
  materie: IMateriaRepository;
  oreAsl: IOreASLRepository;
  movimenti: IMovimentoAlunnoRepository;
  logDocs: ILogDocumentoRepository;
  progetti: IProgettoRepository;
  dipartimenti: IDipartimentoRepository;
  variazioni: IVariazioneCattedraRepository;
  supplenze: ISupplenzaRepository;
  /** Prior-year databases (the real Master-backed provider, or a fake offline). */
  storicoDb: StoricoDatabaseProvider;
}

/**
 * Wires a ContextBuilder with every provider registered under its recipe token
 * (09 §4). All repositories and the teaching resolver are supplied by the
 * composition root, so every provider observes the same dependency graph.
 */
export class ContextEngineFactory {
  static create({
    master,
    teachingAssignments,
    ruoli,
    docenti,
    classi,
    alunni,
    materie,
    oreAsl,
    movimenti,
    logDocs,
    progetti,
    dipartimenti,
    variazioni,
    supplenze,
    storicoDb
  }: ContextEngineDependencies): ContextBuilder {
    // Constructed once and reused both under their own recipe tokens and
    // inside PartnerProjectionProvider ('partner'), which reruns the same
    // three provider instances against a scratch per-partner CDU (Task 21,
    // fix round 1) — reusing AS-IS, never re-instantiated, so there is only
    // one ClasseProvider/StudentiProvider/TutorProvider per composition
    // root. ConsiglioClasseProvider is NOT reused per partner: it resolves
    // teaching assignments for the whole articulation group regardless of
    // which partner classe id it is queried with, so PartnerProjectionProvider
    // instead derives `consiglioDiClasse` from the outer cdu's already-split
    // `consiglioDiClasseComune`/`consiglioDiClasseSeparato` (written by the
    // 'consiglio' token, which always runs before 'partner').
    const classeProvider = new ClasseProvider(classi, alunni, materie);
    const studentiProvider = new StudentiProvider(classi, alunni, materie, oreAsl, storicoDb);
    const tutorProvider = new TutorProvider(classi);
    const consiglioProvider = new ConsiglioClasseProvider(classi, materie, teachingAssignments);
    const movimentiProvider = new MovimentiProvider(movimenti, alunni, classi);

    return new ContextBuilder()
      .registerProvider('school', new SchoolProvider(master, ruoli, docenti))
      .registerProvider('class', classeProvider)
      .registerProvider('students', studentiProvider)
      .registerProvider(
        'student',
        new AlunnoProvider(alunni, classi, oreAsl, materie, storicoDb, teachingAssignments)
      )
      .registerProvider('movimenti', movimentiProvider)
      .registerProvider('tutor', tutorProvider)
      .registerProvider('consiglio', consiglioProvider)
      .registerProvider(
        'materie',
        new MaterieClasseProvider(materie, docenti, storicoDb, classi, variazioni, supplenze)
      )
      .registerProvider('docenteClasseMateriaFocus', new DocenteClasseMateriaFocusProvider())
      .registerProvider('docenteClasseFocus', new DocenteClasseFocusProvider())
      .registerProvider('classeMateriaFocus', new ClasseMateriaFocusProvider())
      .registerProvider('esame', new EsameProvider())
      .registerProvider('progetti', new ProgettiProvider(progetti, docenti))
      .registerProvider(
        'partner',
        new PartnerProjectionProvider(
          classeProvider,
          studentiProvider,
          tutorProvider,
          movimentiProvider
        )
      )
      .registerProvider('carenze', new CarenzeProvider(alunni, materie))
      .registerProvider('piani', new PianiProvider(alunni))
      .registerProvider('pianoFocus', new PianoFocusProvider())
      .registerProvider('documenti', new DocumentiProvider(logDocs, storicoDb))
      .registerProvider('carenzaFocus', new CarenzaFocusProvider(alunni))
      .registerProvider('rappresentanti', new RappresentantiProvider(classi))
      .registerProvider('statistiche', new StatisticheProvider(classi, docenti, alunni))
      .registerProvider('storicoClasse', new StoricoClasseProvider(storicoDb, classi))
      .registerProvider('storico', new StoricoProvider(storicoDb))
      .registerProvider(
        'pianiPersClasse',
        new PianiPersClasseProvider(classi, logDocs, alunni, storicoDb)
      )
      .registerProvider('documentiClasse', new DocumentiClasseProvider(classi, logDocs, storicoDb))
      .registerProvider(
        'dipartimentoFocus',
        new DipartimentoProvider(dipartimenti, docenti, materie, logDocs)
      )
      .registerProvider(
        'docenteAggregatoFocus',
        new DocenteAggregatoFocusProvider(classi, materie, teachingAssignments)
      );
  }
}
