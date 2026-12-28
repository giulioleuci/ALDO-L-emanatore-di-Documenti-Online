/**
 * Dotted subjects (`MATERIA.SPECIFICA`, e.g. INTERPRET.CHITARRA) through every
 * user flow that reads them: roles, placeholders, CDU, sheets, import, mail.
 */
import {
  avviaGenerazioneDataDriven,
  avviaImportazioneDataDriven,
  avviaInvioNotificheDataDriven
} from '../../src/config/Bootstrap';
import { scuola, scuolaTables, confDoc, confMail, type Scuola } from './helpers/scuola';

const CHI = 'INTERPRET.CHITARRA';
const PIA = 'INTERPRET.PIANOFORTE';

function tabelle() {
  const t = scuolaTables();
  const base = t.DOCENTI![0]!;
  for (const nome of ['chi', 'pia', 'tec']) {
    t.DOCENTI!.push({
      ...base,
      EMAIL: `${nome}@s.it`,
      COGNOME: nome.toUpperCase(),
      DIPART: 'MUS',
      ITP: nome === 'tec'
    });
  }
  for (const specifica of ['CHITARRA', 'PIANOFORTE']) {
    t.MATERIE!.push({
      ID: `INTERPRET.${specifica}`,
      NOME: `Interpretazione ${specifica}`,
      SINTESI: specifica,
      PRINCIPALE: 'Interpretazione',
      SPECIFICITA: specifica,
      ESAME_CFG: null
    });
  }
  const cattedre: Record<string, Record<string, string>> = {
    '5A': { [CHI]: 'chi@s.it', [PIA]: 'pia@s.it', [`${CHI}.itp`]: 'tec@s.it' },
    '5B': {},
    '5B-LSO': { [CHI]: 'chi@s.it' },
    '5B-LSS': { [PIA]: 'pia@s.it' }
  };
  for (const row of t.CLASSI!) {
    Object.assign(row, { [CHI]: '', [PIA]: '', [`${CHI}.itp`]: '' }, cattedre[String(row.ID)]);
  }
  const curriculum: Record<string, string> = {
    'anna@s.it': 'CHITARRA',
    'bruno@s.it': 'PIANOFORTE',
    'carla@s.it': 'CHITARRA',
    'elena@s.it': 'PIANOFORTE'
  };
  for (const row of t.ALUNNI!) {
    const specifica = curriculum[String(row.EMAIL)];
    if (specifica) row.CURRICULUM = JSON.stringify({ INTERPRET: [specifica] });
  }
  t.DIPART!.push({ ID: 'MUS', NOME: 'Musica', CAPO: 'chi@s.it', MATERIE: `${CHI},${PIA}` });
  return t;
}

const PERMESSI_DOCENTE = '{"file":[{"ruolo":"DOCENTE_MATERIA","permesso":"SCRITTURA"}]}';

function genera(s: Scuola, id: string): void {
  const esito = avviaGenerazioneDataDriven(s.container(), id, s.runner.service) as {
    errori?: string[];
  };
  expect(esito.errori ?? []).toEqual([]);
}

function perAsse(GENERATORE: string, FILE_NAME: string, extra = {}) {
  const t = tabelle();
  t.CONF_DOC = [
    confDoc('X', {
      GENERATORE,
      FILE_NAME,
      PATH_OUT: 'out',
      GESTIONE_ARTICOLAZIONE: 'ARTICOLATA',
      REGISTRA_DOC: '{}',
      REGISTRA_FOLD: '{}',
      ...extra
    })
  ];
  const s = scuola(t);
  genera(s, 'X');
  return s;
}

const nomi = (s: Scuola): string[] => s.drive.copies.map((c) => c.name);

const editoriDelFile = (s: Scuola, nome: string): string[] => {
  const fileId = s.drive.copies.find((c) => c.name === nome)!.fileId;
  return s.drive.permissions.filter((p) => p.fileId === fileId).map((p) => p.email);
};

