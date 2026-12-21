// Check the ambient GAS API against the declarations emitted by the TypeScript GLF.
import type * as GoogleApiWrapper from '../../vendor/types/GoogleApiWrapper/index';
import type * as CoreUtilsLib from '../../vendor/types/CoreUtilsLib/index';
import type * as GasExpressionEngineLib from '../../vendor/types/GasExpressionEngineLib/index';
import type * as ContextEngine from '../../vendor/types/ContextEngine/index';
import type * as SheetDBLib from '../../vendor/types/SheetDBLib/index';
import type * as WorkspaceTemplateEngine from '../../vendor/types/WorkspaceTemplateEngine/index';
import type * as PipelineFramework from '../../vendor/types/PipelineFramework/index';
import type * as RoleResolutionLib from '../../vendor/types/RoleResolutionLib/index';
import type * as JobRunnerLib from '../../vendor/types/JobRunnerLib/index';
import type * as DomainRepositoryLib from '../../vendor/types/DomainRepositoryLib/index';
import type * as GasSchemaValidatorLib from '../../vendor/types/GasSchemaValidatorLib/index';
import type * as GasDataImporter from '../../vendor/types/GasDataImporter/index';
import type * as ComposableContentLib from '../../vendor/types/ComposableContentLib/index';
import type * as GasOnlineTestFramework from '../../vendor/types/GasOnlineTestFramework/index';

type Assert<T extends true> = T;
type ConstructorShape = { prototype: object };
type MissingMembers<Declared extends ConstructorShape, Published extends ConstructorShape> =
  | Exclude<keyof Declared, keyof Published>
  | Exclude<keyof Declared['prototype'], keyof Published['prototype']>;

