# MAKE_BETTER_CODE — ALDO (SGSA): remaining work

Updated 2026-12-20 after the first implementation round. The completed items were removed; the open ones were renamed **R-01 … R-20** and grouped by theme. Old IDs from the previous report are given as `(was P-xx)` so git history stays searchable.

Each item shows the principle it serves (KISS / DRY / SOLID), where it lives, the change, and the expected gain. Everything is **ALDO-local** (SGSA-specific) unless it says otherwise. Per `CLAUDE.md`, anything that would reimplement GasLibraryFactory logic must be asked about first.

## What is already done (not tracked below)

- GLF extensions G-1…G-10 (committed in `GasLibraryFactory`, vendored in `vendor/`, two bundles: full and `--test-framework=false` for production) and their adoption in ALDO (`CellValueCoercion.parseJson/toText`, `TypeGuards`, `RegexUtils`, `splitCsvList`, `BaseError.messageOf`, `utils.uncapitalize/capitalizeWords/parseDateWithFormat`).
- `JobRunTracker` shared by the five batch services; `LazyRef` caches; persona/VM mappers; `emptyTech`; small DRY fixes.
- Layering: `schema`/`validationRules`/`syntheticPrincipals`/`RowScopeExpansion` in `domain/`; all ports in `application/ports/` (UI port in `presentation/ports.ts`); per-year repositories via `AnnoStorico.repos`; `AggregatoreDati` injected; `AlberoCartelle` in `application/`; `shouldGenerate`/`resolveTemplateId` on the entity; `Bootstrap` split into `register*` functions; `creaHandlersInfra` split into module-level handlers.
- Guardrails: `npm run lint` now also runs `quality:dead` (knip) and `quality:deps` (dependency-cruiser, 0 violations, 0 cycles); `quality:dup` (jscpd, threshold 3%, now 2.6%); sonarjs rules as warnings; per-layer GLF I/O ban in `application/` (ESLint); global-name collision test; vendored GLF commit recorded in `vendor/VERSION`.
- Legacy email/import E2E scenarios registered in online batches 2 and 3 (111 scenarios).

## Current numbers (baseline for the open work)

| Metric | Value |
|---|---|
| Duplicated lines (`src/`, production + onlinetests) | 952 (2.59%), 80 clones (`npm run quality:dup`) |
| Layer violations / cycles | 0 / 0 |
| Cognitive-complexity warnings (>15) | 17 functions (see section B) |
| Other sonar warnings | 3 `different-types-comparison` (type lies, see R-12), 2 `void-use` |

## Suggested order

| Step | Items | Why |
|---|---|---|
| 1 | R-01, R-02, R-03 | Biggest DRY wins in the batch/generation services, covered by the existing unit suite. |
| 2 | R-04, R-05, R-06 | Small, local DRY changes. |
| 3 | R-07…R-12 | Complexity work; each fix removes sonar warnings, so `lint` shows progress. |
| 4 | R-13, R-14 | Composition root cleanup. |
| 5 | R-15 | Contract hardening (independent, can run any time). |
| 6 | R-16, R-17, R-18 | onlinetests hygiene; needs a live `push:testing` run. |
| 7 | R-19 | Build-output change; last, needs `test:build` and a live GAS check. |
| 8 | R-20 | Decisions and live verification. |

---

## A. Duplication (DRY)

### R-01 · Table-driven document batch axes (was P-02) · DRY/OCP

**Where:** `DocumentBatchService.ts`: `generatePiani`, `generateDocentiClasseMateria`, `generateClassiMateria`, `generateClasseDocente`, `generateDocenti`, `generateAlunni`, `generateDipartimenti`, `generateClassi`. Each one computes targets, or restores them from a resume key, then runs `runBatchJob(iterateTargets(…))`.

**Change:** one spec per `GeneratoreAxis` and one generic generator:

```ts
interface AxisSpec<T> {
  resumeKey: keyof BatchResumeState;
  legacyResumeKey?: keyof BatchResumeState;  // docenteClasseMateriaTargets ?? docenteMateriaTargets
  compute(config: ConfigurazioneDocumento): T[];
  key(t: T): string;
  generate(t: T, confDocId: string): DocumentGenerationResult;
  guard?(config: ConfigurazioneDocumento): void;   // e.g. PIANO_PERS type check
}
private readonly axes: Record<GeneratoreAxis, AxisSpec<any>> = { … };
private *generateAxis<T>(spec: AxisSpec<T>, …): Generator<…> { /* one copy of today's body */ }
```

Bundle `iterateTargets`' 10 parameters and `runBatchJob`'s 8 into one `BatchRun` object (`{jobId, confDocId, resume, processed, errori}`).

**Gain:** about 300 lines removed; a new axis is one table entry.

### R-02 · `DocumentGenerationService`: one config loader, one CDU builder (was P-03) · DRY

`DocumentGenerationService.ts` repeats `this.db.table(TABLE.CONF_DOC).find(...)` + `ConfigurazioneDocumento.fromData(row)` four times, and the `contextBuilder.build({ now, configurazioneId, esecuzioneId: '', tipoOperazione: 'GENERAZIONE_DOCUMENTO', … }, recipe(…, recipeOptionsFromParametri(config)))` call four times.

**Change:** `private loadConfDoc(id): { row, config }` and `private buildCdu(config, confDocId, recipeName, params)`. Keep the raw `row` (the transactional pipeline still reads it), so do not switch to a repository lookup unless the pipeline reads the entity.

**Gain:** about 40 lines; one place where config is resolved.

### R-03 · Shared pipeline context accessors and a `PostProcessStep` base (was P-05) · DRY

**Where:** `pipelines/documentSteps.ts` and `pipelines/emailSteps.ts` each define `cfg`, `cdu`, `cduRecord` and a `ctx.get(...) === true` gate. The two post-process steps share the JSON parse of `POST_PROCESSO`, the `eseguiAzioni` call, the two `setResult` calls and an identical `_getLogDetails`.

**Change:**

```ts
// application/pipelines/ctx.ts
export const ctxGet = <T>(key: string) => (ctx: PipelineContext): T => ctx.get<T>(key)!;
export const cfg = ctxGet<Row>('config');
export const cdu = ctxGet<Cdu>('cdu');
export const cduRecord = (ctx: PipelineContext) => cdu(ctx) as unknown as Record<string, unknown>;
export const gate = (key: string) => (ctx: PipelineContext) => ctx.get(key) === true;
```

Add an abstract `PostProcessStep` that owns parse → `eseguiAzioni` → `setResult` → `_getLogDetails`. Subclasses supply the column, the extra `handlers` (`AGGIORNA_PERMESSI_STORICI` for documents) and the post-save hook (`this.db.save()` for email).

**Gain:** about 60 lines; shrinks two of the largest files.

### R-04 · One alunno VM base mapper (was P-06) · DRY

`providers/AlunnoProvider.ts` and `providers/StudentiProvider.ts` build the same `AlunnoVM` skeleton: `classe.indirizzo` block, religion flags, rappresentante flags, `presenza`, `curriculumDescrizione` (with a nested template literal).

**Change:** `mappers/alunnoVmMapper.ts` with `buildAlunnoVmBase(alunno, classe, indirizzo, curriculum)`; each provider spreads it and overrides `isBes`/`isDsa`, `presenza.annoPrecedente`, `carenze`, `piani`.

**Gain:** about 45 lines, and the two views of a student can no longer drift (today `isBes` is hard-coded `false` in focus and computed in the roster).

### R-05 · Classroom documents provider pair (was P-16) · DRY

`DocumentiClasseProvider.ts` and `PianiPersClasseProvider.ts` share the same storico/elenco assembly. Move it into `mappers/documentoVmMapper.ts`, which already holds `buildDocumentoLogVm`.

