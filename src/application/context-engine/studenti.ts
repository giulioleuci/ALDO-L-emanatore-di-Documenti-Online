import type { IClasseRepository } from '../../domain/repositories/IClasseRepository';
import type { Classe } from '../../domain/entities/Classe';
import type { Alunno } from '../../domain/entities/Alunno';
import type { Progetto } from '../../domain/entities/Progetto';
import type { IProgettoRepository } from '../../domain/repositories/IProgettoRepository';

/** Classes whose data belong to `classe`: a parent covers its partners too, a partner only itself. */
export function classiDelFocus(classi: IClasseRepository, classe: Classe): Classe[] {
  return classi.getArticolazione(classe)?.isParent() === true
    ? [classe, ...classi.getClassiPartner(classe)]
    : [classe];
}

/**
 * Projects of a class: a parent merges both halves (a project entered on each half counts once),
 * a partner adds those assigned to the whole parent class.
 */
export function progettiDellaClasse(
  classi: IClasseRepository,
  progetti: Pick<IProgettoRepository, 'findByClasse'>,
  classe: Classe
): Progetto[] {
  const parent = classi.getClasseParent(classe);
  const sorgenti = [...classiDelFocus(classi, classe), ...(parent === null ? [] : [parent])];
  const unici = new Map<string, Progetto>();
  for (const progetto of sorgenti.flatMap((sorgente) => progetti.findByClasse(sorgente))) {
    const chiave = `${progetto.tipo}::${progetto.nome}`;
    if (!unici.has(chiave)) unici.set(chiave, progetto);
  }
  return [...unici.values()];
}

/**
 * Students of a class (09 §10). For the parent of an articulated class the
 * students live under the partner classes, so they are aggregated across both
 * partners; for a partner or a standard class it is the plain roster.
 */
export function studentiDellaClasse(
  classi: IClasseRepository,
  classe: Classe,
  soloAttivi: boolean
): Alunno[] {
  const config = classi.getArticolazione(classe);
  if (config?.isParent() === true) {
    return classi.getClassiPartner(classe).flatMap((p) => classi.getStudenti(p, soloAttivi));
  }
  return classi.getStudenti(classe, soloAttivi);
}
