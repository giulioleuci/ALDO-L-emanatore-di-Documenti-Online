import type { IClasseRepository } from '../../domain/repositories/IClasseRepository';
import type { ICarenzaRepository } from '../../domain/repositories/ICarenzaRepository';
import type { ILogDocumentoRepository } from '../../domain/repositories/ILogDocumentoRepository';
import type { ILogCartellaRepository } from '../../domain/repositories/ILogCartellaRepository';
import type { IDipartimentoRepository } from '../../domain/repositories/IDipartimentoRepository';
import type { IMateriaRepository } from '../../domain/repositories/IMateriaRepository';
import type { Carenza } from '../../domain/entities/Carenza';
import type { LogDocumento } from '../../domain/entities/LogDocumento';
import type { LogCartella } from '../../domain/entities/LogCartella';
import type { Email } from '../../domain/value-objects/Email';
import { ClasseId } from '../../domain/value-objects/ClasseId';
import { DipartimentoId } from '../../domain/value-objects/DipartimentoId';
import {
  parseFiltriSorgente,
  specCartelle,
  specDocumenti,
  type EntitaSorgente,
  type FiltriSorgente
} from '../../domain/specifications/FiltriSorgente';
import { MateriePerDipartimentoSpec } from '../../domain/specifications/MateriePerDipartimentoSpec';

/**
 * Visibilità live (audit 2026-09-05 §5; corretta nella final review dello
 * stesso piano): il CSV UTENTI registrato in LOG_DOCS / LOG_FOLD è un audit
 * trail di chi era interessato alla generazione, non l'appartenenza corrente
 * — è append-only e non viene mai potato.
 *
 * Un docente (isDocente) vede una riga di classe se una delle sue classi di
 * competenza ATTUALI corrisponde — l'iscrizione storica in UTENTI non conta:
 * altrimenti un docente arrivato in corso d'anno non vedrebbe mai nulla.
 *
 * Un alunno/genitore vede una riga di classe solo se il proprio indirizzo è
 * ANCORA registrato in UTENTI *e* la classe è nel proprio scope live: la sola
 * appartenenza di classe non basta a concedere visibilità, altrimenti due
 * studenti della stessa classe vedrebbero i documenti personali (PDP, ecc.)
 * l'uno dell'altro — leak di dati personali trovato nella final review.
 *
 * Le righe senza CLASSI (documenti personali) restano sempre sul CSV, per
 * chiunque. Senza scope live (chiamate batch, prerequisiti) si torna al
 * comportamento storico, il massimo che si può sapere in quel contesto.
 */
function visibileAUtente(
  riga: { getClassi(): string[]; containsUtente(email: string): boolean },
  utenteEmail: string,
  classiCompetenza: string[] | undefined,
  isDocente: boolean | undefined
): boolean {
  const classi = riga.getClassi();
  if (classi.length === 0 || classiCompetenza === undefined) {
    return riga.containsUtente(utenteEmail);
  }
  const inScope = classi.some((classeId) => classiCompetenza.includes(classeId));
  return isDocente === true ? inScope : riga.containsUtente(utenteEmail) && inScope;
}

/**
 * AggregatoreDati (14 §2): the read-optimized query surface used by the email
 * box renderers and pipeline steps via `DATI_SORGENTE.metodo`. Its purpose is
 * N+1 prevention: each underlying table is loaded ONCE per instance and then
 * filtered in memory, so processing many recipients in one pipeline run does
 * not re-query per recipient. Keep one instance per pipeline execution (same
 * GAS session) and discard it afterwards.
 */
/** Repositories AggregatoreDati reads through; built once in the composition root. */
export interface AggregatoreRepos {
  classi: IClasseRepository;
  carenze: ICarenzaRepository;
  logDocs: ILogDocumentoRepository;
  logFold: ILogCartellaRepository;
  dipartimenti: IDipartimentoRepository;
  materie: IMateriaRepository;
}

type ScopeSorgente = 'Classe' | 'Utente' | 'Dipartimento';
type ScopedRow = {
  getClassi(): string[];
  containsUtente(email: string): boolean;
  containsMateria(materiaId: string): boolean;
};
/** One LOG_* table seen through the shared scope queries (`perScope`). */
interface Sorgente<T> {
  all(): T[];
  perClasse(classeId: string): T[];
  spec(filtri: FiltriSorgente): { isSatisfiedBy(row: T): boolean };
}

export class AggregatoreDati {
  private readonly classi: IClasseRepository;
  private readonly carenze: ICarenzaRepository;
  private readonly logDocs: ILogDocumentoRepository;
  private readonly logFold: ILogCartellaRepository;
  private readonly dipartimenti: IDipartimentoRepository;
  private readonly materie: IMateriaRepository;

  private carenzeCache: Carenza[] | null = null;
  private documentiCache: LogDocumento[] | null = null;
  private cartelleCache: LogCartella[] | null = null;

