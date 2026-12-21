import type { ITemplateEngine } from '../../ports/ITemplateEngine';
import type { IMateriaRepository } from '../../../domain/repositories/IMateriaRepository';
import type { DocumentoStoricoConTipo } from '../../storico/StoricoDocumentiService';
import type { CattedraVM } from '../../context-engine/Cdu';

/**
 * Box Rendering System (11 §5/§11) on ComposableContentLib (L4): every
 * `TIPO_BOX` is a library `SimpleContentBlock` whose HTML template is an ALDO
 * *function* template registered on an `HtmlRenderer`; `CONF_MAIL.BOX_CFG` is
 * mapped 1:1 onto a library `CompositionRecipe` and executed by
 * `ContentComposer` (ordering, visibility, empty-hiding, error isolation all
 * come from the library). ALDO owns only the HTML of each box and the
 * data aggregation from the serialized CDU.
 */

/** CarenzeMapper "formato B" row (11 §11): CDU carenza enriched with MATERIE styling. */
export interface CarenzaFormatoB {
  sigla: string;
  nome: string;
  colore: string;
  colore2: string;
  simbolo: string;
  nomeSintesi: string;
  descrizione: string;
}

export interface DocumentoItem {
  id?: string | undefined;
  nome: string;
  link: string;
  tipo: string;
  idGen: string;
  sottotipo: string;
  stato: string;
  notificato: boolean;
  dataCreazione: string;
}

export interface PianoPersonalizzatoRow {
  id?: string | undefined;
  nome: string;
  link: string;
  sottotipo: string;
  sottotipoLabel: string;
  generatoreId: string;
  isNotificato: boolean;
  studente?: { nomeCompleto: string; email: string };
  classe?: { nome: string };
}

export const DEFAULT_PIANI_PERS_TEMPLATE =
  '<li><a href="{{corrente.link}}" target="_blank">{{corrente.studente.nomeCompleto}} - {{corrente.classe.nome}} - {{corrente.sottotipoLabel}}</a>' +
  '{{#storico}} - <a href="{{link}}" target="_blank">piano dell\'anno precedente</a>{{/storico}}</li>';

/**
 * One rendered box exposed at `cdu.render.boxes[TIPO_BOX]` and, for every
 * instance, at `cdu.render.boxes[`${TIPO_BOX}_${index}`]` (02, 11 §5).
 */
export interface RenderedBox {
  id: string;
  titolo: string;
  html: string;
  isVuoto: boolean;
  isVisibile: boolean;
}

export const DEFAULT_BORDER = '#ddd';
export const PIANI_PERS_DA_INVIARE_BORDER = '#C62828';
export const INSTANCE_SOURCE_DATA_PATH = '__ALDO_SOURCE_DATA_PATH';

