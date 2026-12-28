/**
 * Syllabus-gap (carenze) cycle, end to end: generate the class sheets, teachers
 * fill them, import into CARENZE, notify families. Sheet columns mirror
 * `FILE ESEMPIO/.../MODELLO SEGNALAZIONI CARENZE E ASSENZE.xlsx` (tab CLASSE),
 * whose dynamic columns print the subject sigla and label the split-class groups.
 */
import {
  avviaGenerazioneDataDriven,
  avviaImportazioneDataDriven,
  avviaImportazioneChunkedDataDriven,
  avviaInvioNotificheDataDriven
} from '../../src/config/Bootstrap';
import { scuola, scuolaTables, confDoc, confMail, type Scuola } from './helpers/scuola';

const FISSE = [
  'STUDENTE',
  '_ALUNNO',
  'ID_RILEVAZIONE',
  'PROGRESSIVO',
  'CLASSE',
  'DATA',
  'ASSENZE',
  'NOTE',
  '_RIGHE_COMPILATE'
];

const PERMESSI = { aggiungiMaterieConPermessi: true, sheetName: 'CLASSE' };

const conImport = (id: string, config: Record<string, unknown>) => ({
  ID: id,
  TARGET: 'CARENZE',
  ATTIVO: true,
  CONFIG: JSON.stringify({
    tabName: 'CLASSE',
    key: ['STUDENTE', 'ID_RILEVAZIONE'],
    conflictResolution: 'IGNORE',
    map: { ID_RILEVAZIONE: 'ID_RILEVAZIONE' },
    ...config
  })
});

function mondo(): Scuola {
  const tables = scuolaTables();
  tables.CONF_DOC = [
    confDoc('SEGNALAZIONI', {
      FORMATO: 'GSHEET',
      GESTIONE_ARTICOLAZIONE: 'ARTICOLATA',
      PARAMETRI: JSON.stringify(PERMESSI)
    })
  ];
  tables.CONF_IMP = [
    conImport('DA_DOCUMENTI', { searchStrategy: 'CERCA_DOCUMENTI', idGen: 'SEGNALAZIONI' }),
    conImport('DA_CARTELLE', {
      searchStrategy: 'CERCA_CARTELLE_CLASSE',
      folderTipo: 'SEGNALAZIONI'
    })
  ];
  return scuola(tables);
}

const fileDi = (s: Scuola, idGen: string, classe: string): string =>
  String(s.rows('LOG_DOCS').find((d) => d.ID_GEN === idGen && d.CLASSI === classe)!.ID);

/** What a teacher typed: one row per student, subject cells keyed by column header. */
function compila(
  s: Scuola,
  fileId: string,
  materie: string[],
  righe: Array<{ studente: string; classe: string; voti: unknown[]; assenze?: boolean }>,
  campagna = 'NOVEMBRE',
  progressivo = 1
): void {
  s.sheets.files.set(fileId, [
    {
      name: 'CLASSE',
      values: [
        [...FISSE, ...materie],
        ...righe.map((r) => [
          `${r.studente}@s.it`,
          r.studente,
          campagna,
          progressivo,
          r.classe,
          '2026-11-16',
          r.assenze ?? false,
          '',
          '',
          ...r.voti
        ])
      ]
    }
  ]);
}

/** Generates the per-partner sheets and fills each with its own class' students. */
function generaECompila(s: Scuola): void {
  avviaGenerazioneDataDriven(s.container(), 'SEGNALAZIONI', s.runner.service);
  compila(
    s,
    fileDi(s, 'SEGNALAZIONI', '5A'),
    ['REL/ALT', 'FISI', 'ITA', 'MATE'],
    [
      { studente: 'anna', classe: '5A', voti: ['Scarso', '', '', '4'] },
      { studente: 'bruno', classe: '5A', voti: ['', '', '', ''] }
    ]
  );
  compila(
    s,
    fileDi(s, 'SEGNALAZIONI', '5B-LSO'),
    ['REL/ALT', 'FISI', 'ITA', 'MATE'],
    [
      { studente: 'carla', classe: '5B-LSO', voti: ['', '3', '', ''] },
      { studente: 'dario', classe: '5B-LSO', voti: ['Orfano', '', '', ''] }
    ]
  );
  compila(
    s,
    fileDi(s, 'SEGNALAZIONI', '5B-LSS'),
    ['REL/ALT', 'FISI', 'ITA', 'MATE'],
    [
      { studente: 'elena', classe: '5B-LSS', voti: ['Insufficiente', '5', '', ''] },
      { studente: 'fabio', classe: '5B-LSS', voti: ['', '', '', ''], assenze: true }
    ]
  );
}

const carenza = (s: Scuola, studente: string) =>
  s.rows('CARENZE').find((r) => r.STUDENTE === `${studente}@s.it`);

test('split class: one protected sheet per partner, each FISI column open to its own teacher only', () => {
  const s = mondo();
  avviaGenerazioneDataDriven(s.container(), 'SEGNALAZIONI', s.runner.service);

  expect(s.rows('LOG_DOCS').map((d) => d.CLASSI)).toEqual(['5A', '5B-LSO', '5B-LSS']);
  const editoriFisi = (classe: string) =>
    s.sheets.protezioni
      .get(fileDi(s, 'SEGNALAZIONI', classe))!
      .find((p) => p.description?.startsWith('Colonna materia FISI'))!.editors!.users;
  expect(editoriFisi('5B-LSO')).toEqual(['fisa@s.it', 'coordb@s.it']);
  expect(editoriFisi('5B-LSS')).toEqual(['fisb@s.it', 'coords@s.it']);
});