test('CLASSE_DOCENTE_MATERIA: one document per specifica teacher, shared with that teacher only', () => {
  const s = perAsse(
    'CLASSE_DOCENTE_MATERIA',
    '{{focus.classe.nome}}|{{focus.materia.sigla}}|{{focus.materia.specificita}}|{{focus.docente.cognome}}',
    { PERMESSI: PERMESSI_DOCENTE }
  );
  expect(nomi(s)).toContain(`5A|${CHI}|CHITARRA|CHI`);
  expect(nomi(s)).toContain(`5B-LSS|${PIA}|PIANOFORTE|PIA`);
  expect(editoriDelFile(s, `5A|${PIA}|PIANOFORTE|PIA`)).toEqual(['pia@s.it']);
  expect(editoriDelFile(s, `5A|${CHI}|CHITARRA|CHI`).sort()).toEqual(['chi@s.it', 'tec@s.it']);
});

test('CLASSE_MATERIA: DOCENTE_MATERIA and CAPO_DIPARTIMENTO resolve for a dotted subject', () => {
  const s = perAsse('CLASSE_MATERIA', '{{focus.classe.nome}}|{{focus.materia.sigla}}', {
    PERMESSI:
      '{"file":[{"ruolo":"DOCENTE_MATERIA","permesso":"SCRITTURA"},{"ruolo":"CAPO_DIPARTIMENTO","permesso":"LETTURA"}]}'
  });
  expect(editoriDelFile(s, `5A|${PIA}`).sort()).toEqual(['chi@s.it', 'pia@s.it']);
});

test('DIPARTIMENTO: a department may list dotted subjects', () => {
  const s = perAsse(
    'DIPARTIMENTO',
    '{{focus.dipartimento.id}}|{{focus.dipartimento.materieSigle}}'
  );
  expect(nomi(s)).toContain(`MUS|${CHI}, ${PIA}`);
});

test('split parent class: dotted subjects are part of the articulation and of its sheet', () => {
  const t = tabelle();
  t.CONF_DOC = [
    confDoc('X', {
      FORMATO: 'GSHEET',
      PARAMETRI: '{"aggiungiMaterieConPermessi":true,"sheetName":"CLASSE"}',
      FILE_NAME:
        '{{focus.classe.nome}}|{{focus.classe.articolazione.materieSeparatePrimoSigle}}|{{focus.classe.articolazione.materieSeparateSecondoSigle}}'
    })
  ];
  const s = scuola(t);
  genera(s, 'X');
  const parent = nomi(s).find((n) => n.startsWith('5B|'))!;
  const [, primo, secondo] = parent.split('|');
  expect(primo!.split(', ')).toContain(CHI);
  expect(secondo!.split(', ')).toContain(PIA);
});

test('ALUNNO: the student council keeps only the specifica the student studies', () => {
  const s = perAsse(
    'ALUNNO',
    '{{focus.alunno.nomeCompleto}}|{{focus.alunno.consiglio.materieDescrizione}}'
  );
  const di = (nome: string) => nomi(s).find((n) => n.startsWith(`${nome} X|`))!;
  expect(di('ANNA')).toContain('Interpretazione CHITARRA');
  expect(di('ANNA')).not.toContain('PIANOFORTE');
  expect(di('DARIO')).not.toContain('Interpretazione');
});

const PERMESSI_SHEET = '{"aggiungiMaterieConPermessi":true,"sheetName":"CLASSE"}';