### R-06 · `AggregatoreDati` per-scope methods (was P-17) · DRY/KISS

`documentiPerClasse/Utente/Dipartimento` and `cartellePerClasse/Utente/Dipartimento`: six methods that differ only in the source (`allDocumenti`/`allCartelle`) and the predicate. Add one `perScope<T>(source, scope, filtri)` and keep the six public names as one-line delegations if callers need them. Also fixes the sonar `different-types-comparison` warning in this file (`!== null` on a non-null type).

---

## B. Complexity (KISS / SRP)

Current hotspots from `npx eslint src` (cognitive complexity, limit 15):

| Function | cc | Item |
|---|---|---|
| `boxes.ts` `renderBoxes` (~line 722) | 44 | R-09 |
| `FiltriSorgente.ts` `parseCriteria` | 40 | R-10 |
| `EmailBatchService.ts` `batchSendHandler` | 34 | R-07 |
| `emailSteps.ts` (~line 770) | 29 | R-12 |
| `RowScopeExpansion.ts` `nominalPairsForAnchor` | 29 | R-12 |
| `onlinetests/checks/e2eScenarioChecks.ts` (3 functions) | 28 / 29 / 17 | R-18 |
| `SharedTestDatabaseBuilder.ts` (~line 537) | 24 | R-17 |
| `ClasseRepository.ts` (~line 100) | 23 | R-12 |
| `ActionBatchService.ts` `eseguiAzione` | 21 | R-08 |
| `onlinetests/index.ts` (~line 480) | 19 | R-16 |
| `ConfigurazioneDocumento.ts` constructor | 18 | R-12 |
| `boxes.ts` (~line 600), `azioniInfra.ts` (2 helpers) | 17 / 16 / 17 | R-09, R-12 |

### R-07 · `EmailBatchService.batchSendHandler` and `DocumentBatchService.batchGenerateHandler` (was P-31)

After R-01, what remains is "resolve config → enumerate or restore targets → loop → summarize". Extract `restoreOrEnumerate()` and `summarize()`. The quota suspension (`suspendForQuota`) already has its own method.

### R-08 · `ActionBatchService.eseguiAzione` and `targetsPerAsse` (was P-32)

Split per action family (DB-only vs Drive) and reuse `axisTargets` instead of the local switch in `targetsPerAsse`.

### R-09 · `boxes.renderBoxes` (8 parameters) and `boxes.ts` overall (was P-33)

Collect the 8 parameters into one `RenderBoxesInput`. `boxes.ts` (~900 lines) mixes four concerns: HTML templates (`render*Box`), data aggregation (`aggregaDati`), source resolution (`resolveSourceItems`, `sourceMethodsFor`), config resolution (`resolveBoxConfigurations`). Split along those seams into `boxes/templates.ts`, `boxes/data.ts`, `boxes/index.ts`. No new abstractions.

### R-10 · `FiltriSorgente.parseCriteria` (was P-34)

Three linear scans in loops: the `allowedKeys(...).includes(k)` checks become `Set` lookups built once per entity. Move the recursive `not` branch into its own function.

### R-11 · `validationRules.regoleValidazione` (214 lines) and `messaggioErrore` (was P-35)

`regoleValidazione` is mostly a data table: turn inline lambdas into named rule builders (`fk`, `enumRule`, `json`, `required` exist; finish the job). `messaggioErrore` becomes a `Record<ViolationType, (v) => string>`.

### R-12 · Remaining items above the cognitive limit, plus sonar leftovers (was P-36, P-37)