  private readonly documenti: Sorgente<LogDocumento> = {
    all: () => this.allDocumenti(),
    spec: specDocumenti,
    perClasse: (classeId) => {
      const classe = this.classi.findById(ClasseId.of(classeId));
      return classe === null ? [] : this.logDocs.findByClasse(classe);
    }
  };
  private readonly cartelle: Sorgente<LogCartella> = {
    all: () => this.allCartelle(),
    spec: specCartelle,
    perClasse: (classeId) => this.allCartelle().filter((c) => c.containsClasse(classeId))
  };

  constructor(repos: AggregatoreRepos) {
    ({
      classi: this.classi,
      carenze: this.carenze,
      logDocs: this.logDocs,
      logFold: this.logFold,
      dipartimenti: this.dipartimenti,
      materie: this.materie
    } = repos);
  }

  /** CARENZE of one student, most recent first (14 §2). */
  getCarenzePerAlunno(alunnoEmail: string): Carenza[] {
    return this.allCarenze()
      .filter((c) => c.studente === alunnoEmail)
      .sort((a, b) => b.data.localeCompare(a.data));
  }

  /** LOG_DOCS visibili all'utente: scope live sulle classi di competenza, CSV UTENTI per le righe personali (14 §2, audit §5). */
  getDocumentiPerUtente(
    utenteEmail: string,
    filtri?: FiltriSorgente,
    classiCompetenza?: string[],
    isDocente?: boolean
  ): LogDocumento[] {
    return this.perScope(
      this.documenti,
      'Utente',
      { utenteEmail, classiCompetenza, isDocente },
      filtri
    );
  }

  /** LOG_DOCS visible to the class, including parent-owned partner documents (14 §2). */
  getDocumentiPerClasse(classeId: string, filtri?: FiltriSorgente): LogDocumento[] {
    return this.perScope(this.documenti, 'Classe', { id: classeId }, filtri);
  }

  /** LOG_DOCS whose MATERIE intersects the department subject catalogue (14 §2). */
  getDocumentiPerDipartimento(dipartimentoId: string, filtri?: FiltriSorgente): LogDocumento[] {
    return this.perScope(this.documenti, 'Dipartimento', { id: dipartimentoId }, filtri);
  }

  /** LOG_FOLD whose CLASSI contains the class (14 §2). */
  getCartellePerClasse(classeId: string, filtri?: FiltriSorgente): LogCartella[] {
    return this.perScope(this.cartelle, 'Classe', { id: classeId }, filtri);
  }

  /** LOG_FOLD visibili all'utente: stessa regola di getDocumentiPerUtente (14 §2, audit §5). */
  getCartellePerUtente(
    utenteEmail: string,
    filtri?: FiltriSorgente,
    classiCompetenza?: string[],
    isDocente?: boolean
  ): LogCartella[] {
    return this.perScope(
      this.cartelle,
      'Utente',
      { utenteEmail, classiCompetenza, isDocente },
      filtri
    );
  }

  /** LOG_FOLD whose MATERIE intersects the department subject catalogue (14 §2). */
  getCartellePerDipartimento(dipartimentoId: string, filtri?: FiltriSorgente): LogCartella[] {
    return this.perScope(this.cartelle, 'Dipartimento', { id: dipartimentoId }, filtri);
  }

  /**
   * Nominal coordinator emails from CLASSI.COORD (14 §2). Supplenza-aware
   * coordinator resolution goes through RisolutoreRuoliService in the email
   * pipeline; this batch accessor returns the CLASSI.COORD holders directly.
   */
  getEmailCoordinatori(classeId: string): Email[] {
    const classe = this.classi.findById(ClasseId.of(classeId));
    if (classe === null) return [];
    return this.classi.getCoordinatoriArticolato(classe).map((d) => d.email);
  }

  /**
   * DATI_SORGENTE.metodo / PREREQUISITI[].metodo routing (14 §2): dispatches to
   * the matching accessor. An unrecognized method logs a warning and returns
   * null so the caller skips the box (same contract as an unknown TIPO_BOX,
   * 11 §5).
   */
  perMetodo(
    metodo: string,
    params: {
      alunnoEmail?: string;
      utenteEmail?: string;
      classeId?: string;
      dipartimentoId?: string;
      classiCompetenza?: string[];
      isDocente?: boolean;
      filtri?: unknown;
    },
    logger?: LoggerService
  ): unknown[] | null {
    const activeLogger = logger ?? new LoggerService();
    const scoped = /^(documenti|cartelle)Per(Classe|Utente|Dipartimento)$/.exec(metodo);
    if (scoped !== null) {
      return this.perMetodoScoped(
        scoped[1] as EntitaSorgente,
        scoped[2] as ScopeSorgente,
        params,
        activeLogger
      );
    }
    switch (metodo) {
      case 'carenzePerAlunno':
        return this.getCarenzePerAlunno(params.alunnoEmail ?? '');
      case 'emailCoordinatori':
        return this.getEmailCoordinatori(params.classeId ?? '');
      default:
        activeLogger.warn(
          `AggregatoreDati: metodo DATI_SORGENTE sconosciuto "${metodo}" — box saltato`
        );
        return null;
    }
  }