/** Carenze campaign: sheets generated, filled by header sigla (the real template prints `sigla`), imported. */
function carenze() {
  const t = tabelle();
  t.CONF_DOC = [
    confDoc('SEGNALAZIONI', {
      FORMATO: 'GSHEET',
      GESTIONE_ARTICOLAZIONE: 'ARTICOLATA',
      PARAMETRI: PERMESSI_SHEET
    })
  ];
  t.CONF_IMP = [
    {
      ID: 'IMP',
      TARGET: 'CARENZE',
      ATTIVO: true,
      CONFIG: JSON.stringify({
        searchStrategy: 'CERCA_DOCUMENTI',
        idGen: 'SEGNALAZIONI',
        tabName: 'CLASSE',
        key: ['STUDENTE', 'ID_RILEVAZIONE'],
        conflictResolution: 'IGNORE',
        map: { ID_RILEVAZIONE: 'ID_RILEVAZIONE' }
      })
    }
  ];
  const s = scuola(t);
  genera(s, 'SEGNALAZIONI');
  const fileDi = (classe: string) =>
    String(s.rows('LOG_DOCS').find((d) => d.CLASSI === classe)!.ID);
  const colonne = (classe: string): string[] => {
    const cdu = s.templates.sheetContextFor(fileDi(classe)) as unknown as {
      focus: {
        classe: { sheet: { materieColonne: { gruppi: Array<{ colonne: { sigla: string }[] }> } } };
      };
    };
    return cdu.focus.classe.sheet.materieColonne.gruppi.flatMap((g) =>
      g.colonne.map((c) => c.sigla)
    );
  };
  return { s, fileDi, colonne };
}

test('sheet: each dotted column is named by its MATERIE.ID and open to its teachers', () => {
  const { s, fileDi, colonne } = carenze();
  expect(colonne('5A')).toEqual(['REL/ALT', 'FISI', CHI, PIA, 'ITA', 'MATE'].sort(bySigla));
  const editori = (classe: string, materia: string) =>
    s.sheets.protezioni
      .get(fileDi(classe))!
      .find((p) => p.description?.startsWith(`Colonna materia ${materia} `))!.editors!.users;
  expect(editori('5A', CHI).sort()).toEqual(['chi@s.it', 'ita@s.it', 'tec@s.it']);
  expect(editori('5A', PIA).sort()).toEqual(['ita@s.it', 'pia@s.it']);
});

/** REL/ALT first, then catalog order. */
function bySigla(a: string, b: string): number {
  if (a === 'REL/ALT') return -1;
  if (b === 'REL/ALT') return 1;
  return a.localeCompare(b);
}

test('carenze: a mark typed under a dotted column reaches CARENZE, the CDU and the family mail', () => {
  const { s, fileDi, colonne } = carenze();
  const intestazioni = [
    'STUDENTE',
    'ID_RILEVAZIONE',
    'PROGRESSIVO',
    'CLASSE',
    'DATA',
    ...colonne('5A')
  ];
  s.sheets.files.set(fileDi('5A'), [
    {
      name: 'CLASSE',
      values: [
        intestazioni,
        [
          'anna@s.it',
          'NOV',
          1,
          '5A',
          '2026-11-16',
          ...colonne('5A').map((c) => (c === CHI ? '4' : ''))
        ]
      ]
    }
  ]);

  expect(avviaImportazioneDataDriven(s.container(), 'IMP')).toMatchObject({ inseriti: 1 });
  expect(s.rows('CARENZE')[0]).toMatchObject({ [CHI]: 4 });

  s.db.table('CONF_MAIL').insert(
    confMail('CARENZE', 'PER_CARENZA_GENITORI', {
      OGGETTO: 'Carenze {{focus.alunno.nomeCompleto}}',
      BOX_CFG: '[{"TIPO_BOX":"carenze"}]',
      POST_PROCESSO:
        '[{"tipo":"INSERISCI_TIMESTAMP","tab":"CARENZE","col":"NOTIFICATO","criteri":{"STUDENTE":"{{focus.carenza.studente.email}}","PROGRESSIVO":"{{focus.carenza.progressivo}}"}}]',
      GESTIONE_ARTICOLAZIONE: 'ARTICOLATA'
    })
  );
  avviaInvioNotificheDataDriven(s.container(), 'CARENZE', s.runner.service);
  expect(s.gmail.sent.map((m) => m.to)).toEqual([['gen.anna@f.it']]);
  expect(s.gmail.sent[0]!.htmlBody).toContain('Interpretazione CHITARRA');
});
