/** One {targetId, email, permesso} grant to apply in a batch (see {@link IDriveFacade.setPermissions}). */
export interface PermissionGrant {
  targetId: string;
  email: string;
  permesso: string;
}

/** One Drive permission as ALDO sees it (subset of the Drive v3 resource). */
export interface DrivePermission {
  id: string;
  /** null for link-wide grants (`tipo` 'anyone'/'domain'), which carry no address. */
  email: string | null;
  role: string;
  tipo: string;
}

export interface IDriveFacade {
  findFolderByPath(path: string): string | null;
  createFolder(path: string): string;
  copyFile(templateId: string, name: string, folderId: string): string;
  /**
   * Batched grant application: one `shareWithUsers` call per distinct
   * targetId/`permesso` (Drive v3 role) pair, covering every email requesting
   * that role on that target, instead of one call per email
   * (10 §10 doc-generation pipeline perf).
   */
  setPermissions(grants: PermissionGrant[]): void;
  deleteFile(fileId: string): void;
  /** Native Drive Blob for the file, e.g. for email attachments (11 §13). */
  getFileBlob(fileId: string): unknown;
  /** Email of the Drive file's owner, or null if none is present (e.g. a Shared Drive file). */
  getFileOwnerEmail(fileId: string): string | null;
  /** True for confirmed trash/missing state; unconfirmed lookup failures propagate. */
  isFolderTrashed(folderId: string): boolean;
  /** Finds a non-trashed file by exact name directly under `folderId`, or null if none matches. */
  findFileByName(folderId: string, name: string): string | null;
  /** Full plain text of a Google Doc's body (e.g. no-leftover-placeholder checks, E2E scenario 10). */
  getFileText(fileId: string): string;
  /** Counts non-trashed files (excluding subfolders) directly inside `folderId`. */
  countFilesInFolder(folderId: string): number;
  /** Every permission on the file (Feature 3 — includes link-wide grants). */
  listPermissions(fileId: string): DrivePermission[];
  /** Applies role changes by permission id; returns one entry per FAILED change. */
  changePermissionRoles(
    fileId: string,
    changes: Array<{ permissionId: string; role: string }>
  ): Array<{ permissionId: string; errore: string }>;
  /** Revokes the given permission ids on the file; returns one entry per FAILED removal. */
  removePermissions(
    fileId: string,
    permissionIds: string[]
  ): Array<{ permissionId: string; errore: string }>;
}

/** ALDO PermessoACL -> Drive API v3 sharing role (14 §4). Exported so the azioni
 * handlers can compare an expected permesso against a live `DrivePermission.role`
 * without a second copy of the mapping. */
export const DRIVE_ROLE_BY_PERMESSO: Record<string, string> = {
  SCRITTURA: 'writer',
  LETTURA: 'reader',
  COMMENTO: 'commenter'
};
