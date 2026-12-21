# MAKE_BETTER_CODE — ALDO (SGSA): remaining work

Updated 2026-12-21 after the second implementation round. R-01…R-12, R-16, R-17, R-18 were implemented and removed; what is left keeps its **R-xx** id. Old IDs from the previous report are given as `(was P-xx)` so git history stays searchable.

Each item shows the principle it serves (KISS / DRY / SOLID), where it lives, the change, and the expected gain. Everything is **ALDO-local** (SGSA-specific) unless it says otherwise. Per `CLAUDE.md`, anything that would reimplement GasLibraryFactory logic must be asked about first.

## What is already done (not tracked below)

- GLF extensions G-1…G-10 (committed in `GasLibraryFactory`, vendored in `vendor/`, two bundles: full and `--test-framework=false` for production) and their adoption in ALDO (`CellValueCoercion.parseJson/toText`, `TypeGuards`, `RegexUtils`, `splitCsvList`, `BaseError.messageOf`, `utils.uncapitalize/capitalizeWords/parseDateWithFormat`).
- `JobRunTracker` shared by the five batch services; `LazyRef` caches; persona/VM mappers; `emptyTech`; small DRY fixes.
- Layering: `schema`/`validationRules`/`syntheticPrincipals`/`RowScopeExpansion` in `domain/`; all ports in `application/ports/` (UI port in `presentation/ports.ts`); per-year repositories via `AnnoStorico.repos`; `AggregatoreDati` injected; `AlberoCartelle` in `application/`; `shouldGenerate`/`resolveTemplateId` on the entity; `Bootstrap` split into `register*` functions; `creaHandlersInfra` split into module-level handlers.
- Guardrails: `npm run lint` now also runs `quality:dead` (knip) and `quality:deps` (dependency-cruiser, 0 violations, 0 cycles); `quality:dup` (jscpd, threshold 3%, now 2.6%); sonarjs rules as warnings; per-layer GLF I/O ban in `application/` (ESLint); global-name collision test; vendored GLF commit recorded in `vendor/VERSION`.
- Legacy email/import E2E scenarios registered in online batches 2 and 3 (111 scenarios).

## Current numbers

| Metric                                              | Value                                          |
| --------------------------------------------------- | ---------------------------------------------- |
| Duplicated lines (`src/`, production + onlinetests) | 336 (0.92%), 34 clones (`npm run quality:dup`) |
| Layer violations / cycles                           | 0 / 0                                          |
| Sonar warnings                                      | 0 (`npm run lint`: 0 errors, 0 warnings)       |
| Tests                                               | unit 1920, integration 23, build 15, all green |

## Open items

### R-13 · Composition cleanup — done

`registerRepositories` (`config/Repositories.ts`) is shared by `Bootstrap` and `ApplicationComposition`; `openSheetDb` (`infrastructure/db/openSheetDb.ts`, not `config/`, so `infrastructure` does not import `config`); one shared `ExpressionEngineService`/`LoggerService` for every `CollectionProjector` (`context-engine/projectionDeps.ts`); `logger` is now required in `ImportService`, `DocumentoConTabelleImportateGeneratorStrategy`, `DocumentGenerationService`, `LockDocumentsService`, `DatabaseValidationService`, `ActionBatchService`, `EmailNotificationService` (composition root supplies it).

Not changed on purpose: positional/optional loggers in `ContextBuilder`, `AggregatoreDati`, `EmailBatchService`, `DocumentBatchService`, `EmailRetryService`, `boxes` and the import strategies (constructed bare in many tests; optional-by-design).

### R-14 · Application → GLF I/O types in strategy constructors — decided

Accepted as-is (types only), per the recommendation: no strategy needs an offline fake. Revisit if one does.

### R-15 · Exact GLF contract — done (ratchet + real drifts fixed)

`test/types/glf-api.contract.ts` checks member **signatures** as well as names (`NoNewDrift`; generic classes compared instantiated with `Record<string, unknown>`). Drifts went from 109 members / 37 classes to 61 / 18 by correcting the declarations to the published signatures (RoleResolution actors/routing/sources, `Delegation*`, `Scope`, Projection*, `PluralizeFilter`, `JobRunnerService`/`JobDefinitionRegistry`, `StepExecutionResult`/`Record`, `DocumentBuilder` as interface; shared data types now alias `vendor/types` directly).

What is left in the `Known` lists is deliberate narrowing (ALDO is more precise than the opaque published types): GAS I/O wrappers (Drive, Permission, Mail, Spreadsheet, Document, `TableService` rows, `Import*`, `ContentComposer`), typed `PipelineContext.get/set<T>` (cascades into `Step`/`Pipeline`), `Entity.id: string | null` (cascades into `Repository`), `UtilsService.capitalize*`. Removing one means deleting it from its list.

### R-19 · GAS global export boilerplate — decided: keep `Object.assign`

Done: ambient `declare function` blocks live in `types/aldo-globals.d.ts`; every `(globalThis as any).x = x` is now `Object.assign(globalThis, {…})`. `export {…}` + gas-webpack-plugin was tried and reverted (Jest cannot see the globals; needs a live GAS check and a rewritten `test/unit/index.test.ts`).

### R-20 · Decisions and live verification

- **Run live (not possible offline):** online batches 1→4 (`push:testing`), now including the legacy email/import scenarios (111 total); the historical-year path through `AnnoStorico.repos`; a production-bundle smoke run (`gaslibs.production.Code.js`).
- **G-1 decided (status quo):** `params.run` stays in GLF unused by ALDO; revisit if `EmailBatchService` quota-suspend moves onto JobRunnerLib. Original question: **Decide G-1 (JobRunnerLib `params.run`):** implemented and tested in GLF but unused by ALDO, because `EmailBatchService`'s quota-suspend restart re-seeds `resumeState` outside JobRunnerLib. Either route that restart through JobRunnerLib and adopt `params.run` in `JobRunTracker`, or drop the feature from GLF.
- **G-10 decided (status quo):** keep both bundles (cost: longer `refresh:vendor`). Original question: **Decide G-10 value:** the lean (no test framework) bundle is only ~14 KB smaller than the full one; keeping two bundles lengthens `refresh:vendor`. Keep or revert to one bundle.
- **Housekeeping:** done (`scripts/email-examples/generate.test.ts` fixed; `README.md` now describes both vendor bundles).
