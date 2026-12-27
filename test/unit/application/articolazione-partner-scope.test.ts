import { FakeDatabase } from '../../fakes/FakeDatabase';
import { FakeDriveFacade } from '../../fakes/FakeDriveFacade';
import { FakeGmailFacade } from '../../fakes/FakeGmailFacade';
import { FakeTemplateEngine } from '../../fakes/FakeTemplateEngine';
import { fixtureTables } from '../../fixtures/tables';
import {
  composeContextBuilder,
  composeEmailNotificationService,
  composeRisolutoreRuoli
} from '../../../src/config/ApplicationComposition';
import { recipe } from '../../../src/application/context-engine/Recipe';
import {
  targetsClasse,
  targetsClasseDocente,
  targetsClasseDocenteMateria,
  targetsClasseMateria,
  targetsDocenti
} from '../../../src/application/services/axisTargets';
import { buildCattedreTimeline } from '../../../src/application/storico/StoricoClassiService';
import { ConfigurazioneEmail } from '../../../src/domain/entities/ConfigurazioneEmail';
import { ClasseId } from '../../../src/domain/value-objects/ClasseId';
import { GestioneArticolazione, GestioneSupplenti } from '../../../src/domain/value-objects/enums';
import { ClasseRepository } from '../../../src/infrastructure/repositories/ClasseRepository';
import { AldoTeachingAssignmentResolver } from '../../../src/infrastructure/role-resolution/AldoTeachingAssignmentResolver';

const NOW = new Date('2026-07-01T09:00:00Z');

type Tables = ReturnType<typeof fixtureTables>;

// Fixture group: 1F-LSO = MATE rossi + FISI bianchi, 1F-LSS = MATE rossi + FISI verdi.
function setup(modifica: (tables: Tables) => void = () => undefined) {
  const tables = fixtureTables();
  modifica(tables);
  const db = new FakeDatabase(tables);
  const classe = (id: string) => new ClasseRepository(db).findById(ClasseId.of(id))!;
  const cdu = (target: string, extra: Record<string, unknown> = {}) =>
    composeContextBuilder(db).build(
      { target, tipoTarget: 'classe', now: NOW, ...extra },
      recipe('CLASSE_COMPLETA', { gestioneSupplenti: GestioneSupplenti.ENTRAMBI })
    );
  const targets = (processo: string, gestione: string) =>
    composeEmailNotificationService(
      db,
      new FakeGmailFacade(),
      new FakeTemplateEngine(),
      NOW,
      new FakeDriveFacade(),
      new AldoTeachingAssignmentResolver(db)
    ).enumerateTargets(
      ConfigurazioneEmail.fromData({
        ID: 'X',
        OGGETTO: 'S',
        PROCESSO: processo,
        SUPPLENTI: 'SOLO_TITOLARI',
        GESTIONE_ARTICOLAZIONE: gestione
      })
    );
  return { db, classe, cdu, targets };
}

const row = (tables: Tables, id: string) => tables.CLASSI!.find((r) => r.ID === id)!;

