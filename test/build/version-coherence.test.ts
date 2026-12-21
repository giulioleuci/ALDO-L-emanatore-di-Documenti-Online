import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const glfPkg = resolve(__dirname, '../../GasLibraryFactory/package.json');

// GasLibraryFactory/ is a nested repo, absent in CI: run only on a dev checkout.
(existsSync(glfPkg) ? describe : describe.skip)('GLF vendor version', () => {
  it('matches GasLibraryFactory/package.json', () => {
    const vendor = readFileSync(resolve(__dirname, '../../vendor/VERSION'), 'utf8').split(' ')[0];
    const { version } = JSON.parse(readFileSync(glfPkg, 'utf8')) as { version: string };
    expect(vendor).toBe(version);
  });
});
