const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');

const repoRoot = path.join(__dirname, '..');
const monorepo = path.join(repoRoot, 'GasLibraryFactory');
const vendorDir = path.join(repoRoot, 'vendor');

if (!fs.existsSync(monorepo)) {
  console.error(`GasLibraryFactory not found at ${monorepo}`);
  process.exit(1);
}

if (!fs.existsSync(path.join(monorepo, 'src', 'index.ts'))) {
  console.error('TypeScript GasLibraryFactory required (src/index.ts missing).');
  process.exit(1);
}

console.log('Building GasLibraryFactory (testing mode)...');
execSync('npm run build:types', { cwd: monorepo, stdio: 'inherit' });

// Two bundles: the full one (online tests, Jest) and one without GasOnlineTestFramework (production).
// The full one is built last: it stays in the monorepo's dist/, which its own offline tests load.
const built = path.join(monorepo, 'dist', 'Code.js');
const BUNDLES = [
  [
    'gaslibs.production.Code.js',
    'npm run build:testing -- --online-tests=false --test-framework=false'
  ],
  ['gaslibs.Code.js', 'npm run build:testing -- --online-tests=false']
];
const checksums = [];
fs.mkdirSync(vendorDir, { recursive: true });
for (const [name, cmd] of BUNDLES) {
  execSync(cmd, { cwd: monorepo, stdio: 'inherit' });
  if (!fs.existsSync(built)) {
    console.error('GasLibraryFactory dist/Code.js not produced');
    process.exit(1);
  }
  const target = path.join(vendorDir, name);
  fs.copyFileSync(built, target);
  checksums.push(
    `${crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex')}  ${name}`
  );
}

const typesDir = path.join(vendorDir, 'types');
fs.rmSync(typesDir, { recursive: true, force: true });
fs.cpSync(path.join(monorepo, '.cache', 'types'), typesDir, { recursive: true });
const consumer = JSON.parse(fs.readFileSync(path.join(monorepo, 'tsconfig.consumer.json'), 'utf8'));
const paths = Object.fromEntries(
  Object.entries(consumer.compilerOptions.paths).map(([name, targets]) => [
    name,
    targets.map((target) => target.replace(/^(?:\.\/)?\.cache\/types\//, './types/'))
  ])
);
fs.writeFileSync(
  path.join(vendorDir, 'tsconfig.json'),
  JSON.stringify({ compilerOptions: { paths } }, null, 2) + '\n'
);
fs.writeFileSync(path.join(vendorDir, 'CHECKSUM'), checksums.join('\n') + '\n');

let version = 'unknown';
try {
  version = JSON.parse(fs.readFileSync(path.join(monorepo, 'package.json'), 'utf8')).version;
} catch (_err) {
  // best-effort: keep version = 'unknown' if package.json is unreadable/unparsable
}
// Pin the exact GLF commit: package.json's version does not change per commit.
let commit = 'unknown';
try {
  const git = (args) => execSync(`git -C "${monorepo}" ${args}`, { encoding: 'utf8' }).trim();
  commit = git('rev-parse --short HEAD') + (git('status --porcelain') === '' ? '' : '-dirty');
} catch (_err) {
  // best-effort: GLF may not be a git checkout
}
fs.writeFileSync(path.join(vendorDir, 'VERSION'), `${version} ${commit}\n`);

console.log(`vendor: refreshed ${BUNDLES.map(([n]) => n).join(', ')} (v${version} ${commit})`);