type MissingApi = [
  MissingMembers<typeof LoggerService, typeof CoreUtilsLib.LoggerService>,
  MissingMembers<typeof HtmlSanitizer, typeof CoreUtilsLib.HtmlSanitizer>,
  MissingMembers<typeof PiiRedactor, typeof CoreUtilsLib.PiiRedactor>,
  MissingMembers<typeof LazyServiceContainer, typeof CoreUtilsLib.LazyServiceContainer>,
  MissingMembers<typeof LazyRef, typeof CoreUtilsLib.LazyRef>,
  MissingMembers<
    typeof ExpressionEngineService,
    typeof GasExpressionEngineLib.ExpressionEngineService
  >,
  MissingMembers<typeof ProviderRegistry, typeof ContextEngine.ProviderRegistry>,
  MissingMembers<typeof InterceptorRegistry, typeof ContextEngine.InterceptorRegistry>,
  MissingMembers<typeof ContextInterceptor, typeof ContextEngine.ContextInterceptor>,
  MissingMembers<typeof ContextAssembler, typeof ContextEngine.ContextAssembler>,
  MissingMembers<typeof ProjectionRegistry, typeof ContextEngine.ProjectionRegistry>,
  MissingMembers<typeof CollectionProjector, typeof ContextEngine.CollectionProjector>,
  MissingMembers<
    typeof CollectionProjectionInterceptor,
    typeof ContextEngine.CollectionProjectionInterceptor
  >,
  MissingMembers<typeof CollectionProjectionError, typeof ContextEngine.CollectionProjectionError>,
  MissingMembers<typeof DatabaseService, typeof SheetDBLib.DatabaseService>,
  MissingMembers<typeof TableService, typeof SheetDBLib.TableService>,
  MissingMembers<typeof DriveService, typeof GoogleApiWrapper.DriveService>,
  MissingMembers<typeof PermissionService, typeof GoogleApiWrapper.PermissionService>,
  MissingMembers<typeof Mustache, typeof WorkspaceTemplateEngine.Mustache>,
  MissingMembers<typeof PluralizeFilter, typeof WorkspaceTemplateEngine.PluralizeFilter>,
  MissingMembers<typeof PlaceholderService, typeof WorkspaceTemplateEngine.PlaceholderService>,
  MissingMembers<typeof PipelineContext, typeof PipelineFramework.PipelineContext>,
  MissingMembers<typeof Step, typeof PipelineFramework.Step>,
  MissingMembers<typeof Pipeline, typeof PipelineFramework.Pipeline>,
  MissingMembers<typeof StepExecutionError, typeof PipelineFramework.StepExecutionError>,
  MissingMembers<typeof Delegation, typeof RoleResolutionLib.Delegation>,
  MissingMembers<typeof DelegationChain, typeof RoleResolutionLib.DelegationChain>,
  MissingMembers<typeof Scope, typeof RoleResolutionLib.Scope>,
  MissingMembers<
    typeof InMemoryDelegationSource,
    typeof RoleResolutionLib.InMemoryDelegationSource
  >,
  MissingMembers<typeof Actor, typeof RoleResolutionLib.Actor>,
  MissingMembers<typeof RoutingResult, typeof RoleResolutionLib.RoutingResult>,
  MissingMembers<typeof RoutingResolver, typeof RoleResolutionLib.RoutingResolver>,
  MissingMembers<typeof AssignmentSlot, typeof RoleResolutionLib.AssignmentSlot>,
  MissingMembers<typeof AssignmentCandidate, typeof RoleResolutionLib.AssignmentCandidate>,
  MissingMembers<typeof AssignmentOverride, typeof RoleResolutionLib.AssignmentOverride>,
  MissingMembers<typeof ResolutionPolicy, typeof RoleResolutionLib.ResolutionPolicy>,
  MissingMembers<typeof ResolutionTrace, typeof RoleResolutionLib.ResolutionTrace>,
  MissingMembers<
    typeof EffectiveAssignmentResult,
    typeof RoleResolutionLib.EffectiveAssignmentResult
  >,
  MissingMembers<typeof AssignmentSource, typeof RoleResolutionLib.AssignmentSource>,
  MissingMembers<
    typeof InMemoryAssignmentSource,
    typeof RoleResolutionLib.InMemoryAssignmentSource
  >,
  MissingMembers<
    typeof EffectiveAssignmentSource,
    typeof RoleResolutionLib.EffectiveAssignmentSource
  >,
  MissingMembers<typeof OverrideSource, typeof RoleResolutionLib.OverrideSource>,
  MissingMembers<typeof ActorSource, typeof RoleResolutionLib.ActorSource>,
  MissingMembers<typeof WideRowAssignmentSource, typeof RoleResolutionLib.WideRowAssignmentSource>,
  MissingMembers<typeof MappedOverrideSource, typeof RoleResolutionLib.MappedOverrideSource>,
  MissingMembers<typeof MappedDelegationSource, typeof RoleResolutionLib.MappedDelegationSource>,
  MissingMembers<
    typeof CompositeAssignmentSource,
    typeof RoleResolutionLib.CompositeAssignmentSource
  >,
  MissingMembers<
    typeof EffectiveAssignmentResolver,
    typeof RoleResolutionLib.EffectiveAssignmentResolver
  >,
  MissingMembers<typeof RoleResolutionError, typeof RoleResolutionLib.RoleResolutionError>,
  MissingMembers<
    typeof MalformedAssignmentSlotError,
    typeof RoleResolutionLib.MalformedAssignmentSlotError
  >,
  MissingMembers<
    typeof DuplicateAssignmentSlotError,
    typeof RoleResolutionLib.DuplicateAssignmentSlotError
  >,
  MissingMembers<
    typeof InconsistentAssignmentOverrideError,
    typeof RoleResolutionLib.InconsistentAssignmentOverrideError
  >,
  MissingMembers<
    typeof AmbiguousAssignmentOverrideError,
    typeof RoleResolutionLib.AmbiguousAssignmentOverrideError
  >,
  MissingMembers<
    typeof AssignmentActorNotFoundError,
    typeof RoleResolutionLib.AssignmentActorNotFoundError
  >,
  MissingMembers<
    typeof OverlappingDelegationError,
    typeof RoleResolutionLib.OverlappingDelegationError
  >,
  MissingMembers<typeof UtilsService, typeof GoogleApiWrapper.UtilsService>,
  MissingMembers<typeof DateRange, typeof CoreUtilsLib.DateRange>,
  MissingMembers<typeof JobDefinitionRegistry, typeof JobRunnerLib.JobDefinitionRegistry>,
  MissingMembers<typeof JobRunnerService, typeof JobRunnerLib.JobRunnerService>,
  MissingMembers<typeof Entity, typeof DomainRepositoryLib.Entity>,
  MissingMembers<typeof Repository, typeof DomainRepositoryLib.Repository>,
  MissingMembers<typeof Specification, typeof DomainRepositoryLib.Specification>,
  MissingMembers<typeof EqualityFieldSpec, typeof DomainRepositoryLib.EqualityFieldSpec>,
  MissingMembers<typeof FieldSpecification, typeof DomainRepositoryLib.FieldSpecification>,
  MissingMembers<typeof FunctionSpecification, typeof DomainRepositoryLib.FunctionSpecification>,
  MissingMembers<typeof CompositeSpecification, typeof DomainRepositoryLib.CompositeSpecification>,
  MissingMembers<
    typeof EntityNotFoundException,
    typeof DomainRepositoryLib.EntityNotFoundException
  >,
  MissingMembers<typeof MailService, typeof GoogleApiWrapper.MailService>,
  MissingMembers<typeof SpreadsheetService, typeof GoogleApiWrapper.SpreadsheetService>,
  MissingMembers<typeof DocumentService, typeof GoogleApiWrapper.DocumentService>,
  MissingMembers<typeof UtilitiesService, typeof GoogleApiWrapper.UtilitiesService>,
  MissingMembers<typeof UserService, typeof GoogleApiWrapper.UserService>,
  MissingMembers<typeof ServiceFactory, typeof GoogleApiWrapper.ServiceFactory>,
  MissingMembers<typeof DatasetValidator, typeof GasSchemaValidatorLib.DatasetValidator>,
  MissingMembers<typeof ImportConfiguration, typeof GasDataImporter.ImportConfiguration>,
  MissingMembers<typeof ImportEngine, typeof GasDataImporter.ImportEngine>,
  MissingMembers<typeof ImportError, typeof GasDataImporter.ImportError>,
  MissingMembers<typeof SourceError, typeof GasDataImporter.SourceError>,
  MissingMembers<typeof SourceStrategy, typeof GasDataImporter.SourceStrategy>,
  MissingMembers<typeof SheetByIdStrategy, typeof GasDataImporter.SheetByIdStrategy>,
  MissingMembers<typeof BlockDataContext, typeof ComposableContentLib.BlockDataContext>,
  MissingMembers<typeof HtmlRenderer, typeof ComposableContentLib.HtmlRenderer>,
  MissingMembers<typeof RendererRegistry, typeof ComposableContentLib.RendererRegistry>,
  MissingMembers<typeof ContentBlock, typeof ComposableContentLib.ContentBlock>,
  MissingMembers<typeof SimpleContentBlock, typeof ComposableContentLib.SimpleContentBlock>,
  MissingMembers<typeof BlockRegistry, typeof ComposableContentLib.BlockRegistry>,
  MissingMembers<typeof CompositionRecipe, typeof ComposableContentLib.CompositionRecipe>,
  MissingMembers<typeof ContentComposer, typeof ComposableContentLib.ContentComposer>,
  MissingMembers<typeof EnhancedTestRunner, typeof GasOnlineTestFramework.EnhancedTestRunner>,
  MissingMembers<typeof SmartAssert, typeof GasOnlineTestFramework.SmartAssert>,
  MissingMembers<typeof TestContext, typeof GasOnlineTestFramework.TestContext>,
  MissingMembers<
    typeof SampleSpreadsheetBuilder,
    typeof GasOnlineTestFramework.SampleSpreadsheetBuilder
  >,
  Exclude<keyof DocumentBuilder, keyof ReturnType<GoogleApiWrapper.DocumentService['document']>>
];

