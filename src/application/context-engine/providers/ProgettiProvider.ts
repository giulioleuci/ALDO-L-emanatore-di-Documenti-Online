import type { ContextProvider } from '../ContextProvider';
import type { Cdu, ProgettoVM } from '../Cdu';
import type { IProgettoRepository } from '../../../domain/repositories/IProgettoRepository';
import type { IDocenteRepository } from '../../../domain/repositories/IDocenteRepository';
import type { IClasseRepository } from '../../../domain/repositories/IClasseRepository';
import { getClasseEntity } from '../techEntities';
import { progettiDellaClasse } from '../studenti';
import { referenteVm } from '../mappers/personVmMapper';
import { elencoVm } from '../mappers/elencoVm';
import { tipoProgettoLabel } from '../mappers/labels';

export class ProgettiProvider implements ContextProvider {
  constructor(
    private readonly progetti: IProgettoRepository,
    private readonly docenti: IDocenteRepository,
    private readonly classi: IClasseRepository
  ) {}

  provide(cdu: Cdu): void {
    const focus = cdu.focus.classe;
    if (focus === undefined) return;
    const elenco: ProgettoVM[] = progettiDellaClasse(
      this.classi,
      this.progetti,
      getClasseEntity(cdu)
    )
      .map((progetto) => ({
        tipo: progetto.tipo,
        tipoLabel: tipoProgettoLabel(progetto.tipo),
        nome: progetto.nome,
        referente: referenteVm(progetto.referente, this.docenti),
        ore: progetto.getOre(),
        oreAsl: progetto.getOreASLEffettive(),
        isAsl: progetto.isASL(),
        isOrientamento: String(progetto.tipo) === 'ORIENTAMENTO',
        isAltro: String(progetto.tipo) === 'ALTRO'
      }))
      .sort((a, b) => a.nome.localeCompare(b.nome));
    const asl = elenco.filter((progetto) => progetto.isAsl);
    const orientamento = elenco.filter((progetto) => progetto.isOrientamento);
    const altro = elenco.filter((progetto) => progetto.isAltro);
    focus.progetti = {
      ...elencoVm(elenco),
      asl,
      orientamento,
      altro,
      hasAsl: asl.length > 0,
      hasOrientamento: orientamento.length > 0,
      hasAltro: altro.length > 0,
      oreAslTotali: elenco.reduce((totale, progetto) => totale + progetto.oreAsl, 0)
    };
  }
}