  /** `documentiPer*` / `cartellePer*` routing: validate filters and the scope argument, then query. */
  private perMetodoScoped(
    entita: EntitaSorgente,
    scope: ScopeSorgente,
    params: {
      utenteEmail?: string;
      classeId?: string;
      dipartimentoId?: string;
      classiCompetenza?: string[];
      isDocente?: boolean;
      filtri?: unknown;
    },
    logger: LoggerService
  ): unknown[] | null {
    const metodo = `${entita}Per${scope}`;
    const filtri = this.parseFiltri(params.filtri, entita, metodo, logger);
    if (filtri === null) return null;
    let arg: {
      id?: string;
      utenteEmail?: string;
      classiCompetenza?: string[];
      isDocente?: boolean;
    };
    if (scope === 'Utente') {
      if (!TypeGuards.isNonEmptyString(params.utenteEmail))
        return this.warnScope(metodo, 'utenteEmail mancante', logger);
      arg = params;
    } else {
      const id = scope === 'Classe' ? params.classeId : params.dipartimentoId;
      const esiste = scope === 'Classe' ? this.classeEsiste(id) : this.dipartimentoEsiste(id);
      if (!esiste) {
        const nome = scope === 'Classe' ? 'classeId' : 'dipartimentoId';
        return this.warnScope(metodo, `${nome} mancante o non risolvibile`, logger);
      }
      arg = { id: id! };
    }
    return entita === 'documenti'
      ? this.perScope(this.documenti, scope, arg, filtri)
      : this.perScope(this.cartelle, scope, arg, filtri);
  }

  private perScope<T extends ScopedRow>(
    sorgente: Sorgente<T>,
    scope: ScopeSorgente,
    arg: {
      id?: string | undefined;
      utenteEmail?: string | undefined;
      classiCompetenza?: string[] | undefined;
      isDocente?: boolean | undefined;
    },
    filtri?: FiltriSorgente
  ): T[] {
    let righe: T[];
    if (scope === 'Classe') righe = sorgente.perClasse(arg.id ?? '');
    else if (scope === 'Dipartimento')
      righe = this.scopedToDipartimento(sorgente.all(), arg.id ?? '');
    else {
      righe = sorgente
        .all()
        .filter((riga) =>
          visibileAUtente(riga, arg.utenteEmail ?? '', arg.classiCompetenza, arg.isDocente)
        );
    }
    if (filtri === undefined) return righe;
    const spec = sorgente.spec(filtri);
    return righe.filter((riga) => spec.isSatisfiedBy(riga));
  }

  private parseFiltri(
    raw: unknown,
    entita: EntitaSorgente,
    metodo: string,
    logger: LoggerService
  ): FiltriSorgente | undefined | null {
    const { filtri, errori } = parseFiltriSorgente(raw, entita);
    if (errori.length === 0) return filtri;
    logger.warn(`AggregatoreDati: filtri non validi per ${metodo}: ${errori.join('; ')}`);
    return null;
  }

  private warnScope(metodo: string, motivo: string, logger: LoggerService): null {
    logger.warn(`AggregatoreDati: ${metodo} — ${motivo}; box saltato`);
    return null;
  }

  private classeEsiste(classeId: string | undefined): boolean {
    if (!TypeGuards.isNonEmptyString(classeId)) return false;
    return this.classi.findById(ClasseId.of(classeId)) !== null;
  }

  private dipartimentoEsiste(dipartimentoId: string | undefined): boolean {
    if (!TypeGuards.isNonEmptyString(dipartimentoId)) return false;
    return this.dipartimenti.findByIdCached(DipartimentoId.of(dipartimentoId)) !== null;
  }

  private scopedToDipartimento<T extends { containsMateria(materiaId: string): boolean }>(
    source: T[],
    dipartimentoId: string
  ): T[] {
    const dipartimento = this.dipartimenti.findByIdCached(DipartimentoId.of(dipartimentoId));
    if (dipartimento === null) return [];
    const spec = new MateriePerDipartimentoSpec(dipartimento);
    const materie = this.materie
      .findAllCached()
      .filter((materia) => spec.isSatisfiedBy(materia))
      .map((materia) => materia.id)
      .filter((id): id is string => id !== null);
    return source.filter((item) => materie.some((materia) => item.containsMateria(materia)));
  }

  private allCarenze(): Carenza[] {
    if (this.carenzeCache === null) this.carenzeCache = this.carenze.findAll();
    return this.carenzeCache;
  }
  private allDocumenti(): LogDocumento[] {
    if (this.documentiCache === null) this.documentiCache = this.logDocs.findAll();
    return this.documentiCache;
  }
  private allCartelle(): LogCartella[] {
    if (this.cartelleCache === null) this.cartelleCache = this.logFold.findAll();
    return this.cartelleCache;
  }
}