export type GlfApiContract = Assert<[MissingApi[number]] extends [never] ? true : false>;

// --- Signature ratchet -------------------------------------------------------
// `MissingApi` above compares member NAMES only. `SignatureDrift` also requires the published
// member type to be assignable to ALDO's declared one (generic classes are compared with their
// type parameters erased). Members listed in the `Known` unions are drifts that existed when
// this check was added: new drifts fail, and fixing one means deleting it from its list.
// What remains is deliberate narrowing, not a bug: ALDO declares precise shapes where the published
// types are opaque (`object[]`, native `File`/`Folder`, `unknown`): GAS I/O wrappers (Drive,
// Permission, Mail, Spreadsheet, Document, TableService rows, Import*, ContentComposer), the
// typed `PipelineContext.get/set<T>` accessors (which also cascade into Step/Pipeline),
// `Entity.id: string | null` (cascades into Repository) and `UtilsService.capitalize*` (string in,
// string out). Generic classes are compared instantiated with `Record<string, unknown>`.
type AnyCtor = abstract new (...args: any) => any;
type SignatureDrift<D extends AnyCtor, P extends AnyCtor> = {
  [
    K in keyof InstanceType<D> & keyof InstanceType<P>
  ]: InstanceType<P>[K] extends InstanceType<D>[K] ? never : K;
}[keyof InstanceType<D> & keyof InstanceType<P>];
type NoNewDrift<D extends AnyCtor, P extends AnyCtor, Known extends PropertyKey = never> = [
  Exclude<SignatureDrift<D, P>, Known>
] extends [never]
  ? true
  : Exclude<SignatureDrift<D, P>, Known>;

