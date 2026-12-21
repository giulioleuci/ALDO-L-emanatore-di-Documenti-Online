import { projectionDeps } from '../../context-engine/projectionDeps';
import type { IMateriaRepository } from '../../../domain/repositories/IMateriaRepository';
import type { ConfigurazioneEmail } from '../../../domain/entities/ConfigurazioneEmail';
import type { AggregatoreDati } from '../../services/AggregatoreDati';
import type { LogCartella } from '../../../domain/entities/LogCartella';
import type { LogDocumento } from '../../../domain/entities/LogDocumento';
import {
  parseFiltriSorgente,
  type EntitaSorgente
} from '../../../domain/specifications/FiltriSorgente';
import {
  DEFAULT_PIANI_PERS_TEMPLATE,
  mapCarenzeFormatoB,
  str,
  type DocumentoItem
} from './templates';

/** Scope resolved by RenderBoxesStep before invoking a DATI_SORGENTE accessor. */
export interface SourceScope {
  /** Explicit recipient competence classes take precedence over the CDU focus class. */
  classiCompetenza?: string[];
  classeId?: string;
  utenteEmail?: string;
  /** True for a docente-shaped recipient (final review fix, audit §5) — see AggregatoreDati.visibileAUtente. */
  isDocente?: boolean;
  dipartimentoId?: string;
}

const folderProjector = new CollectionProjector({ logger: projectionDeps.logger });

/** Titles shown in the standard container when BOX_CFG has no TITOLO. */
export const DEFAULT_TITLES: Record<string, string> = {
  carenze: 'Carenze rilevate',
  documenti: 'Documenti',
  documenti_dipartimento: 'Documenti di Dipartimento',
  cartelle: 'Cartelle',
  note: 'Note',
  assenze: 'Assenze',
  cattedre: '',
  testo_dinamico: '',
  piani_pers_da_inviare: 'Piani personalizzati da notificare',
  piani_pers_inviati: 'Piani personalizzati notificati'
};

/**
 * Aggregates per-box data from the CDU (the spec's `aggregatoreDati`, 11 §11):
 * enrichment happens here, where repositories are reachable, so the block
 * templates stay pure functions over serializable data.
 */
export function aggregaDati(
  cdu: Record<string, unknown>,
  materie: IMateriaRepository,
  documentiSorgente?: DocumentoItem[],
  cartelleSorgente?: DocumentoItem[]
): Record<string, unknown> {
  const focus = cdu['focus'] as import('../../context-engine/Cdu').ContestoFocusVM | undefined;
  const dettaglio = (focus?.alunno?.carenze?.elenco ?? []).map(({ materiaSigla, voto }) => ({
    materia: materiaSigla,
    voto
  }));
  const documenti =
    focus?.classe?.documenti ?? focus?.alunno?.documenti ?? focus?.dipartimento?.documenti;
  const items = documenti?.elenco ?? [];
  const storicoRef = documenti?.storico;
  const pianiPers = focus?.classe?.pianiPersonalizzati;
  const pianiItems = pianiPers?.elenco ?? [];
  const pianiStoricoRef = pianiPers?.storico;
  return {
    carenze: mapCarenzeFormatoB(dettaglio, materie),
    documenti: {
      items: documentiSorgente ?? items.filter((i) => i.tipo !== 'CARTELLA'),
      storicoRef
    },
    documentiDipartimento: { items: focus?.dipartimento?.documenti?.elenco ?? [] },
    cartelle: {
      items: cartelleSorgente ?? items.filter((i) => i.tipo === 'CARTELLA'),
      storicoRef: undefined
    },
    pianiPersDaInviare: {
      items: pianiItems.filter((i) => i.hasId && !i.isNotificato),
      storicoRef: pianiStoricoRef,
      defaultTemplate: DEFAULT_PIANI_PERS_TEMPLATE
    },
    pianiPersInviati: {
      // Historical plans (11 §11 new) belong only in the not-yet-notified box —
      // they help the recipient re-check what was sent last year before drafting
      // this year's. Omitting storicoRef here (not a config flag) makes the
      // omission unconditional, regardless of any BOX_CFG for this TIPO_BOX.
      items: pianiItems.filter((i) => i.isNotificato),
      storicoRef: undefined,
      defaultTemplate: ''
    }
  };
}

export function uniqueById<T extends { id?: string | null | undefined }>(items: T[]): T[] {
  const distinct = folderProjector.project(
    items.flatMap((item, index) =>
      item.id === null || item.id === undefined ? [] : [{ id: item.id, index }]
    ),
    [{ type: 'distinctBy', keys: ['id'] }]
  ).value as Array<{ index: number }>;
  return distinct.map(({ index }) => items[index]!);
}

function documentoItem(documento: LogDocumento): DocumentoItem {
  return {
    id: documento.id ?? undefined,
    nome: documento.nome,
    link: documento.getLink(),
    tipo: documento.tipo,
    idGen: documento.idGen,
    sottotipo: documento.getSottotipo(),
    stato: documento.getStato(),
    notificato: documento.isNotificato(),
    dataCreazione: documento.getDataCreazione()
  };
}

/**
 * `LogCartella` (LOG_FOLD) has no SOTTOTIPO/NOTIFICATO columns — a Drive
 * folder record has no document-lifecycle state to notify on. `sottotipo`/
 * `notificato` default to `''`/`false` to keep `DocumentoItem` a single
 * shape shared by both documents and folders.
 */
function cartellaItem(cartella: LogCartella): DocumentoItem {
  return {
    id: cartella.id ?? undefined,
    nome: cartella.nome,
    link: cartella.getLink(),
    tipo: 'CARTELLA',
    idGen: cartella.idGen,
    sottotipo: '',
    stato: '',
    notificato: false,
    dataCreazione: ''
  };
}