test('split class: every student is listed in exactly one sheet', () => {
  const s = mondo();
  avviaGenerazioneDataDriven(s.container(), 'SEGNALAZIONI', s.runner.service);
  const elencati = ['5B-LSO', '5B-LSS'].map((classe) => {
    const cdu = s.templates.sheetContextFor(fileDi(s, 'SEGNALAZIONI', classe)) as unknown as {
      focus: { classe: { studenti: { elenco: Array<{ email: string }> } } };
    };
    return cdu.focus.classe.studenti.elenco.map((a) => a.email);
  });

  expect(elencati).toEqual([
    ['carla@s.it', 'dario@s.it'],
    ['elena@s.it', 'fabio@s.it']
  ]);
});

test.each(['DA_DOCUMENTI', 'DA_CARTELLE'])(
  '%s imports every class sheet, keeping split partners apart; a re-import adds nothing',
  (configId) => {
    const s = mondo();
    generaECompila(s);
    const c = s.container();

    expect(avviaImportazioneDataDriven(c, configId)).toMatchObject({ inseriti: 4, ghost: 2 });
    expect(carenza(s, 'anna')).toMatchObject({ CLASSE: '5A', IRC: 'Scarso', MATE: 4 });
    expect(carenza(s, 'carla')).toMatchObject({ CLASSE: '5B-LSO', FISI: 3 });
    expect(carenza(s, 'elena')).toMatchObject({
      CLASSE: '5B-LSS',
      FISI: 5,
      ALT: 'Insufficiente'
    });
    expect(carenza(s, 'fabio')).toMatchObject({ CLASSE: '5B-LSS', ASSENZE: true });
    expect(carenza(s, 'bruno')).toBeUndefined(); // nothing typed
    expect(carenza(s, 'dario')).toBeUndefined(); // RELIGIONE=NO, value discarded

    expect(avviaImportazioneDataDriven(c, configId).inseriti).toBe(0);
    expect(s.rows('CARENZE')).toHaveLength(4);
  }
);

test('one partner class at a time: FILE_SINGOLO imports only that sheet (chunked)', () => {
  const s = mondo();
  generaECompila(s);
  s.db.table('CONF_IMP').insert(
    conImport('SOLO_LSS', {
      searchStrategy: 'FILE_SINGOLO',
      fileId: fileDi(s, 'SEGNALAZIONI', '5B-LSS')
    })
  );

  avviaImportazioneChunkedDataDriven(s.container(), 'SOLO_LSS', s.runner.service);

  expect(s.rows('CARENZE').map((r) => r.STUDENTE)).toEqual(['elena@s.it', 'fabio@s.it']);
});

const NOTIFICA = (campagna: string) =>
  confMail(`CARENZE_${campagna}`, 'PER_CARENZA_GENITORI', {
    OGGETTO: 'Carenze di {{focus.alunno.nomeCompleto}}',
    BOX_CFG: '[{"TIPO_BOX":"carenze"},{"TIPO_BOX":"assenze","ORDINE":2}]',
    CONDIZIONE: `{{focus.carenza.idRilevazione}} == "${campagna}"`,
    POST_PROCESSO:
      '[{"tipo":"INSERISCI_TIMESTAMP","tab":"CARENZE","col":"NOTIFICATO","criteri":{"STUDENTE":"{{focus.carenza.studente.email}}","PROGRESSIVO":"{{focus.carenza.progressivo}}"}}]',
    GESTIONE_ARTICOLAZIONE: 'ARTICOLATA'
  });

test('families are notified once per campaign, split-class students included', () => {
  const s = mondo();
  s.db.table('CONF_MAIL').insert(NOTIFICA('NOVEMBRE'));
  s.db.table('CONF_MAIL').insert(NOTIFICA('FEBBRAIO'));
  generaECompila(s);
  avviaImportazioneDataDriven(s.container(), 'DA_DOCUMENTI');
  const invia = (campagna: string) =>
    avviaInvioNotificheDataDriven(s.container(), `CARENZE_${campagna}`, s.runner.service);
  const destinatari = () => s.gmail.sent.flatMap((m) => m.to).sort();

  invia('NOVEMBRE');
  expect(destinatari()).toEqual(
    ['gen.anna@f.it', 'gen.carla@f.it', 'gen.elena@f.it', 'gen.fabio@f.it'].sort()
  );
  expect(s.rows('CARENZE').every((r) => Boolean(r.NOTIFICATO))).toBe(true);
  const perCarla = s.gmail.sent.find((m) => m.to.includes('gen.carla@f.it'))!;
  expect(perCarla.htmlBody).toContain('Fisica');

  invia('NOVEMBRE');
  expect(s.gmail.sent).toHaveLength(4);

  // Second campaign: only the newly imported row goes out.
  compila(
    s,
    fileDi(s, 'SEGNALAZIONI', '5B-LSO'),
    ['FISI'],
    [{ studente: 'carla', classe: '5B-LSO', voti: ['4'] }],
    'FEBBRAIO',
    2
  );
  expect(avviaImportazioneDataDriven(s.container(), 'DA_DOCUMENTI').inseriti).toBe(1);
  invia('FEBBRAIO');
  expect(s.gmail.sent).toHaveLength(5);
  expect(s.gmail.sent[4]!.to).toEqual(['gen.carla@f.it']);
});
