import type { Cdu } from '../context-engine/Cdu';
import type { Email } from '../../domain/value-objects/Email';
import type { GestioneSupplenti } from '../../domain/value-objects/enums';

/**
 * Role-resolution port consumed by ApplyPermissionsStep (10 §10). Satisfied
 * structurally by the application-layer RisolutoreRuoliService (14 §1), injected
 * from the composition root so this infrastructure step stays decoupled from it.
 */
export interface IRoleResolver {
  risolvi(ruolo: string, cdu: Cdu, options?: { regolaSupplente?: GestioneSupplenti }): Email[];
}
