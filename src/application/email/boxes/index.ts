import type { ITemplateEngine } from '../../ports/ITemplateEngine';
import type { IMateriaRepository } from '../../../domain/repositories/IMateriaRepository';
import type { ConfigurazioneEmail } from '../../../domain/entities/ConfigurazioneEmail';
import type { DocumentoStoricoConTipo } from '../../storico/StoricoDocumentiService';
import type { AggregatoreDati } from '../../services/AggregatoreDati';
import {
  DEFAULT_BORDER,
  INSTANCE_SOURCE_DATA_PATH,
  PIANI_PERS_DA_INVIARE_BORDER,
  str,
  wrapBox,
  type DocumentoItem,
  type PianoPersonalizzatoRow,
  type RenderedBox
} from './templates';
import {
  DEFAULT_TITLES,
  aggregaDati,
  resolveBoxConfigurations,
  uniqueById,
  type ResolvedBoxConfiguration,
  type SourceScope
} from './data';

export { createBoxComposer, mapCarenzeFormatoB, wrapBox } from './templates';
export type { CarenzaFormatoB, DocumentoItem, RenderedBox } from './templates';
export type { SourceScope } from './data';

export interface RenderBoxesOptions {
  aggregatoreDati?: AggregatoreDati;
  sourceScope?: SourceScope;
  logger?: LoggerService;
}

export interface RenderBoxesResult {
  ordered: string[];
  hasTriggeringContent: boolean;
  boxes: {
    perId: Record<string, RenderedBox>;
    elenco: RenderedBox[];
    visibili: RenderedBox[];
    hasElenco: boolean;
    hasVisibili: boolean;
    numero: number;
  };
  documentIds: string[];
  folderIds: string[];
  dynamicAttachments: Array<{ id: string; link: string }>;
}

type BoxData = {
  documenti: { items: DocumentoItem[]; storicoRef?: LazyRef<DocumentoStoricoConTipo[]> };
  cartelle: { items: DocumentoItem[]; storicoRef?: LazyRef<DocumentoStoricoConTipo[]> };
  pianiPersDaInviare: { items: PianoPersonalizzatoRow[] };
  pianiPersInviati: { items: PianoPersonalizzatoRow[] };
};

const orderOf = ({ cfg, index }: ResolvedBoxConfiguration): number =>
  typeof cfg['ORDINE'] === 'number' ? cfg['ORDINE'] : index;

const instanceIdOf = ({ tipo, index }: ResolvedBoxConfiguration): string => `${tipo}_${index}`;

/** BOX_CFG → library CompositionRecipe; source-backed instances read their items from `boxSourceData`. */
function buildRecipe(
  confMail: ConfigurazioneEmail,
  renderable: ResolvedBoxConfiguration[]
): CompositionRecipeInput {
  return {
    id: confMail.id ?? 'boxes',
    name: `Boxes ${confMail.id ?? ''}`,
    outputFormat: 'html',
    blocks: renderable.map((box) => {
      const { cfg, tipo, sourceItems } = box;
      const prerequisiti = str(cfg['PREREQUISITI']);
      const instanceId = instanceIdOf(box);
      return {
        instanceId,
        blockType: tipo,
        visibility: prerequisiti === '' ? 'always' : prerequisiti,
        order: orderOf(box),
        config:
          sourceItems === undefined
            ? cfg
            : { ...cfg, [INSTANCE_SOURCE_DATA_PATH]: `boxSourceData.${instanceId}` }
      };
    })
  };
}

/** Items of the dynamic (DATI_SORGENTE) documenti/cartelle instances, keyed by instance id. */
function buildSourceData(
  renderable: ResolvedBoxConfiguration[],
  boxdata: BoxData
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const box of renderable) {
    const { tipo, sourceItems } = box;
    if (sourceItems === undefined || (tipo !== 'documenti' && tipo !== 'cartelle')) continue;
    out[instanceIdOf(box)] = { ...boxdata[tipo], items: sourceItems };
  }
  return out;
}

function borderFor(tipo: string, cfg: Record<string, unknown>): string {
  if (tipo === 'piani_pers_da_inviare') return PIANI_PERS_DA_INVIARE_BORDER;
  return str(cfg['COLORE']) !== '' ? str(cfg['COLORE']) : DEFAULT_BORDER;
}

/** Wraps one composed block in the standard container; applies the MOSTRA_SE_VUOTO fallback (11 §5). */
function renderOne(
  { cfg, tipo }: ResolvedBoxConfiguration,
  instanceId: string,
  block: { isVisible: boolean; isEmpty: boolean; content: string },
  templates: ITemplateEngine,
  cdu: Record<string, unknown>
): RenderedBox {
  let inner = block.isVisible ? block.content : '';
  if (inner === '' && cfg['MOSTRA_SE_VUOTO'] === true) {
    inner = templates.processStringEscaped(str(cfg['TESTO_VUOTO']), cdu);
  }
  // TITOLO is a Mustache template over the CDU (11 §5) — e.g. the cattedre box
  // titles itself with the class name. `wrapBox` escapes the result, so
  // interpolate UNescaped here to avoid double-escaping.
  const titoloCfg = str(cfg['TITOLO']);
  const titolo = titoloCfg !== '' ? templates.processString(titoloCfg, cdu) : DEFAULT_TITLES[tipo]!;
  const html =
    inner === '' ? '' : titolo === '' ? inner : wrapBox(titolo, borderFor(tipo, cfg), inner);
  return {
    id: instanceId,
    titolo,
    html,
    isVuoto: block.isEmpty || !block.isVisible || block.content === '',
    isVisibile: html !== ''
  };
}