function isLegacyFilter(cfg: Record<string, unknown>): boolean {
  return (
    Object.prototype.hasOwnProperty.call(cfg, 'FILTRO_TIPO') ||
    Object.prototype.hasOwnProperty.call(cfg, 'FILTRO_STATO')
  );
}

function sourceMethodsFor(entita: EntitaSorgente): ReadonlySet<string> {
  return entita === 'documenti'
    ? new Set(['documentiPerClasse', 'documentiPerUtente', 'documentiPerDipartimento'])
    : new Set(['cartellePerClasse', 'cartellePerUtente', 'cartellePerDipartimento']);
}

/** One AggregatoreDati call per competence class for `*PerClasse`, a single scoped call otherwise. */
function sourceCalls(
  aggregatoreDati: AggregatoreDati,
  metodo: string,
  scope: SourceScope | undefined,
  filtri: unknown,
  logger: LoggerService
): Array<unknown[] | null> {
  if (!metodo.endsWith('PerClasse')) {
    return [
      aggregatoreDati.perMetodo(
        metodo,
        {
          ...(scope?.utenteEmail === undefined ? {} : { utenteEmail: scope.utenteEmail }),
          ...(scope?.isDocente === undefined ? {} : { isDocente: scope.isDocente }),
          ...(scope?.classiCompetenza === undefined
            ? {}
            : { classiCompetenza: scope.classiCompetenza }),
          ...(scope?.dipartimentoId === undefined ? {} : { dipartimentoId: scope.dipartimentoId }),
          ...(filtri === undefined ? {} : { filtri })
        },
        logger
      )
    ];
  }
  const classi = scope?.classiCompetenza?.length
    ? scope.classiCompetenza
    : scope?.classeId === undefined
      ? []
      : [scope.classeId];
  if (classi.length === 0) return [aggregatoreDati.perMetodo(metodo, { filtri }, logger)];
  return classi.map(
    (classeId) => aggregatoreDati.perMetodo(metodo, { classeId, filtri }, logger) ?? null
  );
}

function resolveSourceItems(
  cfg: Record<string, unknown>,
  entita: EntitaSorgente,
  aggregatoreDati: AggregatoreDati | undefined,
  scope: SourceScope | undefined,
  logger: LoggerService,
  confMailId: string
): DocumentoItem[] | undefined | null {
  const source = cfg['DATI_SORGENTE'];
  if (source === undefined) return undefined;
  if (!TypeGuards.isPlainObject(source)) {
    logger.warn(`CONF_MAIL ${confMailId}: DATI_SORGENTE non risolvibile — box saltato`);
    return null;
  }

  const { filtri, errori } = parseFiltriSorgente(source['filtri'], entita);
  if (errori.length > 0) {
    logger.error(`CONF_MAIL ${confMailId}: filtri ${entita} non validi: ${errori.join('; ')}`);
    return null;
  }

  const metodo = str(source['metodo']);
  if (metodo === '' || !sourceMethodsFor(entita).has(metodo) || aggregatoreDati === undefined) {
    logger.warn(`CONF_MAIL ${confMailId}: DATI_SORGENTE.metodo non risolvibile — box saltato`);
    return null;
  }

  const calls = sourceCalls(aggregatoreDati, metodo, scope, filtri, logger);
  if (calls.length === 0 || calls.some((items) => items === null)) return null;

  const entities = calls.flat();
  return entita === 'documenti'
    ? uniqueById(entities as LogDocumento[]).map(documentoItem)
    : uniqueById(entities as LogCartella[]).map(cartellaItem);
}

export interface ResolvedBoxConfiguration {
  cfg: Record<string, unknown>;
  index: number;
  tipo: string;
  sourceItems?: DocumentoItem[] | undefined;
}

/**
 * Single validation and source-resolution boundary for renderer instances and
 * dynamic attachments. Entity comes exclusively from a known TIPO_BOX; a
 * DATI_SORGENTE method can never reclassify an unrelated or unknown box.
 */
export function resolveBoxConfigurations(
  confMail: ConfigurazioneEmail,
  aggregatoreDati: AggregatoreDati | undefined,
  sourceScope: SourceScope | undefined,
  logger: LoggerService
): ResolvedBoxConfiguration[] {
  return confMail.getBoxes().flatMap((cfg, index) => {
    const tipo = str(cfg['TIPO_BOX']);
    if (tipo === '' || !(tipo in DEFAULT_TITLES)) return [];
    const isSource = tipo === 'documenti' || tipo === 'cartelle';
    if (isSource && isLegacyFilter(cfg)) {
      const legacy = ['FILTRO_TIPO', 'FILTRO_STATO'].filter((key) =>
        Object.prototype.hasOwnProperty.call(cfg, key)
      );
      logger.error(
        `CONF_MAIL ${confMail.id ?? ''}: chiavi legacy ${legacy.join(', ')} non ammesse; usa DATI_SORGENTE.filtri`
      );
      return [];
    }
    if (!isSource) return [{ cfg, index, tipo }];
    if (tipo === 'cartelle' && cfg['ALLEGA'] === true) {
      logger.warn(
        `CONF_MAIL ${confMail.id ?? ''}: sorgente cartelle non allegabile; allegati statici invariati`
      );
    }
    if (Object.prototype.hasOwnProperty.call(cfg, 'filtri')) {
      logger.error(`CONF_MAIL ${confMail.id ?? ''}: filtri deve comparire in DATI_SORGENTE.filtri`);
      return [];
    }
    const sourceItems = resolveSourceItems(
      cfg,
      tipo,
      aggregatoreDati,
      sourceScope,
      logger,
      confMail.id ?? ''
    );
    return sourceItems === null ? [] : [{ cfg, index, tipo, sourceItems }];
  });
}