- Early returns and extracted loop bodies for: `ClasseRepository` (cc 23), `RowScopeExpansion.nominalPairsForAnchor` (29), `emailSteps.ts` (29), `ConfigurazioneDocumento` constructor (18), `azioniInfra.allineaTarget` and the `riallineaPermessiDaConf` handler (16/17), `LockDocumentsService.bloccaTutti`, `EmailNotificationService.enumerateTargets`, `ImportRecipeMapper.buildSource`.
- `sonarjs/different-types-comparison` warnings (`emailSteps.ts` ×2, `AggregatoreDati.ts`, `onlinetests/index.ts`) point at **type lies**, not safe deletions: `ctx.get<string>('testEmail')` really is `null` at runtime, so removing the `=== null` check breaks tests. Fix the declared types (`string | null`), then the checks stop being flagged.
- `AldoTeachingResolutionConfig.ts` `void context; void asOfDate;`: the `_` prefix fails `no-unused-vars` (the TS config has no ignore pattern). Either allow `^_` in the TS rule config or keep the `void`s and disable `sonarjs/void-use` there.

---

## C. Composition root and contracts

### R-13 · Composition cleanup (was P-26 second half, P-71)

- `config/ApplicationComposition.ts` (`contextDependencies`, `composeEmailNotificationService`, `composeRisolutoreRuoliDependencies`) still builds its own repositories, separate from the ones `Bootstrap` registers. Add one `registerRepositories(c, db)` used by both paths so each repository is built once.
- GLF services built outside the root: `new LoggerService()` appears ~31 times (15 as default parameters) — make the parameters required, since the container already passes a logger. `new ExpressionEngineService(...)` appears in `ElencoMaterieConPermessi.ts`, `TeachingCouncilProjection.ts`, `RisolutoreRuoliService.ts`: build one in the root and inject it (`CollectionProjector` needs the raw engine, not `IExpressionEngine`).
- Add `openSheetDb(spreadsheetId, verifyTables)` in `config/` and use it for the master DB, the current-year DB (`initAldo`), `MasterStoricoDatabaseProvider` and `onlinetests/index.ts`: removes 3 copies of the 5-argument `DatabaseService` wiring.

### R-14 · Remaining application → GLF I/O coupling (was P-70 follow-up)

The ESLint rule bans GLF I/O wrappers as **values** in `application/`. Strategies (`SheetMaterie*GeneratorStrategy`, `DocumentoConTabelleImportateGeneratorStrategy`, `CustomSourceStrategies`) still receive `SpreadsheetService`/`DriveService` instances as constructor parameters typed with the GLF classes. Decide: accept as-is (types only), or introduce ports (`ISpreadsheetFacade`, …) the way Drive/Gmail have. Recommendation: accept as-is unless a strategy needs an offline fake.

### R-15 · Exact GLF contract (was P-72, partial)

`types/gaslibs/index.d.ts` (≈1,930 lines) is hand-written and `test/types/glf-api.contract.ts` compares member **names** only. A trial signature check (`Declared[K] extends Published[K]`) found roughly 40 real drifts (e.g. `LoggerService`, `ExpressionEngineService.evaluate`, `Repository`, `*Registry`, `DatabaseService`, `DriveService`, `Pipeline/Step`, `RoleResolution` sources, `UtilsService.uniqBy`, `MailService`, `SpreadsheetService`), so it was reverted.

**Change (pick one):**
1. Replace the hand-written runtime declarations with aliases to the vendored types, one line per symbol ALDO uses (`type CU = typeof import('../../vendor/types/CoreUtilsLib/index'); const LazyRef: CU['LazyRef']; …`). File shrinks to ~250 lines, signatures exact by construction. Cost: ALDO sees GLF's full surface (no narrowing); ports owned by ALDO already live in `application/ports/`.
2. Keep the hand-written file, add the signature check, and fix the ~40 drifts one by one; add the used-but-unchecked declarations (`slotCompatible`, `pairsOverlap`, `groupMateriaEntriesBySlot`, `QueuePersistenceHandler`, `ImportCheckpoint`, `MailSendOptions`, `SheetTableService`).

Either way: declare `DocumentBuilder` as an `interface` (it is not a runtime global), delete the unused `DocumentStructureElement` and the now-unused `JobRunAccounting` declaration, and update the contract test when GLF classes are renamed.

---

