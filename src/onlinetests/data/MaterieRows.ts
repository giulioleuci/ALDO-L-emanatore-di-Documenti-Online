import type { Row } from '../../application/ports/IDatabase';
import { COL_MATERIE } from '../../domain/schema';
import {
  INDIRIZZI,
  INDIRIZZO_CLASSICO,
  INDIRIZZO_SCIENTIFICO,
  MATERIE_ANNI_PER_INDIRIZZO,
  MATERIE_PUNTATE
} from './fixtures';
import { ASSIGNMENT_MATERIE_E2E } from './SharedTestHeaders';

/**
 * Specifica catalog rows (design 2026-07-30-materie-specifica-catalog): every
 * dotted SPECIFICA column in ASSIGNMENT_COLUMNS_E2E needs its own MATERIE row.
 * `INTERPRET.FLAUTO` has no ASSIGNMENT_COLUMNS_E2E/curriculum data of its own
 * (mirrors `test/fixtures/tables.ts`'s Task 15 composite-specificità rows) —
 * it exists purely so `focus.classe.studenti.perSpecificita`'s INTERPRET
 * entry has a second, empty `specifiche[]` branch to iterate (02 §8.9/§3.3
 * `{ "nome": "flauto", "alunni": [] }`), not just the populated CHITARRA one.
 */
const SPECIFICA_MATERIE_E2E = MATERIE_PUNTATE;
export const INDIRIZZO_E2E = INDIRIZZO_SCIENTIFICO;
export const INDIRIZZO_E2E_CLASSICO = INDIRIZZO_CLASSICO;
/** MATERIE.ESAME_CFG for the scientific E2E indirizzo (02 §2.9/§8.2 `esame.materiePrimaProva`/`materieSecondaProva`). */
const ESAME_CFG_E2E: Record<string, string> = {
  ITA: JSON.stringify({ primaProva: [INDIRIZZO_E2E, INDIRIZZO_E2E_CLASSICO] }),
  MAT: JSON.stringify({ secondaProva: [INDIRIZZO_E2E, INDIRIZZO_E2E_CLASSICO] })
};

/** Feature 4: `{ [INDIRIZZI.ID]: '1,2,3' }` cells for one MATERIE row. */
function curriculumCells(materiaId: string): Record<string, string> {
  const cells: Record<string, string> = {};
  for (const indirizzo of INDIRIZZI) {
    const anni = MATERIE_ANNI_PER_INDIRIZZO[indirizzo]?.[materiaId] ?? [];
    cells[indirizzo] = anni.join(',');
  }
  return cells;
}

/**
 * The full MATERIE row set (base subjects + dotted-specifica rows), as pure
 * data — shared by `seedMaterie` (build-time, via `sample.appendRows`) and any
 * runtime fixture migration (e.g. `migratePersistedE2eFixture`, which inserts only
 * whichever of these are missing from an already-persisted E2E sheet) so both
 * stay byte-for-byte in sync with a single source of truth.
 */
export function buildMaterieRows(): Row[] {
  const nomi: Record<string, string> = {
    MAT: 'Matematica',
    ITA: 'Italiano',
    ING: 'Inglese',
    STO: 'Storia',
    INF: 'Informatica',
    IRC: 'Religione cattolica',
    ALT: 'Attività alternativa',
    GRECO: 'Greco',
    LATINO: 'Latino',
    FILOSOFIA: 'Filosofia',
    PSICOLOGIA: 'Psicologia',
    SCIUMANE: 'Scienze umane',
    DIRECON: 'Diritto ed economia',
    SCIENZE: 'Scienze',
    FISICA: 'Fisica'
  };
  const rows: Row[] = ASSIGNMENT_MATERIE_E2E.map((sigla) => ({
    [COL_MATERIE.ID]: sigla,
    [COL_MATERIE.NOME]: nomi[sigla] ?? '',
    [COL_MATERIE.SINTESI]: nomi[sigla] ?? '',
    [COL_MATERIE.COLORE_1]: '#1565C0',
    [COL_MATERIE.COLORE_2]: '#90CAF9',
    [COL_MATERIE.SIMBOLO]: sigla.charAt(0),
    [COL_MATERIE.ESAME_CFG]: ESAME_CFG_E2E[sigla] ?? '',
    [COL_MATERIE.EVOLUZIONE]:
      sigla === 'STO' ? JSON.stringify({ GST: [1, 2], STO: [3, 4, 5] }) : '',
    [COL_MATERIE.IS_RELIGIONE_ALT]: sigla === 'IRC' || sigla === 'ALT',
    ...curriculumCells(sigla)
  }));
  const specifiche: Record<
    string,
    { principale: string; specificita: string; nome: string; sintesi: string }
  > = {
    'LAB.GRUPPO_A': {
      principale: 'Laboratorio',
      specificita: 'Gruppo A',
      nome: '',
      sintesi: 'Lab. Gruppo A'
    },
    'LAB.SEMINARIO_POMERIDIANO': {
      principale: 'Laboratorio',
      specificita: 'Seminario pomeridiano',
      nome: '',
      sintesi: 'Lab. Seminario'
    },
    'INTERPRET.CHITARRA': {
      principale: 'Interpretazione ed esecuzione',
      specificita: 'Chitarra',
      nome: '',
      sintesi: 'Interpretazione (Chitarra)'
    },
    'INTERPRET.FLAUTO': {
      principale: 'Interpretazione ed esecuzione',
      specificita: 'Flauto',
      nome: 'Interpretazione ed esecuzione — indirizzo flauto',
      sintesi: 'Interpretazione (Flauto)'
    }
  };
  SPECIFICA_MATERIE_E2E.forEach((id) => {
    const spec = specifiche[id]!;
    rows.push({
      [COL_MATERIE.ID]: id,
      [COL_MATERIE.NOME]: spec.nome,
      [COL_MATERIE.SINTESI]: spec.sintesi,
      [COL_MATERIE.COLORE_1]: '#1565C0',
      [COL_MATERIE.COLORE_2]: '#90CAF9',
      [COL_MATERIE.SIMBOLO]: id.charAt(0),
      [COL_MATERIE.ESAME_CFG]: '',
      [COL_MATERIE.EVOLUZIONE]: '',
      [COL_MATERIE.IS_RELIGIONE_ALT]: false,
      [COL_MATERIE.PRINCIPALE]: spec.principale,
      [COL_MATERIE.SPECIFICITA]: spec.specificita,
      ...curriculumCells(id)
    });
  });
  return rows;
}