export function str(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

/** FormattatoreDatiEmail standard container (11 §11). */
export function wrapBox(titolo: string, coloreBordo: string, contenutoInterno: string): string {
  return (
    `<div style="margin:20px 0; padding:15px; border-left:4px solid ${HtmlSanitizer.safeColor(coloreBordo, DEFAULT_BORDER)}; background-color:#f9f9f9;">` +
    `<h3 style="margin:0 0 10px 0; color:#333; font-size:16px;">${HtmlSanitizer.escapeHtml(titolo)}</h3>` +
    `${contenutoInterno}</div>`
  );
}

/** Enriches the CDU carenze dettaglio with MATERIE colours/symbol (formato B, 11 §11). */
export function mapCarenzeFormatoB(
  dettaglio: Array<{ materia: string; voto: string }>,
  materie: IMateriaRepository
): CarenzaFormatoB[] {
  return dettaglio.map((d) => {
    const materia = materie.findById(d.materia);
    return {
      sigla: d.materia,
      nome: materia?.nome ?? d.materia,
      colore: materia?.colore1 ?? DEFAULT_BORDER,
      colore2: materia?.colore2 ?? '',
      simbolo: materia?.simbolo ?? '',
      nomeSintesi: materia !== null && materia.sintesi !== '' ? materia.sintesi : d.materia,
      descrizione: `Voto ${d.voto}`
    };
  });
}

function renderCarenzeBox(data: unknown): string {
  const rows = data as CarenzaFormatoB[];
  return rows
    .map((r) => {
      const titolo = r.simbolo !== '' ? `${r.simbolo} ${r.nome}` : r.nome;
      return (
        `<div style="border-left:4px solid ${HtmlSanitizer.safeColor(r.colore, DEFAULT_BORDER)}; padding:12px 12px 12px 16px; margin-bottom:10px;">` +
        `<h3 style="margin:0 0 8px 0; font-size:16px; color:#333;">${HtmlSanitizer.escapeHtml(titolo)}</h3>` +
        `<div style="font-size:14px; color:#555; line-height:1.5;">${HtmlSanitizer.escapeHtml(r.descrizione)}</div></div>`
      );
    })
    .join('');
}

function wrapUl(righe: string): string {
  return `<ul style="margin:0; padding-left:20px; font-size:14px; color:#555;">${righe}</ul>`;
}

function renderRigaStandard(items: DocumentoItem[], displayMode: string): string {
  const righe = items
    .map((d) => {
      const href = HtmlSanitizer.escapeHtml(HtmlSanitizer.safeUrl(d.link));
      switch (displayMode) {
        case 'link':
          return `<li><a href="${href}" target="_blank">${href}</a></li>`;
        case 'nome+link':
          return `<li>${HtmlSanitizer.escapeHtml(d.nome)} — <a href="${href}" target="_blank">${href}</a></li>`;
        case 'sololink':
          return `<li><a href="${href}" target="_blank">Apri</a></li>`;
        default:
          return `<li><a href="${href}" target="_blank">${HtmlSanitizer.escapeHtml(d.nome)}</a></li>`;
      }
    })
    .join('');
  return wrapUl(righe);
}

/**
 * WorkspaceTemplateEngine's `{{var}}` deliberately does NOT HTML-escape
 * (`_escapedValue` in the vendored `Mustache.js` is a plain `String(value)` —
 * its own `_escapeHtml` helper is dead code, unused, because the same engine
 * also renders Docs/Sheets output where HTML entities must NOT appear as
 * literal text). So `templateRiga` interpolation gets no escaping for free.
 * Only `nome`/`link` are treated as untrusted free text here (the same fields
 * `renderRigaStandard` escapes) — `tipo`/`stato`/`dataCreazione`/`idGen`/`anno`
 * are generator-assigned codes and dates, not user-authored text, so they are
 * passed through unescaped, same as `renderRigaStandard` does for its own
 * non-nome/link fields.
 */
function escapeNomeLink<T extends { nome: string; link: string }>(d: T): T {
  return {
    ...d,
    nome: HtmlSanitizer.escapeHtml(d.nome),
    link: HtmlSanitizer.escapeHtml(HtmlSanitizer.safeUrl(d.link))
  };
}

function renderDocumentiBox(
  data: unknown,
  options: { config: Record<string, unknown> },
  templates: ITemplateEngine
): string {
  const { items, storicoRef } = data as {
    items: DocumentoItem[];
    storicoRef?: LazyRef<DocumentoStoricoConTipo[]>;
  };
  const arricchisci = options.config['ARRICCHISCI_CON_STORICO'] === true;
  const configArricchimento = options.config['CONFIG_ARRICCHIMENTO'] as
    Record<string, unknown> | undefined;
  const templateRiga = arricchisci ? str(configArricchimento?.['TEMPLATE_RIGA']) : '';

  if (templateRiga === '' || storicoRef === undefined)
    return renderRigaStandard(items, str(options.config['DISPLAY_MODE']));

  // arricchisciConStorico (11 §11, 13 §4): storico entries are matched to the
  // current item by ID_GEN, not the display TIPO — the historical DTO keeps
  // the generator id in its dedicated `idGen` field.
  const storico = storicoRef.get();
  const righe = items
    .map((corrente) => {
      const storicoCorrente = storico.filter((s) => s.idGen === corrente.idGen).map(escapeNomeLink);
      return templates.processString(templateRiga, {
        corrente: escapeNomeLink(corrente),
        storico: storicoCorrente
      });
    })
    .join('');
  return wrapUl(righe);
}

/**
 * Shared renderer for `piani_pers_da_inviare`/`piani_pers_inviati` (11 §11
 * new): filters the shared pianiPersonalizzati item list by `notificato`,
 * then renders each row via a Mustache template — a built-in default for
 * `piani_pers_da_inviare` (so the historical "sent last year too" line works
 * with zero BOX_CFG configuration), falling back to plain rows otherwise,
 * both overridable via the existing CONFIG_ARRICCHIMENTO.TEMPLATE_RIGA key.
 */
function renderPianiPersBox(
  data: unknown,
  options: { config: Record<string, unknown> },
  templates: ITemplateEngine,
  logger: LoggerService,
  forceBuiltInTemplate = false
): string {
  const { items, storicoRef, defaultTemplate } = data as {
    items: PianoPersonalizzatoRow[];
    storicoRef?: LazyRef<DocumentoStoricoConTipo[]>;
    defaultTemplate: string;
  };
  const arricchisci = options.config['ARRICCHISCI_CON_STORICO'];
  const configArricchimento = options.config['CONFIG_ARRICCHIMENTO'] as
    Record<string, unknown> | undefined;
  const explicitTemplate = str(configArricchimento?.['TEMPLATE_RIGA']);
  const wantsHistorical = typeof arricchisci === 'boolean' ? arricchisci : defaultTemplate !== '';
  const templateRiga = forceBuiltInTemplate
    ? DEFAULT_PIANI_PERS_TEMPLATE
    : wantsHistorical
      ? explicitTemplate !== ''
        ? explicitTemplate
        : defaultTemplate
      : '';

  if (templateRiga === '') {
    const righe = items
      .map((d) => {
        const href = HtmlSanitizer.escapeHtml(HtmlSanitizer.safeUrl(d.link));
        const alunno =
          d.studente !== undefined ? HtmlSanitizer.escapeHtml(d.studente.nomeCompleto) : '';
        const classeNome = d.classe !== undefined ? HtmlSanitizer.escapeHtml(d.classe.nome) : '';
        const testo = `${alunno} - ${classeNome} - ${HtmlSanitizer.escapeHtml(d.sottotipoLabel)}`;
        return `<li><a href="${href}" target="_blank">${testo}</a></li>`;
      })
      .join('');
    return wrapUl(righe);
  }

  let storico: DocumentoStoricoConTipo[] = [];
  try {
    storico = storicoRef?.get() ?? [];
  } catch (err) {
    // A missing/unavailable prior-year database must not suppress current plans.
    const message = BaseError.messageOf(err);
    logger.warn(`Piani personalizzati: storico non disponibile (${message})`);
    storico = [];
  }
  const righe = items
    .map((corrente) => {
      const storicoCorrente = storico
        .filter(
          (s) =>
            s.sottotipo === corrente.sottotipo &&
            (corrente.studente === undefined || s.studenteEmail === corrente.studente.email)
        )
        .map(escapeNomeLink);
      return templates.processString(templateRiga, {
        corrente: {
          ...corrente,
          nome: HtmlSanitizer.escapeHtml(corrente.nome),
          link: HtmlSanitizer.escapeHtml(HtmlSanitizer.safeUrl(corrente.link)),
          sottotipo: HtmlSanitizer.escapeHtml(corrente.sottotipo),
          sottotipoLabel: HtmlSanitizer.escapeHtml(corrente.sottotipoLabel),
          ...(corrente.studente !== undefined
            ? {
                studente: {
                  ...corrente.studente,
                  nomeCompleto: HtmlSanitizer.escapeHtml(corrente.studente.nomeCompleto),
                  email: HtmlSanitizer.escapeHtml(corrente.studente.email)
                }
              }
            : {}),
          ...(corrente.classe !== undefined
            ? {
                classe: { ...corrente.classe, nome: HtmlSanitizer.escapeHtml(corrente.classe.nome) }
              }
            : {})
        },
        storico: storicoCorrente
      });
    })
    .join('');
  return wrapUl(righe);
}

function renderNoteBox(data: unknown): string {
  // CARENZE.NOTE is free text (11 §11) — escaped before interpolation.
  return `<div style="font-size:14px; color:#555; line-height:1.5;">${HtmlSanitizer.escapeHtml(String(data))}</div>`;
}

function renderAssenzeBox(): string {
  return (
    '<div style="font-size:14px; color:#b30000;">' +
    '<strong>⚠️ Si segnala un numero elevato di assenze.</strong></div>'
  );
}

function renderCattedreBox(data: unknown): string {
  const { elenco, orePot } = data as { elenco: CattedraVM[]; orePot?: unknown };
  const righe = elenco
    .map((c) => {
      const materie = c.materie
        .map(
          (m) =>
            `${HtmlSanitizer.escapeHtml(m.nome)}${m.isItp ? ' <span style="font-size:11px;color:#888;">(ITP)</span>' : ''}`
        )
        .join(', ');
      return `<li><strong>${HtmlSanitizer.escapeHtml(c.classe.nome)}</strong> — ${materie}</li>`;
    })
    .join('');
  if (!(typeof orePot === 'number' && Number.isFinite(orePot) && orePot > 0)) {
    return wrapUl(righe);
  }
  const unita = String(new PluralizeFilter().execute(orePot, 'ora', 'ore'));
  return wrapUl(`${righe}<li>Ore di potenziamento: ${orePot} ${unita}</li>`);
}

/**
 * Composer wired with the registered TIPO_BOX blocks (11 §11). Blocks read
 * their data from the serialized composition context (`boxdata.*` aggregated by
 * `renderBoxes`, full CDU for `testo_dinamico`).
 */
export function createBoxComposer(
  logger: LoggerService,
  templates: ITemplateEngine
): ContentComposer {
  const blocks = new BlockRegistry({ logger });
  const simple = (
    id: string,
    name: string,
    dataExtractor: (ctx: BlockDataContextLike) => unknown,
    emptyChecker: (data: unknown) => boolean
  ): void => {
    blocks.register({
      definition: { id, name, supportedFormats: ['html'], emptyBehavior: 'HIDE' },
      factory: (definition, config) => {
        const sourceDataPath = str(config[INSTANCE_SOURCE_DATA_PATH]);
        return new SimpleContentBlock(definition, {
          ...config,
          dataExtractor:
            sourceDataPath === '' ? dataExtractor : (ctx) => ctx.get(sourceDataPath, undefined),
          emptyChecker,
          templates: { html: id }
        });
      }
    });
  };

  simple(
    'carenze',
    'Carenze',
    (ctx) => ctx.get('boxdata.carenze', []),
    (d) => (d as unknown[]).length === 0
  );
  simple(
    'documenti',
    'Documenti',
    (ctx) => ctx.get('boxdata.documenti', { items: [], storicoRef: undefined }),
    (d) => (d as { items: unknown[] }).items.length === 0
  );
  simple(
    'documenti_dipartimento',
    'Documenti di Dipartimento',
    (ctx) => ctx.get('boxdata.documentiDipartimento', { items: [] }),
    (d) => (d as { items: unknown[] }).items.length === 0
  );
  simple(
    'cartelle',
    'Cartelle',
    (ctx) => ctx.get('boxdata.cartelle', { items: [], storicoRef: undefined }),
    (d) => (d as { items: unknown[] }).items.length === 0
  );
  simple(
    'piani_pers_da_inviare',
    'Piani personalizzati da notificare',
    (ctx) =>
      ctx.get('boxdata.pianiPersDaInviare', {
        items: [],
        storicoRef: undefined,
        defaultTemplate: ''
      }),
    (d) => (d as { items: unknown[] }).items.length === 0
  );
  simple(
    'piani_pers_inviati',
    'Piani personalizzati notificati',
    (ctx) =>
      ctx.get('boxdata.pianiPersInviati', {
        items: [],
        storicoRef: undefined,
        defaultTemplate: ''
      }),
    (d) => (d as { items: unknown[] }).items.length === 0
  );
  simple(
    'note',
    'Note',
    (ctx) => str(ctx.get('focus.carenza.note', '')),
    (d) => String(d).trim() === ''
  );
  simple(
    'assenze',
    'Assenze',
    (ctx) => ctx.get('focus.carenza.hasAssenze', false) === true,
    (d) => d !== true
  );
  simple(
    'cattedre',
    'Cattedre',
    (ctx) => ctx.get('destinatario.cattedre', { elenco: [], orePot: 0 }),
    (d) => (d as { elenco: unknown[] }).elenco.length === 0
  );
  // testo_dinamico: sempre visibile (MOSTRA_SE_VUOTO implicito, 11 §11); data = whole CDU.
  blocks.register({
    definition: {
      id: 'testo_dinamico',
      name: 'Testo dinamico',
      supportedFormats: ['html'],
      emptyBehavior: 'SHOW_EMPTY'
    },
    factory: (definition, config) =>
      new SimpleContentBlock(definition, {
        ...config,
        dataExtractor: (ctx) => ctx.getAll(),
        emptyChecker: () => false,
        templates: { html: 'testo_dinamico' }
      })
  });

  const renderers = new RendererRegistry({ logger, registerDefaults: false });
  renderers.register(
    new HtmlRenderer({
      logger,
      templates: {
        carenze: (data) => renderCarenzeBox(data),
        documenti: (data, options) => renderDocumentiBox(data, options, templates),
        documenti_dipartimento: (data, options) => renderDocumentiBox(data, options, templates),
        cartelle: (data, options) => renderDocumentiBox(data, options, templates),
        piani_pers_da_inviare: (data, options) =>
          renderPianiPersBox(data, options, templates, logger, true),
        piani_pers_inviati: (data, options) => renderPianiPersBox(data, options, templates, logger),
        note: (data) => renderNoteBox(data),
        assenze: () => renderAssenzeBox(),
        cattedre: (data) => renderCattedreBox(data),
        testo_dinamico: (data, options) =>
          templates.processStringEscaped(
            str(options.config['CONTENUTO']),
            data as Record<string, unknown>
          )
      }
    })
  );

  return new ContentComposer({ blockRegistry: blocks, rendererRegistry: renderers, logger });
}