## D. onlinetests hygiene

### R-16 · `onlinetests/index.ts` boot boilerplate (was P-50) · DRY

`executePersistedDocumentiChecks`, `executePersistedEmailChecks` and the import/storico/jobRunner/ACL variants each repeat ~25 lines: read the master id property, check it, `readCurrentMasterConfig`, `resetAldo`, `initAldo`, register the interceptor, build the `FullOnlineTestSample` literal (≈150 lines in 11 clones).

**Change:** `bootPersistedSample(overrides): { container, sample }`; each `execute*` becomes `const { container, sample } = bootPersistedSample(o); register…(runner, container, sample, …)`. Build the blank sample with `sampleFromMaster(masterId, master)`.

### R-17 · Online test data builders (was P-52, remaining) · DRY

- `SampleDatabaseBuilder.ts` duplicates the header arrays in `data/SharedTestHeaders.ts`: import them.
- `SharedTestDatabaseBuilder.ts` (~1,570 lines, the largest file) has 12 internal clones of hand-built seed rows: add `row(overrides)` factories per table; also lowers its cc 24 function.
- (The `Seeders ↔ SharedTestDatabaseBuilder` cycle is already fixed via `data/MaterieRows.ts`.)

### R-18 · Online scenario checks (was P-51, P-52)

- `e2eScenarioChecks.ts` re-implements `SheetMaterieGeneratorStrategy.columnForId`. Export a pure `parseMateriaColumnId(id)` from the strategy module and import it, so a production regression is not mirrored by the test.
- `registerE2eScenarioChecks` (~800 lines, cc ≈129) and `contextEngineChecks.ts` (1,171 lines, 9 internal clones): split by scenario (`registerScenarioX(runner, ctx)`) and write repeated assertion sequences as `assertCouncil(scenario)` with a scenario table. This is test code but runs on every `push:testing`.

---

## E. Build output and follow-ups

### R-19 · GAS global export boilerplate (was P-27) · KISS — verify with `npm run test:build` + a live GAS run

- `src/index.ts` has ~21 `(globalThis as any).x = x` lines inside an `eslint-disable`, yet `webpack.config.cjs` already sets `autoGlobalExportsFiles: [src/index.ts]` (gas-webpack-plugin). Replace them with `export { initAldo, … } from './config/Bootstrap'` and drop the eslint-disable. **Risk:** the generated stubs must keep the same names; `test/build/**` checks the bundle shape.
- The 7 `src/entrypoints/EntryPoints_*.ts` files each repeat `declare function initAldo / creaJobRunner / avvia*DataDriven …`. Move the ambient declarations to one `types/aldo-globals.d.ts` (the files stay human-readable `.gs` scripts).
- The `(globalThis as any).menu_x = menu_x` blocks can each become one `Object.assign(globalThis, { menu_x, … })`; verify the build still detects the top-level function stubs, otherwise keep explicit assignments and type them via `aldo-globals.d.ts`.

### R-20 · Decisions and live verification

- **Run live (not possible offline):** online batches 1→4 (`push:testing`), now including the legacy email/import scenarios (111 total); the historical-year path through `AnnoStorico.repos`; a production-bundle smoke run (`gaslibs.production.Code.js`).
- **Decide G-1 (JobRunnerLib `params.run`):** implemented and tested in GLF but unused by ALDO, because `EmailBatchService`'s quota-suspend restart re-seeds `resumeState` outside JobRunnerLib. Either route that restart through JobRunnerLib and adopt `params.run` in `JobRunTracker`, or drop the feature from GLF.
- **Decide G-10 value:** the lean (no test framework) bundle is only ~14 KB smaller than the full one; keeping two bundles lengthens `refresh:vendor`. Keep or revert to one bundle.
- **Housekeeping:** `scripts/email-examples/generate.test.ts` (gitignored) imports the deleted `DocumentiStoricoProvider` — fix or delete; `README.md` still describes the old vendor layout (single bundle).
