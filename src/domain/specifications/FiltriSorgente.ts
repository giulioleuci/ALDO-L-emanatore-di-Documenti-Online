import { LogCartella } from '../entities/LogCartella';
import { LogDocumento } from '../entities/LogDocumento';
import { StatoDocumento } from '../value-objects/enums';
import { Specification } from './Specification';

export type EntitaSorgente = 'documenti' | 'cartelle';

type ModalitaCsv = 'any' | 'all';
type FiltriComuni = {
  csv?: ModalitaCsv;
  classi?: string[];
  utenti?: string[];
  materie?: string[];
};
type FiltriDocumenti = FiltriComuni & {
  tipo?: string;
  stato?: StatoDocumento;
  sottotipo?: string;
  idGen?: string;
  idOrig?: string;
  notificato?: boolean;
};
type FiltriCartelle = FiltriComuni & {
  idGen?: string;
  tipo?: string;
  nome?: string;
  path?: string;
};

export type FiltriSorgente = (FiltriDocumenti | FiltriCartelle) & {
  not?: FiltriDocumenti | FiltriCartelle;
};

type Oggetto = Record<string, unknown>;

const CAMPI_COMUNI = ['csv', 'classi', 'utenti', 'materie', 'not'] as const;
const CAMPI_DOCUMENTI = ['tipo', 'stato', 'sottotipo', 'idGen', 'idOrig', 'notificato'] as const;
const CAMPI_CARTELLE = ['idGen', 'tipo', 'nome', 'path'] as const;
const CAMPI_CSV = ['classi', 'utenti', 'materie'] as const;
const STATI_DOCUMENTO = Object.values(StatoDocumento) as string[];

/** Allowed filter keys per entity, top level vs inside `not` — built once. */
const ALLOWED: Record<`${EntitaSorgente}:${'top' | 'nested'}`, ReadonlySet<string>> = {
  'documenti:top': new Set([...CAMPI_DOCUMENTI, ...CAMPI_COMUNI]),
  'documenti:nested': new Set([...CAMPI_DOCUMENTI, ...CAMPI_CSV]),
  'cartelle:top': new Set([...CAMPI_CARTELLE, ...CAMPI_COMUNI]),
  'cartelle:nested': new Set([...CAMPI_CARTELLE, ...CAMPI_CSV])
};

const INVALID = Symbol('invalid');
const asString = (v: unknown): unknown => (typeof v === 'string' ? v : INVALID);
const asStringList = (v: unknown): unknown => {
  const values = typeof v === 'string' ? [v] : v;
  return Array.isArray(values) && values.length > 0 && values.every((x) => typeof x === 'string')
    ? values
    : INVALID;
};
/** Per-key value validators; every other allowed key is a plain string. */
const VALIDATORS: Record<string, (v: unknown) => unknown> = {
  csv: (v) => (v === 'any' || v === 'all' ? v : INVALID),
  classi: asStringList,
  utenti: asStringList,
  materie: asStringList,
  notificato: (v) => (typeof v === 'boolean' ? v : INVALID),
  stato: (v) => (typeof v === 'string' && STATI_DOCUMENTO.includes(v) ? v : INVALID)
};

function parseCriteria(
  raw: Oggetto,
  entita: EntitaSorgente,
  nested: boolean,
  errori: string[],
  path = ''
): FiltriDocumenti | FiltriCartelle {
  const result: Oggetto = {};
  const allowed = ALLOWED[`${entita}:${nested ? 'nested' : 'top'}`];

  for (const [key, value] of Object.entries(raw)) {
    const keyPath = `${path}${key}`;
    if (!allowed.has(key)) {
      errori.push(`Chiave filtro non ammessa: ${keyPath}`);
      continue;
    }
    const parsed =
      key === 'not'
        ? TypeGuards.isPlainObject(value)
          ? parseCriteria(value, entita, true, errori, 'not.')
          : INVALID
        : (VALIDATORS[key] ?? asString)(value);
    if (parsed === INVALID) errori.push(`Valore non valido per ${keyPath}`);
    else result[key] = parsed;
  }

  return result;
}

export function parseFiltriSorgente(
  raw: unknown,
  entita: EntitaSorgente
): { filtri?: FiltriSorgente | undefined; errori: string[] } {
  if (raw === undefined) return { filtri: undefined, errori: [] };
  if (!TypeGuards.isPlainObject(raw))
    return { filtri: undefined, errori: ['filtri deve essere un oggetto plain'] };
  if (Object.keys(raw).length === 0) return { filtri: undefined, errori: [] };

  const errori: string[] = [];
  const filtri = parseCriteria(raw, entita, false, errori) as FiltriSorgente;
  return errori.length > 0 ? { filtri: undefined, errori } : { filtri, errori };
}

function combine<T>(criteria: Specification<T>[]): Specification<T> {
  return criteria.reduce<Specification<T>>(
    (combined, criterion) => combined.and(criterion) as Specification<T>,
    new FunctionSpecification<T>(() => true)
  );
}

