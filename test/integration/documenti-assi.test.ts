/** "GENERAZIONE DOCUMENTI" for every CONF_DOC.GENERATORE axis, on a school with a split class. */
import {
  avviaGenerazioneDataDriven,
  avviaGeneraEInviaPianiDataDriven,
  riprendiJobSospeso
} from '../../src/config/Bootstrap';
import { scuola, scuolaTables, confDoc, confMail, type Scuola } from './helpers/scuola';

function mondo(docs: ReturnType<typeof confDoc>[]): Scuola {
  const tables = scuolaTables();
  tables.CONF_DOC = docs;
  return scuola(tables);
}

const genera = (s: Scuola, id: string) =>
  avviaGenerazioneDataDriven(s.container(), id, s.runner.service) as { processed: string[] };

test.each([
  ['COMPLETA', ['X_5A', 'X_5B']],
  ['ARTICOLATA', ['X_5A', 'X_5B-LSO', 'X_5B-LSS']]
])('CLASSE axis, %s', (gestione, attesi) => {
  const s = mondo([confDoc('X', { GESTIONE_ARTICOLAZIONE: gestione })]);
  genera(s, 'X');
  expect(s.drive.copies.map((c) => c.name)).toEqual(attesi);
});

const perAsse = (GENERATORE: string, FILE_NAME: string, gestione = 'ARTICOLATA') => {
  const s = mondo([
    confDoc('X', {
      GENERATORE,
      FILE_NAME,
      PATH_OUT: 'out',
      GESTIONE_ARTICOLAZIONE: gestione,
      REGISTRA_DOC: '{}',
      REGISTRA_FOLD: '{}'
    })
  ]);
  const esito = genera(s, 'X') as unknown as { success: boolean; errori: string[] };
  expect(esito.errori).toEqual([]);
  return s.drive.copies.map((c) => c.name).sort();
};

test('CLASSE_DOCENTE_MATERIA axis (programmi/relazioni): each partner has its own FISI teacher', () => {
  const files = perAsse(
    'CLASSE_DOCENTE_MATERIA',
    '{{focus.classe.nome}}_{{focus.materia.sigla}}_{{focus.docente.cognome}}'
  );
  expect(files).toContain('5B-LSO_FISI_FISA');
  expect(files).toContain('5B-LSS_FISI_FISB');
  expect(files).not.toContain('5B-LSO_FISI_FISB');
  expect(files.some((f) => f.startsWith('5B_'))).toBe(false);
});

test('CLASSE_MATERIA axis', () => {
  const files = perAsse('CLASSE_MATERIA', '{{focus.classe.nome}}_{{focus.materia.sigla}}');
  expect(files.filter((f) => f.endsWith('_FISI'))).toEqual([
    '5A_FISI',
    '5B-LSO_FISI',
    '5B-LSS_FISI'
  ]);
});

test('CLASSE_DOCENTE axis', () => {
  const files = perAsse('CLASSE_DOCENTE', '{{focus.classe.nome}}_{{focus.docente.cognome}}');
  expect(files).toContain('5B-LSS_FISB');
  expect(files).not.toContain('5B-LSS_FISA');
});

test('DOCENTE axis: one file per teacher across both partners', () => {
  const files = perAsse('DOCENTE', '{{focus.docente.cognome}}');
  expect(files).toEqual(['ALT', 'COORDB', 'FISA', 'FISB', 'IRC', 'ITA', 'MATE']);
});

test('DIPARTIMENTO and ALUNNO axes', () => {
  expect(perAsse('DIPARTIMENTO', '{{focus.dipartimento.id}}')).toEqual(['LET', 'SCI']);
  expect(perAsse('ALUNNO', '{{focus.alunno.nomeCompleto}}')).toHaveLength(6);
});

test('a suspended batch resumes on trigger without duplicating documents', () => {
  const s = mondo([confDoc('X', { GESTIONE_ARTICOLAZIONE: 'ARTICOLATA' })]);
  s.runner.maxSteps = 1;
  expect(genera(s, 'X')).toBe('SOSPESO');
  expect(s.drive.copies).toHaveLength(1);

  s.runner.maxSteps = Infinity;
  riprendiJobSospeso(s.container(), s.runner.service);
  expect(s.drive.copies.map((c) => c.name)).toEqual(['X_5A', 'X_5B-LSO', 'X_5B-LSS']);
});

test('"genera e invia piani": only the coordinators of the newly generated plans are mailed', () => {
  const tables = scuolaTables();
  tables.CONF_DOC = [
    confDoc('PIANI_PERSONALIZZATI', {
      TIPO: 'PIANO_PERS',
      GENERATORE: 'PIANO_PERSONALIZZATO',
      FILE_NAME: 'Piano_{{focus.alunno.nomeCompleto}}',
      REGISTRA_DOC: '{"classi":"{{focus.classe.nome}}","utenti":"{{focus.alunno.email}}"}'
    })
  ];
  tables.CONF_MAIL = [
    confMail('DOC_PERSONALIZZATI_COORDINATORI', 'PER_COORDINATORE', {
      GESTIONE_ARTICOLAZIONE: 'ARTICOLATA'
    })
  ];
  tables.PIANI = [
    { STUDENTE: 'elena@s.it', TIPO: 'PDP_DSA', PARAMETRI: null, GENERATO: false },
    { STUDENTE: 'anna@s.it', TIPO: 'PEI', PARAMETRI: null, GENERATO: true }
  ];
  const s = scuola(tables);

  avviaGeneraEInviaPianiDataDriven(s.container(), s.runner.service, 60_000);

  expect(s.drive.copies.map((c) => c.name)).toEqual(['Piano_ELENA X']);
  expect(s.rows('PIANI')[0]!.GENERATO).toBe(true);
  expect(s.gmail.sent.flatMap((m) => m.to)).toEqual(['coords@s.it']);
});
