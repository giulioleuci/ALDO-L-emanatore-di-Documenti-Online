import type { ContextProvider } from '../ContextProvider';
import type { Cdu, ConsiglioClasseVM, DocenteCdcVM } from '../Cdu';
import type { BuildParams, RecipeOptions } from '../Recipe';
import type { IClasseRepository } from '../../../domain/repositories/IClasseRepository';
import type { IMateriaRepository } from '../../../domain/repositories/IMateriaRepository';
import type {
  ITeachingAssignmentResolver,
  TeachingAssignment
} from '../../ports/ITeachingAssignmentResolver';
import {
  attachCouncilProjectionMetadata,
  buildConsiglioClasseVm,
  buildSupplenzeAggregate,
  createTeachingCouncilProjection,
  prepareCouncilAssignments,
  resolveEffectiveCouncil,
  resolveTitolareCouncil
} from '../TeachingCouncilProjection';
import { getClasseEntity } from '../techEntities';
import { classiDelFocus } from '../studenti';

export class ConsiglioClasseProvider implements ContextProvider {
  private readonly projection: CollectionProjectionInterceptor;

  constructor(
    private readonly classi: IClasseRepository,
    private readonly materie: IMateriaRepository,
    private readonly teachingAssignments: ITeachingAssignmentResolver
  ) {
    this.projection = createTeachingCouncilProjection(classi, this.materie).consiglio;
  }

  provide(cdu: Cdu, _params: BuildParams, options: RecipeOptions): void {
    const focus = cdu.focus.classe;
    if (focus === undefined) return;
    const classe = getClasseEntity(cdu);
    const data = new Date(cdu.meta.timestamp);
    // A partner is projected from the whole group: COMUNE/SEPARATO depends on the sibling's slots.
    const gruppo = this.classi.getClasseParent(classe) ?? classe;
    const effettivi = resolveEffectiveCouncil(this.teachingAssignments, gruppo, data);
    const titolari = resolveTitolareCouncil(this.teachingAssignments, gruppo, data);
    const classiProprie = classiDelFocus(this.classi, classe).map(({ id }) => id);
    const proprie = (assignments: TeachingAssignment[]) =>
      assignments.filter(({ classeId }) => classiProprie.includes(classeId.value));
    focus.consiglio = this.emptyConsiglio(
      prepareCouncilAssignments(effettivi) as never,
      prepareCouncilAssignments(titolari) as never,
      buildSupplenzeAggregate(proprie(effettivi), this.materie, classe)
    );
    this.projection.intercept('consiglio', cdu, cdu, options);
    attachCouncilProjectionMetadata(cdu, proprie(effettivi), focus.consiglio.elenco);
    attachCouncilProjectionMetadata(cdu, proprie(titolari), focus.consiglio.titolari);
    Object.assign(
      focus.consiglio,
      buildConsiglioClasseVm(
        focus.consiglio.elenco,
        focus.consiglio.titolari,
        focus.consiglio.supplenze
      )
    );
  }

  private emptyConsiglio(
    elenco: DocenteCdcVM[],
    titolari: DocenteCdcVM[],
    supplenze: ConsiglioClasseVM['supplenze']
  ): ConsiglioClasseVM {
    return {
      elenco,
      titolari,
      hasElenco: false,
      hasTitolari: false,
      numero: 0,
      elencoDescrizione: '',
      elencoDescrizioneEstesa: '',
      comune: [],
      separato: [],
      separatoPrimo: [],
      separatoSecondo: [],
      hasComune: false,
      hasSeparato: false,
      hasSeparatoPrimo: false,
      hasSeparatoSecondo: false,
      comuneDescrizione: '',
      separatoPrimoDescrizione: '',
      separatoSecondoDescrizione: '',
      supplenze,
      hasSupplenze: supplenze.length > 0
    };
  }
}
