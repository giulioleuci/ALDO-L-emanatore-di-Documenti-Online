/** Layering + cycles. ALDO -> GasLibraryFactory coupling goes through ambient globals (see eslint.config.js). */
module.exports = {
  forbidden: [
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
    {
      name: 'domain-pure',
      severity: 'error',
      from: { path: '^src/domain' },
      to: { path: '^src/(application|infrastructure|config|presentation|entrypoints|onlinetests)' }
    },
    {
      name: 'application-no-infra',
      severity: 'error',
      from: { path: '^src/application' },
      to: { path: '^src/(infrastructure|config|presentation|entrypoints|onlinetests)' }
    },
    {
      name: 'infra-no-upper',
      severity: 'error',
      from: { path: '^src/infrastructure' },
      to: { path: '^src/(config|presentation|entrypoints|onlinetests)' }
    }
  ],
  options: { tsConfig: { fileName: 'tsconfig.json' }, doNotFollow: { path: 'node_modules' } }
};
