const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const vendorDir = path.join(__dirname, '..', 'vendor');
const checksumFile = path.join(vendorDir, 'CHECKSUM');

if (
  !fs.existsSync(path.join(vendorDir, 'tsconfig.json')) ||
  !fs.existsSync(path.join(vendorDir, 'types', 'src', 'index.d.ts')) ||
  !fs.existsSync(checksumFile)
) {
  console.error('vendor: TypeScript declarations or CHECKSUM missing. Run npm run refresh:vendor.');
  process.exit(1);
}

// CHECKSUM: one "<sha256>  <bundle file>" line per vendored bundle.
for (const line of fs.readFileSync(checksumFile, 'utf8').trim().split('\n')) {
  const [expected, name] = line.split(/\s+/);
  const bundle = path.join(vendorDir, name);
  if (!fs.existsSync(bundle)) {
    console.error(`vendor: ${name} missing. Run npm run refresh:vendor.`);
    process.exit(1);
  }
  const actual = crypto.createHash('sha256').update(fs.readFileSync(bundle)).digest('hex');
  if (actual !== expected) {
    console.error(
      `vendor: checksum mismatch for ${name}.\n expected ${expected}\n actual   ${actual}`
    );
    process.exit(1);
  }
}
console.log('vendor: checksum OK');

// Warn (never fail: CI may not have GasLibraryFactory checked out) when GLF moved past the vendored commit.
try {
  const { execSync } = require('child_process');
  const vendored = fs.readFileSync(path.join(vendorDir, 'VERSION'), 'utf8').trim().split(' ')[1];
  const head = execSync(
    `git -C "${path.join(__dirname, '..', 'GasLibraryFactory')}" rev-parse --short HEAD`,
    {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    }
  ).trim();
  if (vendored && !vendored.startsWith(head)) {
    console.warn(
      `vendor: WARNING vendored GLF ${vendored} but GasLibraryFactory HEAD is ${head}. Run npm run refresh:vendor.`
    );
  }
} catch (_err) {
  // GLF not checked out: nothing to compare.
}
