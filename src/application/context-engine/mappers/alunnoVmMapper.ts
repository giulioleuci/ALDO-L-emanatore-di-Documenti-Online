import type { Alunno } from '../../../domain/entities/Alunno';
import type { Classe } from '../../../domain/entities/Classe';
import type { Indirizzo } from '../../../domain/entities/Indirizzo';
import type { AlunnoVM, CurriculumVM } from '../Cdu';
import { elencoVm } from './elencoVm';
import { indirizzoTipoLabel, religioneLabel } from './labels';

/** Fields the plan/carenze/ASL data decide; each provider supplies them. */
type PerProvider =
  | 'isBes'
  | 'isDsa'
  | 'isAltroBes'
  | 'isPei'
  | 'isPfp'
  | 'isStranieri'
  | 'carenze'
  | 'piani'
  | 'pianiAnnoPrecedente'
  | 'asl';

/** The AlunnoVM skeleton shared by `focus.alunno` and the `focus.classe.studenti` roster. */
export function buildAlunnoVmBase(
  alunno: Alunno,
  classe: Classe,
  indirizzo: Indirizzo,
  curriculum: CurriculumVM[],
  annoPrecedente: { isCalcolato: boolean; isPresente: boolean }
): Omit<AlunnoVM, PerProvider> {
  return {
    nomeCompleto: alunno.cognomeNome,
    email: alunno.email.value,
    classe: {
      nome: classe.nome,
      indirizzo: {
        sigla: classe.indirizzo,
        nome: indirizzo.nome,
        nomeSintetico: indirizzo.nomeSintetico,
        tipo: indirizzo.tipo,
        tipoLabel: indirizzoTipoLabel(indirizzo.tipo)
      }
    },
    religione: alunno.religione,
    religioneLabel: religioneLabel(alunno.religione),
    isIrc: String(alunno.religione) === 'IRC',
    isAlt: String(alunno.religione) === 'ALT',
    isSenzaReligione: String(alunno.religione) === 'NO',
    isRipetente: alunno.isRipetente(),
    isRappresentante: alunno.isRappresentante() || alunno.isRappresentanteGenitore(),
    isRappresentanteStudente: alunno.isRappresentante(),
    isRappresentanteGenitore: alunno.isRappresentanteGenitore(),
    presenza: {
      annoPrecedente,
      isPresenteTuttoAnno: true,
      hasCambiatoClasse: false,
      classePrecedente: null,
      hasClassePrecedente: false
    },
    movimenti: elencoVm([]),
    curriculum,
    hasCurriculum: curriculum.length > 0,
    curriculumDescrizione: curriculum
      .map(
        (item) =>
          `${item.materiaNome}${item.hasSpecifiche ? ` (${item.specificheDescrizione})` : ''}`
      )
      .join(', ')
  };
}
