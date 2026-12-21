import type { LogDocumento } from '../../../domain/entities/LogDocumento';
import type { Classe } from '../../../domain/entities/Classe';
import type { IClasseRepository } from '../../../domain/repositories/IClasseRepository';
import { ClasseId } from '../../../domain/value-objects/ClasseId';
import type { StoricoDatabaseProvider } from '../../storico/StoricoDatabaseProvider';
import { StoricoDocumentiService } from '../../storico/StoricoDocumentiService';
import type { DocumentoLogVM } from '../Cdu';
import type { BuildParams, RecipeOptions } from '../Recipe';
import { statoDocumentoLabel } from './labels';
import { formatOggi } from '../dates';

/** Canonical LOG_DOCS -> DocumentoLogVM mapping, shared by every provider that surfaces documents. */
export function buildDocumentoLogVm(l: LogDocumento): DocumentoLogVM {
  const sottotipo = l.getSottotipo();
  const dataCreazione = l.getDataCreazione();
  return {
    id: l.id,
    hasId: l.id !== null,
    nome: l.nome,
    link: l.getLink(),
    tipo: l.tipo,
    tipoLabel: l.tipo,
    sottotipo,
    sottotipoLabel: sottotipo,
    hasSottotipo: sottotipo !== '',
    generatoreId: l.idGen,
    stato: l.getStato(),
    statoLabel: statoDocumentoLabel(l.getStato()),
    isNotificato: l.isNotificato(),
    dataCreazione,
    dataCreazioneBreve: dataCreazione === '' ? '' : formatOggi(new Date(dataCreazione)).breve
  };
}

/** Classes the class-level document providers cover: `classiCompetenza`, else the single target; unknown ids are dropped. */
export function classiInScope(classi: IClasseRepository, params: BuildParams): Classe[] {
  return (params.classiCompetenza ?? [params.target]).flatMap((id) => {
    const classe = classi.findById(ClasseId.of(id));
    return classe === null ? [] : [classe];
  });
}

/** Prior-year documents of `emails`, loaded lazily and only when the recipe asks for storico. */
export function storicoLazy<T>(
  storicoDb: StoricoDatabaseProvider,
  emails: ReadonlySet<string>,
  options: RecipeOptions,
  select: (email: string, docs: ReturnType<StoricoDocumentiService['perAlunnoConTipo']>) => T[]
): LazyRef<T[]> {
  const service = new StoricoDocumentiService(storicoDb);
  return new LazyRef(() =>
    options.includiStorico
      ? [...emails].flatMap((email) =>
          select(email, service.perAlunnoConTipo(email, options.profonditaAnniDocumenti))
        )
      : []
  );
}
