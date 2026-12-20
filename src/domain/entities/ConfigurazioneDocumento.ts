import {
  DuplicazioneDocumento,
  FormatoOutput,
  GestioneArticolazione,
  GeneratoreAxis
} from '../value-objects/enums';
import { COL_CONF_DOC } from '../schema';
import { AldoEntity } from './AldoEntity';
import { ConfigurationError, PipelineError } from '../errors/DomainError';

/** The subset of PARAMETRI this entity's own constructor validates (spec §5.2.2) — typed narrowly so a
 * typo'd flag name is a compile error here, not a silently-ignored key. PARAMETRI also carries other,
 * generator-specific parameters (e.g. `sheetName`, `includiStorico`, `classiTarget`) read by individual
 * strategies/providers via the untyped `getParametri()` bag — those are intentionally out of this type. */
interface DocumentoParametriFlags {
  aggiungiMaterie?: boolean;
  aggiungiMaterieConPermessi?: boolean;
  /** Colonne materia: esclude il sostegno (`SOS`). Default `true`; solo `false` lo include. */
  escludiSostegno?: boolean;
  tabelleImportate?: boolean;
  /** `LOG_DOCS.ID_GEN` of the class's source Doc whose tables `{{TABELLA_DOC:...}}` markers copy (e.g. `PIANO_LAVORO`). */
  tabelleDaDoc?: string;
}

export type ConfigurazioneDocumentoData = {
  [COL_CONF_DOC.ID]?: string;
  [COL_CONF_DOC.TIPO]?: string;
  [COL_CONF_DOC.GENERATORE]?: string;
  [COL_CONF_DOC.CONDIZIONE]?: string;
  [COL_CONF_DOC.MODELLI]?: string | null;
  [COL_CONF_DOC.FILE_NAME]?: unknown;
  [COL_CONF_DOC.PATH_OUT]?: unknown;
  [COL_CONF_DOC.DUPLICAZIONE]?: unknown;
  [COL_CONF_DOC.PERMESSI]?: string | null;
  [COL_CONF_DOC.POST_PROCESSO]?: unknown;
  [COL_CONF_DOC.PARAMETRI]?: string | null;
  [COL_CONF_DOC.GESTIONE_ARTICOLAZIONE]?: string;
  [COL_CONF_DOC.FORMATO]?: string;
  [COL_CONF_DOC.REGISTRA_DOC]?: unknown;
  [COL_CONF_DOC.REGISTRA_FOLD]?: unknown;
};

/**
 * CONF_DOC entity (PK = ID) — declarative definition of a generable document
 * type (ref 04, 06 §8). Aggregate Root correlated to LogDocumento/LogCartella.
 * Condition evaluation (shouldGenerate via ExpressionEngine) and conditional
 * MODELLI selection land with the ContextEngine/expression increment; here the
 * simple-form template id and the static config accessors are provided.
 */
/** Evaluates a boolean CONDIZIONE against the CDU (GasExpressionEngineLib behind a port). */
export interface IConditionEvaluator {
  evaluateBoolean(expression: string, context: Record<string, unknown>): boolean;
}

interface ModelloCondizionale {
  condizione?: string;
  templateId?: string;
}

export class ConfigurazioneDocumento extends AldoEntity {
  public readonly tipo: string;
  public readonly generatore: GeneratoreAxis;
  public readonly formato: FormatoOutput;
  public readonly gestioneArticolazione: GestioneArticolazione;
  /** DUPLICAZIONE=PERMESSA; anything else (incl. blank) behaves as NEGATA, like CheckDuplicatesStep. */
  public readonly duplicazionePermessa: boolean;
  private readonly modelliRaw: string | null;
  private readonly condizioneRaw: string;
  private readonly parametriRaw: string | null;
  private readonly permessiRaw: string | null;