interface CollectedItems {
  documentItems: DocumentoItem[];
  folderItems: DocumentoItem[];
  attachmentItems: DocumentoItem[];
}

/** Records the documents/folders a visible box rendered, for the email's document/folder ID lists and ALLEGA. */
function collectItems(
  out: CollectedItems,
  { cfg, tipo, sourceItems }: ResolvedBoxConfiguration,
  boxdata: BoxData
): void {
  if (tipo === 'documenti') {
    out.documentItems.push(...(sourceItems ?? boxdata.documenti.items));
    if (cfg['ALLEGA'] === true && sourceItems !== undefined)
      out.attachmentItems.push(...sourceItems);
  } else if (tipo === 'cartelle') {
    out.folderItems.push(...(sourceItems ?? boxdata.cartelle.items));
  }
}

const ids = (items: Array<{ id?: string | undefined }>): string[] =>
  Array.from(
    new Set(
      items.map((item) => item.id).filter((id): id is string => id !== undefined && id !== '')
    )
  );

const emptyResult = (): RenderBoxesResult => ({
  ordered: [],
  hasTriggeringContent: false,
  boxes: { perId: {}, elenco: [], visibili: [], hasElenco: false, hasVisibili: false, numero: 0 },
  documentIds: [],
  folderIds: [],
  dynamicAttachments: []
});

/**
 * Runs the Box Rendering System for one CONF_MAIL pattern (11 §5): BOX_CFG →
 * CompositionRecipe → ContentComposer; applies the FormattatoreDatiEmail
 * container and the MOSTRA_SE_VUOTO/TESTO_VUOTO fallback; returns both the
 * ordered HTML fragments for ComposeEmailStep and the canonical `cdu.render.boxes` view.
 */
export function renderBoxes(
  composer: ContentComposer,
  confMail: ConfigurazioneEmail,
  cdu: Record<string, unknown>,
  materie: IMateriaRepository,
  templates: ITemplateEngine,
  options: RenderBoxesOptions = {}
): RenderBoxesResult {
  const logger = options.logger ?? new LoggerService();
  const renderable = resolveBoxConfigurations(
    confMail,
    options.aggregatoreDati,
    options.sourceScope,
    logger
  );
  if (renderable.length === 0) return emptyResult();

  const boxdata = aggregaDati(cdu, materie) as BoxData;
  const result = composer.compose(buildRecipe(confMail, renderable), {
    ...cdu,
    boxdata,
    boxSourceData: buildSourceData(renderable, boxdata)
  });
  const byInstance = new Map(result.blocks.map((b) => [b.instanceId, b]));

  const ordered: string[] = [];
  let hasTriggeringContent = false;
  const boxes: Record<string, RenderedBox> = {};
  const sourceContentTypes = new Set<string>();
  const collected = { documentItems: [], folderItems: [], attachmentItems: [] } as CollectedItems;

  for (const box of [...renderable].sort((a, b) => orderOf(a) - orderOf(b))) {
    const { tipo } = box;
    const instanceId = instanceIdOf(box);
    const block = byInstance.get(instanceId);
    if (block === undefined) {
      boxes[instanceId] = {
        id: instanceId,
        titolo: DEFAULT_TITLES[tipo]!,
        html: '',
        isVuoto: true,
        isVisibile: false
      };
      continue;
    }
    if (block.isVisible && block.content !== '') {
      sourceContentTypes.add(tipo);
      collectItems(collected, box, boxdata);
    }
    const rendered = renderOne(box, instanceId, block, templates, cdu);
    boxes[instanceId] = rendered;
    if (rendered.html !== '') {
      ordered.push(rendered.html);
      // piani_pers_inviati is context only (previously notified plans); it must
      // never be the sole reason an email goes out (correction to 11 §11 new).
      if (tipo !== 'piani_pers_inviati') hasTriggeringContent = true;
    }
  }

  const documentIds = [
    ...collected.documentItems,
    ...(sourceContentTypes.has('piani_pers_da_inviare') ? boxdata.pianiPersDaInviare.items : []),
    ...(sourceContentTypes.has('piani_pers_inviati') ? boxdata.pianiPersInviati.items : [])
  ];
  const elenco = Object.values(boxes);
  const visibili = elenco.filter((box) => box.isVisibile);
  return {
    ordered,
    hasTriggeringContent,
    boxes: {
      perId: boxes,
      elenco,
      visibili,
      hasElenco: elenco.length > 0,
      hasVisibili: visibili.length > 0,
      numero: elenco.length
    },
    documentIds: ids(documentIds),
    folderIds: ids(collected.folderItems),
    dynamicAttachments: uniqueById(collected.attachmentItems)
      .map((item) => ({ id: item.id ?? '', link: item.link }))
      .filter((item) => item.id !== '')
  };
}