describe('partner target: own sub-class only, never the sibling', () => {
  test('resolver: a partner owns its slots, the parent owns the whole group', () => {
    const { db, classe } = setup();
    const resolver = new AldoTeachingAssignmentResolver(db);
    const slots = (id: string) =>
      resolver
        .resolveConsiglio(classe(id), NOW)
        .map((a) => `${a.classeId.value}:${a.slot.materia.value}:${a.titolare.id}`)
        .sort();
    const lso = ['1F-LSO:FISI:bianchi@school.it', '1F-LSO:MATE:rossi@school.it'];
    const lss = ['1F-LSS:FISI:verdi@school.it', '1F-LSS:MATE:rossi@school.it'];
    expect(slots('1F-LSO')).toEqual(lso);
    expect(slots('1F-LSS')).toEqual(lss);
    expect(slots('1F')).toEqual([...lso, ...lss]);
  });

  test('roles (file ACL and recipients) exclude the sibling teachers', () => {
    const { db, cdu } = setup();
    const roles = composeRisolutoreRuoli(db);
    const emails = (ruolo: string, target: string, extra = {}) =>
      roles
        .risolvi(ruolo, cdu(target, extra))
        .map((e) => e.value)
        .sort();
    expect(emails('CDC', '1F-LSO')).toEqual(['bianchi@school.it', 'rossi@school.it']);
    expect(emails('DOCENTE_MATERIA', '1F-LSS', { materiaCorrente: 'FISI' })).toEqual([
      'verdi@school.it'
    ]);
  });

  test.each(['PER_CDC', 'PER_DOCENTE'])('%s ARTICOLATA mails only the own council', (processo) => {
    const perClasse = new Map<string, string[]>();
    for (const t of setup().targets(processo, 'ARTICOLATA')) {
      for (const classe of t.classiCompetenza) {
        const emails = t.docenteEmail === undefined ? t.emails : [t.docenteEmail];
        perClasse.set(classe, [...(perClasse.get(classe) ?? []), ...emails].sort());
      }
    }
    expect(perClasse.get('1F-LSO')).toEqual(['bianchi@school.it', 'rossi@school.it']);
    expect(perClasse.get('1F-LSS')).toEqual(['rossi@school.it', 'verdi@school.it']);
    expect(perClasse.has('1F')).toBe(false);
  });

  test('CDU council: common teacher keeps COMUNE but loses the sibling-only subject', () => {
    const { cdu } = setup((tables) => {
      row(tables, '1F-LSS').FISI = 'rossi@school.it';
    });
    const consiglio = cdu('1F-LSO').focus.classe!.consiglio!;
    const rossi = consiglio.elenco.find((d) => d.email === 'rossi@school.it')!;
    expect(rossi.tipoArticolazione).toBe('COMUNE');
    expect(rossi.materie.map((m) => m.sigla)).toEqual(['MATE']);
  });

  test('CDU council: substitutions of the sibling stay out', () => {
    const { cdu } = setup((tables) => {
      tables.SUPPLENZE!.push({
        TITOLARE: 'verdi@school.it',
        SUPPLENTE: 'rossi@school.it',
        DAL: '2026-06-01',
        AL: '2026-08-01',
        CLASSI: '1F-LSS',
        MATERIE: 'FISI'
      });
    });
    const titolari = (id: string) =>
      JSON.stringify(cdu(id).focus.classe!.consiglio!.supplenze).includes('verdi@school.it');
    expect(titolari('1F-LSS')).toBe(true);
    expect(titolari('1F-LSO')).toBe(false);
  });

  test('student focus: council of the own sub-class', () => {
    const { db } = setup((tables) => {
      tables.ALUNNI!.push({ ...tables.ALUNNI![0]!, EMAIL: 'lso@school.it', CLASSE: '1F-LSO' });
    });
    const alunno = composeContextBuilder(db).build(
      { target: 'lso@school.it', tipoTarget: 'alunno', now: NOW },
      recipe('ALUNNO_DETTAGLIATO')
    ).focus.alunno!;
    const json = JSON.stringify(alunno);
    expect(json).toContain('bianchi@school.it');
    expect(json).not.toContain('verdi@school.it');
  });
});

describe('PER_COORDINATORE on an articulated group', () => {
  // A group has either one COORD on the parent row or one on each partner row.
  const soloParent = (tables: Tables) => {
    row(tables, '1F').COORD = 'verdi@school.it';
    row(tables, '1F-LSO').COORD = '';
    row(tables, '1F-LSS').COORD = '';
  };

  test('ARTICOLATA, COORD on the parent only: it coordinates both partners', () => {
    const { db, cdu, targets } = setup(soloParent);
    const verdi = targets('PER_COORDINATORE', 'ARTICOLATA').find(
      (t) => t.docenteEmail === 'verdi@school.it'
    );
    expect(verdi?.classiCompetenza).toEqual(['1F-LSO', '1F-LSS']);
    for (const id of ['1F-LSO', '1F-LSS']) {
      const partner = cdu(id);
      expect(partner.focus.classe!.coordinatori!.elenco.map((c) => c.email)).toEqual([
        'verdi@school.it'
      ]);
      expect(
        composeRisolutoreRuoli(db)
          .risolvi('COORDINATORI', partner)
          .map((e) => e.value)
      ).toEqual(['verdi@school.it']);
    }
  });

  test('ARTICOLATA, COORD on each partner: each keeps its own, the parent one is not added', () => {
    const { classe, db } = setup((tables) => {
      row(tables, '1F-LSO').COORD = 'bianchi@school.it';
      row(tables, '1F-LSS').COORD = 'verdi@school.it';
    });
    const coordinatori = (id: string) =>
      new ClasseRepository(db).getCoordinatori(classe(id)).map((d) => d.id);
    expect(coordinatori('1F-LSO')).toEqual(['bianchi@school.it']);
    expect(coordinatori('1F-LSS')).toEqual(['verdi@school.it']);
  });

  test('COMPLETA: the parent coordinator covers the documents of both partners', () => {
    const [rossi] = setup().targets('PER_COORDINATORE', 'COMPLETA');
    expect([...rossi!.classiCompetenza].sort()).toEqual(['1F', '1F-LSO', '1F-LSS', '5A']);
  });
});

