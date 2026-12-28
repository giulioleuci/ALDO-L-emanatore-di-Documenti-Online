/** Unit contracts for dotted subjects (`MATERIA.SPECIFICA`). */
import { materiaCatalogId } from '../../../src/domain/value-objects/MateriaSpecificaId';
import { Dipartimento } from '../../../src/domain/entities/Dipartimento';
import { Carenza } from '../../../src/domain/entities/Carenza';
import { CarenzaRepository } from '../../../src/infrastructure/repositories/CarenzaRepository';
import { ClasseRepository } from '../../../src/infrastructure/repositories/ClasseRepository';
import { MateriaRepository } from '../../../src/infrastructure/repositories/MateriaRepository';
import { buildElencoCarenzeVm } from '../../../src/application/context-engine/mappers/carenzeMapper';
import { FakeDatabase } from '../../fakes/FakeDatabase';
import { scuolaTables } from '../../integration/helpers/scuola';

const CHI = 'INTERPRET.CHITARRA';

function db() {
  const t = scuolaTables();
  t.MATERIE!.push({ ID: CHI, NOME: 'Chitarra', SINTESI: 'Chit' });
  for (const row of t.CLASSI!) row[CHI] = row.ID === '5B-LSS' ? '' : 'mate@s.it';
  return new FakeDatabase(t);
}

test('materiaCatalogId accepts both MATERIE.ID shapes and rejects malformed ones', () => {
  expect(materiaCatalogId('ITA').value).toBe('ITA');
  expect(materiaCatalogId(CHI).value).toBe(CHI);
  expect(() => materiaCatalogId('INTERPRET.')).toThrow('non valido');
  expect(() => materiaCatalogId('INTERPRET.CHITARRA.itp')).toThrow('non valido');
});

test('a department lists dotted subjects', () => {
  const d = new Dipartimento({ ID: 'MUS', MATERIE: `ITA, ${CHI}` });
  expect(d.getMaterieIds().map((m) => m.value)).toEqual(['ITA', CHI]);
});

test('a carenza mark on a dotted column is read and printed with the subject name', () => {
  const data = db();
  const carenza = new Carenza({ STUDENTE: 'anna@s.it', PROGRESSIVO: 1, [CHI]: 4 });
  const marks = new CarenzaRepository(data).getCarenzePerMateria(carenza);
  expect([...marks.keys()].map((m) => m.value)).toEqual([CHI]);
  const vm = buildElencoCarenzeVm([carenza], [CHI], new MateriaRepository(data));
  expect(vm.elencoDescrizione).toBe('Chitarra: 4');
});

test('articulation splits dotted subjects like any other subject', () => {
  const classi = new ClasseRepository(db());
  const esito = classi.getMaterieArticolazione(classi.findById('5B')!)!;
  expect(esito.separatePrimoGruppo).toContain(CHI);
  expect(esito.separateSecondoGruppo).not.toContain(CHI);
  expect(esito.condivise).toContain('MATE');
});
