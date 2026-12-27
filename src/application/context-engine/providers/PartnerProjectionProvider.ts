import type { ContextProvider } from '../ContextProvider';
import type { Cdu, ProiezioneClasseVM } from '../Cdu';
import type { BuildParams, RecipeOptions } from '../Recipe';
import type { ClasseProvider } from './ClasseProvider';
import type { StudentiProvider } from './StudentiProvider';
import type { TutorProvider } from './TutorProvider';
import type { MovimentiProvider } from './MovimentiProvider';
import type { ConsiglioClasseProvider } from './ConsiglioClasseProvider';
import { elencoVm } from '../mappers/elencoVm';
import { emptyTech } from '../techEntities';

/**
 * Builds `focus.classe.partner.{primo,secondo}` (08 §8.16/§8.17) — a full
 * `ProiezioneClasseVM` per articulation partner — by re-running
 * the providers of the main `focus.classe` against a throwaway scratch CDU per
 * partner class, so no VM-building logic is duplicated.
 *
 * Gated by `isArticolata` AND `includiPartnerDettaglio` — a deliberately
 * opt-in projection since it re-runs five providers per partner (expensive
 * for recipes that don't need it).
 */
export class PartnerProjectionProvider implements ContextProvider {
  constructor(
    private readonly classeProvider: ClasseProvider,
    private readonly studentiProvider: StudentiProvider,
    private readonly tutorProvider: TutorProvider,
    private readonly movimentiProvider: MovimentiProvider,
    private readonly consiglioProvider: ConsiglioClasseProvider
  ) {}

  provide(cdu: Cdu, params: BuildParams, options: RecipeOptions): void {
    const focusClasse = cdu.focus.classe;
    if (focusClasse === undefined || !focusClasse.isArticolata) return;
    if (options.includiPartnerDettaglio !== true) return;
    const sottoClassi = focusClasse.articolazione?.sottoClassi;
    if (sottoClassi === undefined || sottoClassi.length !== 2) return;
    const primo = this.buildProjection(sottoClassi[0]!.nome, cdu, params, options);
    const secondo = this.buildProjection(sottoClassi[1]!.nome, cdu, params, options);
    focusClasse.partner = { ...elencoVm([primo, secondo]), primo, secondo };
  }

  private buildProjection(
    classeId: string,
    outerCdu: Cdu,
    params: BuildParams,
    options: RecipeOptions
  ): ProiezioneClasseVM {
    const scratch: Cdu = {
      meta: outerCdu.meta,
      ...(outerCdu.istituto === undefined ? {} : { istituto: outerCdu.istituto }),
      focus: {},
      tech: emptyTech()
    };
    const scratchParams: BuildParams = { ...params, target: classeId, tipoTarget: 'classe' };
    this.classeProvider.provide(scratch, scratchParams);
    this.studentiProvider.provide(scratch, scratchParams, options);
    this.tutorProvider.provide(scratch);
    this.movimentiProvider.provide(scratch);
    this.consiglioProvider.provide(scratch, scratchParams, options);

    const classe = scratch.focus.classe!;
    return {
      nome: classe.nome,
      anno: classe.anno,
      sezione: classe.sezione,
      indirizzo: classe.indirizzo,
      consiglio: classe.consiglio!,
      studenti: classe.studenti!,
      coordinatori: classe.coordinatori!,
      movimenti: classe.movimenti!
    };
  }
}