type SignatureApi = [
  Assert<NoNewDrift<typeof LoggerService, typeof CoreUtilsLib.LoggerService>>,
  Assert<NoNewDrift<typeof HtmlSanitizer, typeof CoreUtilsLib.HtmlSanitizer>>,
  Assert<NoNewDrift<typeof PiiRedactor, typeof CoreUtilsLib.PiiRedactor>>,
  Assert<NoNewDrift<typeof LazyServiceContainer, typeof CoreUtilsLib.LazyServiceContainer>>,
  Assert<NoNewDrift<typeof LazyRef, typeof CoreUtilsLib.LazyRef>>,
  Assert<
    NoNewDrift<
      typeof ExpressionEngineService,
      typeof GasExpressionEngineLib.ExpressionEngineService
    >
  >,
  Assert<NoNewDrift<typeof ProviderRegistry, typeof ContextEngine.ProviderRegistry>>,
  Assert<NoNewDrift<typeof InterceptorRegistry, typeof ContextEngine.InterceptorRegistry>>,
  Assert<NoNewDrift<typeof ContextInterceptor, typeof ContextEngine.ContextInterceptor>>,
  Assert<NoNewDrift<typeof ContextAssembler, typeof ContextEngine.ContextAssembler>>,
  Assert<NoNewDrift<typeof ProjectionRegistry, typeof ContextEngine.ProjectionRegistry>>,
  Assert<NoNewDrift<typeof CollectionProjector, typeof ContextEngine.CollectionProjector>>,
  Assert<
    NoNewDrift<
      typeof CollectionProjectionInterceptor,
      typeof ContextEngine.CollectionProjectionInterceptor
    >
  >,
  Assert<
    NoNewDrift<typeof CollectionProjectionError, typeof ContextEngine.CollectionProjectionError>
  >,
  Assert<NoNewDrift<typeof DatabaseService, typeof SheetDBLib.DatabaseService, 'tables'>>,
  Assert<
    NoNewDrift<
      typeof TableService,
      typeof SheetDBLib.TableService<Record<string, unknown>>,
      'insertRow' | 'defineVirtualColumn' | 'setPrimaryKey' | 'createIndex'
    >
  >,
  Assert<
    NoNewDrift<
      typeof DriveService,
      typeof GoogleApiWrapper.DriveService,
      | 'deleteFiles'
      | 'copyFiles'
      | 'getFileByIdStandard'
      | 'getFiles'
      | 'searchFiles'
      | 'getFileOwnerEmail'
    >
  >,
  Assert<
    NoNewDrift<
      typeof PermissionService,
      typeof GoogleApiWrapper.PermissionService,
      'getPermissions' | 'shareWithUsers' | 'removeAccess' | 'changeRolesByPermissionId'
    >
  >,
  Assert<NoNewDrift<typeof Mustache, typeof WorkspaceTemplateEngine.Mustache>>,
  Assert<NoNewDrift<typeof PluralizeFilter, typeof WorkspaceTemplateEngine.PluralizeFilter>>,
  Assert<NoNewDrift<typeof PlaceholderService, typeof WorkspaceTemplateEngine.PlaceholderService>>,
  Assert<
    NoNewDrift<
      typeof PipelineContext,
      typeof PipelineFramework.PipelineContext<Record<string, unknown>>,
      'set' | 'get' | 'requestStop'
    >
  >,
  Assert<
    NoNewDrift<
      typeof Step,
      typeof PipelineFramework.Step<Record<string, unknown>>,
      'logger' | 'execute' | 'shouldExecute'
    >
  >,
  Assert<
    NoNewDrift<
      typeof Pipeline,
      typeof PipelineFramework.Pipeline<Record<string, unknown>>,
      | 'execute'
      | 'beforeStep'
      | 'afterStep'
      | 'onError'
      | 'onComplete'
      | 'getSteps'
      | 'addStep'
      | 'clearSteps'
    >
  >,
  Assert<NoNewDrift<typeof StepExecutionError, typeof PipelineFramework.StepExecutionError>>,
  Assert<NoNewDrift<typeof Delegation, typeof RoleResolutionLib.Delegation>>,
  Assert<NoNewDrift<typeof DelegationChain, typeof RoleResolutionLib.DelegationChain>>,
  Assert<NoNewDrift<typeof Scope, typeof RoleResolutionLib.Scope>>,
  Assert<
    NoNewDrift<typeof InMemoryDelegationSource, typeof RoleResolutionLib.InMemoryDelegationSource>
  >,
  Assert<NoNewDrift<typeof Actor, typeof RoleResolutionLib.Actor>>,
  Assert<NoNewDrift<typeof RoutingResult, typeof RoleResolutionLib.RoutingResult>>,
  Assert<NoNewDrift<typeof RoutingResolver, typeof RoleResolutionLib.RoutingResolver>>,
  Assert<NoNewDrift<typeof AssignmentSlot, typeof RoleResolutionLib.AssignmentSlot>>,
  Assert<NoNewDrift<typeof AssignmentCandidate, typeof RoleResolutionLib.AssignmentCandidate>>,
  Assert<NoNewDrift<typeof AssignmentOverride, typeof RoleResolutionLib.AssignmentOverride>>,
  Assert<NoNewDrift<typeof ResolutionPolicy, typeof RoleResolutionLib.ResolutionPolicy>>,
  Assert<NoNewDrift<typeof ResolutionTrace, typeof RoleResolutionLib.ResolutionTrace>>,
  Assert<
    NoNewDrift<typeof EffectiveAssignmentResult, typeof RoleResolutionLib.EffectiveAssignmentResult>
  >,
  Assert<NoNewDrift<typeof AssignmentSource, typeof RoleResolutionLib.AssignmentSource>>,
  Assert<
    NoNewDrift<typeof InMemoryAssignmentSource, typeof RoleResolutionLib.InMemoryAssignmentSource>
  >,
  Assert<
    NoNewDrift<typeof EffectiveAssignmentSource, typeof RoleResolutionLib.EffectiveAssignmentSource>
  >,
  Assert<NoNewDrift<typeof OverrideSource, typeof RoleResolutionLib.OverrideSource>>,
  Assert<NoNewDrift<typeof ActorSource, typeof RoleResolutionLib.ActorSource>>,
  Assert<
    NoNewDrift<typeof WideRowAssignmentSource, typeof RoleResolutionLib.WideRowAssignmentSource>
  >,
  Assert<NoNewDrift<typeof MappedOverrideSource, typeof RoleResolutionLib.MappedOverrideSource>>,
  Assert<
    NoNewDrift<typeof MappedDelegationSource, typeof RoleResolutionLib.MappedDelegationSource>
  >,
  Assert<
    NoNewDrift<typeof CompositeAssignmentSource, typeof RoleResolutionLib.CompositeAssignmentSource>
  >,
  Assert<
    NoNewDrift<
      typeof EffectiveAssignmentResolver,
      typeof RoleResolutionLib.EffectiveAssignmentResolver
    >
  >,
  Assert<NoNewDrift<typeof RoleResolutionError, typeof RoleResolutionLib.RoleResolutionError>>,
  Assert<
    NoNewDrift<
      typeof MalformedAssignmentSlotError,
      typeof RoleResolutionLib.MalformedAssignmentSlotError
    >
  >,
  Assert<
    NoNewDrift<
      typeof DuplicateAssignmentSlotError,
      typeof RoleResolutionLib.DuplicateAssignmentSlotError
    >
  >,
  Assert<
    NoNewDrift<
      typeof InconsistentAssignmentOverrideError,
      typeof RoleResolutionLib.InconsistentAssignmentOverrideError
    >
  >,
  Assert<
    NoNewDrift<
      typeof AmbiguousAssignmentOverrideError,
      typeof RoleResolutionLib.AmbiguousAssignmentOverrideError
    >
  >,
  Assert<
    NoNewDrift<
      typeof AssignmentActorNotFoundError,
      typeof RoleResolutionLib.AssignmentActorNotFoundError
    >
  >,
  Assert<
    NoNewDrift<
      typeof OverlappingDelegationError,
      typeof RoleResolutionLib.OverlappingDelegationError
    >
  >,
  Assert<
    NoNewDrift<
      typeof UtilsService,
      typeof GoogleApiWrapper.UtilsService,
      'capitalize' | 'uncapitalize' | 'capitalizeWords'
    >
  >,
  Assert<NoNewDrift<typeof DateRange, typeof CoreUtilsLib.DateRange>>,
  Assert<NoNewDrift<typeof JobDefinitionRegistry, typeof JobRunnerLib.JobDefinitionRegistry>>,
  Assert<NoNewDrift<typeof JobRunnerService, typeof JobRunnerLib.JobRunnerService>>,
  Assert<NoNewDrift<typeof Entity, typeof DomainRepositoryLib.Entity, 'id'>>,
  Assert<
    NoNewDrift<
      typeof Repository,
      typeof DomainRepositoryLib.Repository,
      | 'find'
      | 'findById'
      | 'findAll'
      | 'save'
      | 'database'
      | 'findOne'
      | 'findByIdOrFail'
      | 'exists'
      | 'count'
      | 'saveMany'
    >
  >,
  Assert<NoNewDrift<typeof Specification, typeof DomainRepositoryLib.Specification>>,
  Assert<NoNewDrift<typeof EqualityFieldSpec, typeof DomainRepositoryLib.EqualityFieldSpec>>,
  Assert<NoNewDrift<typeof FieldSpecification, typeof DomainRepositoryLib.FieldSpecification>>,
  Assert<
    NoNewDrift<typeof FunctionSpecification, typeof DomainRepositoryLib.FunctionSpecification>
  >,
  Assert<
    NoNewDrift<typeof CompositeSpecification, typeof DomainRepositoryLib.CompositeSpecification>
  >,
  Assert<
    NoNewDrift<typeof EntityNotFoundException, typeof DomainRepositoryLib.EntityNotFoundException>
  >,
  Assert<
    NoNewDrift<
      typeof MailService,
      typeof GoogleApiWrapper.MailService,
      'send' | 'sendBatch' | 'searchMessages'
    >
  >,
  Assert<
    NoNewDrift<
      typeof SpreadsheetService,
      typeof GoogleApiWrapper.SpreadsheetService,
      'getSheetInfo' | 'updateRanges' | 'getProtectedRanges' | 'protectRanges' | 'createSpreadsheet'
    >
  >,
  Assert<
    NoNewDrift<
      typeof DocumentService,
      typeof GoogleApiWrapper.DocumentService,
      'scanDocumentStructure'
    >
  >,
  Assert<NoNewDrift<typeof UtilitiesService, typeof GoogleApiWrapper.UtilitiesService>>,
  Assert<NoNewDrift<typeof UserService, typeof GoogleApiWrapper.UserService>>,
  Assert<NoNewDrift<typeof ServiceFactory, typeof GoogleApiWrapper.ServiceFactory>>,
  Assert<NoNewDrift<typeof DatasetValidator, typeof GasSchemaValidatorLib.DatasetValidator>>,
  Assert<
    NoNewDrift<
      typeof ImportConfiguration,
      typeof GasDataImporter.ImportConfiguration,
      'getTransform' | 'getLoad'
    >
  >,
  Assert<
    NoNewDrift<
      typeof ImportEngine,
      typeof GasDataImporter.ImportEngine,
      'runImport' | 'runImportChunk'
    >
  >,
  Assert<NoNewDrift<typeof ImportError, typeof GasDataImporter.ImportError>>,
  Assert<NoNewDrift<typeof SourceError, typeof GasDataImporter.SourceError>>,
  Assert<NoNewDrift<typeof SourceStrategy, typeof GasDataImporter.SourceStrategy, 'extract'>>,
  Assert<NoNewDrift<typeof SheetByIdStrategy, typeof GasDataImporter.SheetByIdStrategy>>,
  Assert<NoNewDrift<typeof BlockDataContext, typeof ComposableContentLib.BlockDataContext>>,
  Assert<NoNewDrift<typeof HtmlRenderer, typeof ComposableContentLib.HtmlRenderer>>,
  Assert<NoNewDrift<typeof RendererRegistry, typeof ComposableContentLib.RendererRegistry>>,
  Assert<NoNewDrift<typeof ContentBlock, typeof ComposableContentLib.ContentBlock>>,
  Assert<NoNewDrift<typeof SimpleContentBlock, typeof ComposableContentLib.SimpleContentBlock>>,
  Assert<NoNewDrift<typeof BlockRegistry, typeof ComposableContentLib.BlockRegistry>>,
  Assert<NoNewDrift<typeof CompositionRecipe, typeof ComposableContentLib.CompositionRecipe>>,
  Assert<
    NoNewDrift<
      typeof ContentComposer,
      typeof ComposableContentLib.ContentComposer,
      'compose' | 'composeToString'
    >
  >,
  Assert<
    NoNewDrift<
      typeof EnhancedTestRunner,
      typeof GasOnlineTestFramework.EnhancedTestRunner,
      'register' | 'run'
    >
  >,
  Assert<NoNewDrift<typeof SmartAssert, typeof GasOnlineTestFramework.SmartAssert>>,
  Assert<NoNewDrift<typeof TestContext, typeof GasOnlineTestFramework.TestContext>>,
  Assert<
    NoNewDrift<
      typeof SampleSpreadsheetBuilder,
      typeof GasOnlineTestFramework.SampleSpreadsheetBuilder
    >
  >
];
export type { SignatureApi };