  constructor(data: ConfigurazioneDocumentoData = {}) {
    super(data);
    this.id = typeof data[COL_CONF_DOC.ID] === 'string' ? (data[COL_CONF_DOC.ID] as string) : null;
    this.tipo =
      typeof data[COL_CONF_DOC.TIPO] === 'string' ? (data[COL_CONF_DOC.TIPO] as string) : '';
    const generatoreRaw = data[COL_CONF_DOC.GENERATORE];
    if (!Object.values(GeneratoreAxis).includes(generatoreRaw as GeneratoreAxis)) {
      throw new ConfigurationError(
        `CONF_DOC ${this.id ?? '?'}: GENERATORE non valido: ${String(generatoreRaw)}`
      );
    }
    this.generatore = generatoreRaw as GeneratoreAxis;
    const formatoRaw = data[COL_CONF_DOC.FORMATO];
    if (formatoRaw !== FormatoOutput.GDOC && formatoRaw !== FormatoOutput.GSHEET) {
      throw new ConfigurationError(
        `CONF_DOC ${this.id ?? '?'}: FORMATO non valido: ${String(formatoRaw)}`
      );
    }
    this.formato = formatoRaw;
    this.gestioneArticolazione =
      data[COL_CONF_DOC.GESTIONE_ARTICOLAZIONE] === GestioneArticolazione.ARTICOLATA
        ? GestioneArticolazione.ARTICOLATA
        : GestioneArticolazione.COMPLETA;
    this.duplicazionePermessa = data[COL_CONF_DOC.DUPLICAZIONE] === DuplicazioneDocumento.PERMESSA;
    this.modelliRaw =
      typeof data[COL_CONF_DOC.MODELLI] === 'string'
        ? (data[COL_CONF_DOC.MODELLI] as string)
        : null;
    this.condizioneRaw =
      typeof data[COL_CONF_DOC.CONDIZIONE] === 'string'
        ? (data[COL_CONF_DOC.CONDIZIONE] as string)
        : '';
    this.parametriRaw =
      typeof data[COL_CONF_DOC.PARAMETRI] === 'string'
        ? (data[COL_CONF_DOC.PARAMETRI] as string)
        : null;
    this.permessiRaw =
      typeof data[COL_CONF_DOC.PERMESSI] === 'string'
        ? (data[COL_CONF_DOC.PERMESSI] as string)
        : null;

    const parametri = this.getParametri() as DocumentoParametriFlags;
    const aggiungiMaterie = Boolean(parametri.aggiungiMaterie);
    const aggiungiMaterieConPermessi = Boolean(parametri.aggiungiMaterieConPermessi);
    if (
      this.formato === FormatoOutput.GSHEET &&
      (parametri.tabelleImportate === true || parametri.tabelleDaDoc !== undefined)
    ) {
      throw new ConfigurationError(
        "L'importazione tabelle è supportata unicamente su formato GDOC"
      );
    }
    if (this.formato === FormatoOutput.GDOC && (aggiungiMaterie || aggiungiMaterieConPermessi)) {
      throw new ConfigurationError(
        'Le colonne materie sono supportate unicamente su formato GSHEET'
      );
    }
    if (
      (this.generatore === GeneratoreAxis.DIPARTIMENTO ||
        this.generatore === GeneratoreAxis.DOCENTE) &&
      (aggiungiMaterie || aggiungiMaterieConPermessi)
    ) {
      throw new ConfigurationError(
        `Le colonne materie non sono applicabili all'asse ${this.generatore} (nessun consiglio di classe)`
      );
    }
    if (aggiungiMaterie && aggiungiMaterieConPermessi) {
      throw new ConfigurationError(
        'aggiungiMaterie e aggiungiMaterieConPermessi sono mutuamente esclusivi'
      );
    }
  }

  getCondizione(): string | null {
    return this.condizioneRaw.trim() === '' ? null : this.condizioneRaw;
  }

  getParametri(): Record<string, unknown> {
    // Blank cells ('' after a live Sheets round-trip, or null) are an empty configuration.
    return CellValueCoercion.parseJson<Record<string, unknown>>(this.parametriRaw, {});
  }

  /** Parsed CONF_DOC.PERMESSI; an unset Sheets cell is an empty configuration. */
  getPermessi(): Record<string, unknown> {
    return CellValueCoercion.parseJson<Record<string, unknown>>(this.permessiRaw, {});
  }

  getModelli(): Record<string, unknown> {
    return CellValueCoercion.parseJson<Record<string, unknown>>(this.modelliRaw, {});
  }

  /** Raw parsed MODELLI: the simple object form `{templateId}` or the conditional array. */
  getModelliJson(): unknown {
    return CellValueCoercion.parseJson<unknown>(this.modelliRaw, null);
  }

  /** Template id in the simple MODELLI form {"templateId": "..."}; null otherwise (ref 06 §8). */
  getTemplateIdSemplice(): string | null {
    const t = this.getModelli().templateId;
    return typeof t === 'string' && t.length > 0 ? t : null;
  }

  /** Whether the document must be generated for the CDU context: no CONDIZIONE → true (ref 06 §8, 10 Step 1). */
  shouldGenerate(context: Record<string, unknown>, engine: IConditionEvaluator): boolean {
    const condizione = this.getCondizione();
    return condizione === null || engine.evaluateBoolean(condizione, context);
  }

  /**
   * Resolves the Drive template id, supporting both MODELLI forms (ref 10 Step 6): the simple
   * object `{templateId}`, or a conditional array whose first entry with a satisfied `condizione`
   * wins. Throws when no template applies.
   */
  resolveTemplateId(context: Record<string, unknown>, engine: IConditionEvaluator): string {
    const json = this.getModelliJson();
    if (Array.isArray(json)) {
      for (const modello of json as ModelloCondizionale[]) {
        const cond = modello.condizione;
        if (
          typeof modello.templateId === 'string' &&
          (cond === undefined || cond === 'true' || engine.evaluateBoolean(cond, context))
        ) {
          return modello.templateId;
        }
      }
      throw new PipelineError(
        `CONF_DOC ${this.id ?? '?'}: nessun template applicabile per il contesto`
      );
    }
    const semplice = this.getTemplateIdSemplice();
    if (semplice === null)
      throw new PipelineError(`CONF_DOC ${this.id ?? '?'}: MODELLI privo di templateId`);
    return semplice;
  }

  override toData(): EntityData {
    return {
      [COL_CONF_DOC.ID]: this.id,
      [COL_CONF_DOC.TIPO]: this.tipo,
      [COL_CONF_DOC.GENERATORE]: this.generatore,
      [COL_CONF_DOC.FORMATO]: this.formato,
      [COL_CONF_DOC.GESTIONE_ARTICOLAZIONE]: this.gestioneArticolazione,
      [COL_CONF_DOC.MODELLI]: this.modelliRaw,
      [COL_CONF_DOC.CONDIZIONE]: this.condizioneRaw,
      [COL_CONF_DOC.PARAMETRI]: this.parametriRaw,
      [COL_CONF_DOC.PERMESSI]: this.permessiRaw
    };
  }

  static fromData(data: Record<string, unknown>): ConfigurazioneDocumento {
    return new ConfigurazioneDocumento(data);
  }
}