function combineAny<T>(criteria: Specification<T>[]): Specification<T> {
  return criteria.reduce<Specification<T>>(
    (combined, criterion) => combined.or(criterion) as Specification<T>,
    new FunctionSpecification<T>(() => false)
  );
}

function matchesCsv(
  filter: string[],
  candidateContains: (value: string) => boolean,
  csv: ModalitaCsv
): boolean {
  return csv === 'all'
    ? filter.every((value) => candidateContains(value))
    : filter.some((value) => candidateContains(value));
}

function documentCriteria(
  filtri: FiltriDocumenti | FiltriCartelle,
  csvMode = filtri.csv ?? 'any'
): Specification<LogDocumento>[] {
  const documenti = filtri as FiltriDocumenti;
  const criteria: Specification<LogDocumento>[] = [];
  if (documenti.tipo !== undefined)
    criteria.push(new FunctionSpecification<LogDocumento>((item) => item.tipo === documenti.tipo));
  if (documenti.stato !== undefined)
    criteria.push(
      new FunctionSpecification<LogDocumento>((item) => item.getStato() === documenti.stato)
    );
  if (documenti.sottotipo !== undefined)
    criteria.push(
      new FunctionSpecification<LogDocumento>((item) => item.getSottotipo() === documenti.sottotipo)
    );
  if (documenti.idGen !== undefined)
    criteria.push(
      new FunctionSpecification<LogDocumento>((item) => item.idGen === documenti.idGen)
    );
  if (documenti.idOrig !== undefined)
    criteria.push(
      new FunctionSpecification<LogDocumento>((item) => item.getIdOrig() === documenti.idOrig)
    );
  if (documenti.notificato !== undefined)
    criteria.push(
      new FunctionSpecification<LogDocumento>(
        (item) => item.isNotificato() === documenti.notificato
      )
    );
  if (documenti.classi)
    criteria.push(
      new FunctionSpecification<LogDocumento>((item) =>
        matchesCsv(documenti.classi!, (value) => item.containsClasse(value), csvMode)
      )
    );
  if (documenti.utenti)
    criteria.push(
      new FunctionSpecification<LogDocumento>((item) =>
        matchesCsv(documenti.utenti!, (value) => item.containsUtente(value), csvMode)
      )
    );
  if (documenti.materie)
    criteria.push(
      new FunctionSpecification<LogDocumento>((item) =>
        matchesCsv(documenti.materie!, (value) => item.containsMateria(value), csvMode)
      )
    );
  return criteria;
}

function folderCriteria(
  filtri: FiltriDocumenti | FiltriCartelle,
  csvMode = filtri.csv ?? 'any'
): Specification<LogCartella>[] {
  const cartelle = filtri as FiltriCartelle;
  const criteria: Specification<LogCartella>[] = [];
  if (cartelle.idGen !== undefined)
    criteria.push(new FunctionSpecification<LogCartella>((item) => item.idGen === cartelle.idGen));
  if (cartelle.tipo !== undefined)
    criteria.push(new FunctionSpecification<LogCartella>((item) => item.tipo === cartelle.tipo));
  if (cartelle.nome !== undefined)
    criteria.push(
      new FunctionSpecification<LogCartella>((item) => item.nome.includes(cartelle.nome!))
    );
  if (cartelle.path !== undefined)
    criteria.push(
      new FunctionSpecification<LogCartella>((item) => item.getPath().includes(cartelle.path!))
    );
  if (cartelle.classi)
    criteria.push(
      new FunctionSpecification<LogCartella>((item) =>
        matchesCsv(cartelle.classi!, (value) => item.containsClasse(value), csvMode)
      )
    );
  if (cartelle.utenti)
    criteria.push(
      new FunctionSpecification<LogCartella>((item) =>
        matchesCsv(cartelle.utenti!, (value) => item.containsUtente(value), csvMode)
      )
    );
  if (cartelle.materie)
    criteria.push(
      new FunctionSpecification<LogCartella>((item) =>
        matchesCsv(cartelle.materie!, (value) => item.containsMateria(value), csvMode)
      )
    );
  return criteria;
}

export function specDocumenti(filtri: FiltriSorgente): Specification<LogDocumento> {
  const criteria = documentCriteria(filtri);
  if (filtri.not)
    criteria.push(
      combineAny(
        documentCriteria(filtri.not, filtri.csv ?? 'any')
      ).not() as Specification<LogDocumento>
    );
  return combine(criteria);
}

export function specCartelle(filtri: FiltriSorgente): Specification<LogCartella> {
  const criteria = folderCriteria(filtri);
  if (filtri.not)
    criteria.push(
      combineAny(
        folderCriteria(filtri.not, filtri.csv ?? 'any')
      ).not() as Specification<LogCartella>
    );
  return combine(criteria);
}
