declare const __BUILD_INFO__: string | undefined;

/** "aldo X.Y.Z+build (commit) · glf A.B.C commit" — injected by webpack DefinePlugin; 'dev' under jest/tsc. */
export const BUILD_INFO = typeof __BUILD_INFO__ === 'string' ? __BUILD_INFO__ : 'aldo dev';