describe('parent target: the whole group', () => {
  test('partner-only coordinators and secretaries hold their role on the parent', () => {
    const { db, cdu } = setup((tables) => {
      row(tables, '1F').COORD = '';
      row(tables, '1F-LSO').COORD = 'bianchi@school.it';
      row(tables, '1F-LSS').COORD = 'verdi@school.it';
      row(tables, '1F-LSO').RUOLI = '{"SEGRETARIO":"rossi@school.it"}';
    });
    const parent = cdu('1F');
    const roles = composeRisolutoreRuoli(db);
    const emails = (ruolo: string) => roles.risolvi(ruolo, parent).map((e) => e.value);
    expect(emails('COORDINATORI')).toEqual(['bianchi@school.it', 'verdi@school.it']);
    expect(emails('SEGRETARIO_CDC')).toEqual(['rossi@school.it']);
    const flagged = parent.focus.classe!.consiglio!.elenco.filter((d) => d.isCoordinatore);
    expect(flagged.map((d) => d.email)).toEqual(['bianchi@school.it', 'verdi@school.it']);
  });

  test('exam subjects follow the indirizzo of each half, with only the teachers of that half', () => {
    // FISI: seconda prova for LSSA only, so verdi (1F-LSS) and not bianchi (1F-LSO).
    const { db, cdu } = setup((tables) => {
      tables.MATERIE!.find((m) => m.ID === 'FISI')!.ESAME_CFG = '{"secondaProva":["LSSA"]}';
    });
    const parent = cdu('1F');
    const esame = parent.focus.classe!.esame!;
    expect(esame.materiePrimaProva.map((m) => m.sigla)).toEqual(['MATE']);
    expect(esame.materieSecondaProva.map((m) => m.sigla)).toEqual(['FISI', 'MATE']);
    expect(esame.docentiSecondaProva.map((d) => d.email)).toEqual([
      'rossi@school.it',
      'verdi@school.it'
    ]);
    expect(
      composeRisolutoreRuoli(db)
        .risolvi('DOCENTE_SECONDA_PROVA', parent)
        .map((e) => e.value)
        .sort()
    ).toEqual(['rossi@school.it', 'verdi@school.it']);
  });

  test('projects: parent sees both halves once, a partner sees its own plus the shared ones', () => {
    const progetto = (CLASSE: string, NOME: string) => ({
      CLASSE,
      TIPO: 'ASL',
      NOME,
      REFERENTE: 'rossi@school.it',
      ORE: 10,
      ORE_ASL: 10
    });
    const { cdu } = setup((tables) => {
      tables.PROGETTI = [
        progetto('1F', 'Comune'),
        progetto('1F-LSO', 'Laboratorio'),
        progetto('1F-LSO', 'Teatro'),
        progetto('1F-LSS', 'Teatro')
      ];
    });
    const progetti = (id: string) => cdu(id).focus.classe!.progetti!;
    expect(progetti('1F').elenco.map((p) => p.nome)).toEqual(['Comune', 'Laboratorio', 'Teatro']);
    expect(progetti('1F').oreAslTotali).toBe(30);
    expect(progetti('1F-LSS').elenco.map((p) => p.nome)).toEqual(['Comune', 'Teatro']);
  });
});

describe('document axes: every enumerated target builds its CDU', () => {
  test.each([
    [GestioneArticolazione.COMPLETA, ['1F', '5A']],
    [GestioneArticolazione.ARTICOLATA, ['1F-LSO', '1F-LSS', '5A']]
  ])('%s', (gestione, attese) => {
    const { db } = setup();
    const classi = new ClasseRepository(db);
    const resolver = new AldoTeachingAssignmentResolver(db);
    const builder = composeContextBuilder(db);
    const args = [classi, resolver, NOW, gestione] as const;
    const build = (nome: string, params: Record<string, unknown>) =>
      builder.build({ target: '', tipoTarget: 'classe', now: NOW, ...params }, recipe(nome));
    const ids = (nomi: string[]) => [...new Set(nomi)].sort();

    const perClasse = targetsClasse(classi, gestione).map((c) => c.id!);
    const perMateria = targetsClasseMateria(...args);
    const perDocente = targetsClasseDocente(...args);
    const perCattedra = targetsClasseDocenteMateria(...args);
    expect(ids(perClasse)).toEqual(attese);
    for (const targets of [perMateria, perDocente, perCattedra]) {
      expect(ids(targets.map((t) => t.classe))).toEqual(attese);
    }

    for (const target of perClasse) build('CLASSE_COMPLETA', { target });
    for (const t of perMateria)
      build('CLASSE_MATERIA', { target: t.classe, materiaCorrente: t.materiaId });
    for (const t of perDocente)
      build('CLASSE_DOCENTE', { target: t.classe, docenteCorrente: t.docenteEmail });
    for (const t of perCattedra)
      build('CLASSE_DOCENTE_MATERIA', {
        target: t.classe,
        docenteCorrente: t.docenteEmail,
        materiaCorrente: t.materiaId
      });
    for (const { docenteEmail, classiCompetenza } of targetsDocenti(...args)) {
      const { focus } = build('DOCENTE_AGGREGATO', {
        target: docenteEmail,
        tipoTarget: 'docente',
        docenteCorrente: docenteEmail,
        classiCompetenza
      });
      expect(focus.cattedre!.map((c) => c.classe.nome).sort()).toEqual(
        [...classiCompetenza].sort()
      );
    }
  });
});

test('teaching timeline: a parent exports the slots of both halves', () => {
  const { db, classe } = setup((tables) => {
    row(tables, '1F').FISI = '';
  });
  const timeline = buildCattedreTimeline(classe('1F'), new ClasseRepository(db), [], []);
  const fisica = timeline.filter((c) => c.materia === 'FISI').map((c) => c.titolareOriginario);
  expect(fisica).toEqual(['bianchi@school.it', 'verdi@school.it']);
});
