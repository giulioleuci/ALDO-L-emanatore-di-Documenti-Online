describe('vendored GasLibraryFactory public API', () => {
  it('publishes the effective-assignment and collection-projection APIs', () => {
    const logger = new LoggerService();
    const slot = new AssignmentSlot({ dimensions: { channel: 'EMAIL', subject: 'S1' } });
    const candidate = new AssignmentCandidate({ id: 'base', actorId: 'teacher', slot });
    const override = new AssignmentOverride({
      id: 'override',
      previousActorId: 'teacher',
      nextActorId: 'substitute',
      slotScope: { subject: 'S1' },
      effectiveFrom: new Date('2026-01-10')
    });
    const policy = new ResolutionPolicy();
    const trace = new ResolutionTrace();
    const registry = new ProjectionRegistry();
    const projector = new CollectionProjector({ logger, registry });
    const interceptor = new CollectionProjectionInterceptor(logger, projector, {
      targetProviders: ['assignments'],
      targetPaths: ['items'],
      operations: [{ type: 'distinctBy', keys: ['id'] }]
    });

    expect(slot.matches({ subject: 'S1' })).toBe(true);
    expect(candidate.isValidAt(new Date('2026-01-10'))).toBe(true);
    expect(override.matches(candidate, new Date('2026-01-10'))).toBe(true);
    expect(policy.toJSON().routingPolicy).toBe(RoutingPolicy.DELEGATE_OR_PRINCIPAL);
    expect(trace.toJSON()).toEqual([]);
    expect(
      projector.project([{ id: 1 }, { id: 1 }], [{ type: 'distinctBy', keys: ['id'] }]).value
    ).toEqual([{ id: 1 }]);
    expect(interceptor).toBeInstanceOf(ContextInterceptor);

    const assignmentSource = new WideRowAssignmentSource();
    expect(assignmentSource).toBeInstanceOf(EffectiveAssignmentSource);
    expect(assignmentSource).not.toBeInstanceOf(AssignmentSource);
    expect(typeof EffectiveAssignmentSource.prototype.getAssignments).toBe('function');
    expect(typeof AssignmentSource.prototype.getAssignmentsForRole).toBe('function');

    const result = new EffectiveAssignmentResult({
      slot,
      delegationChain: DelegationChain.empty(),
      metadata: { candidateId: candidate.id }
    });
    expect(result.delegationChain).toBeInstanceOf(DelegationChain);
    expect(result.metadata).toEqual({ candidateId: candidate.id });
    expect(new MalformedAssignmentSlotError('invalid slot')).toBeInstanceOf(RoleResolutionError);

    // eslint-disable-next-line no-constant-condition
    if (false) {
      // @ts-expect-error The runtime requires a real DelegationChain instance.
      new EffectiveAssignmentResult({
        slot,
        delegationChain: { isEmpty: () => true, toJSON: () => [] }
      });
    }

    const exportedConstructors: unknown[] = [
      EffectiveAssignmentResult,
      EffectiveAssignmentSource,
      OverrideSource,
      ActorSource,
      WideRowAssignmentSource,
      MappedOverrideSource,
      MappedDelegationSource,
      CompositeAssignmentSource,
      EffectiveAssignmentResolver,
      MalformedAssignmentSlotError,
      DuplicateAssignmentSlotError,
      InconsistentAssignmentOverrideError,
      AmbiguousAssignmentOverrideError,
      AssignmentActorNotFoundError,
      OverlappingDelegationError,
      CollectionProjectionError
    ];
    exportedConstructors.forEach((exported) => expect(typeof exported).toBe('function'));
  });

  it('does not publish removed compatibility globals', () => {
    const globals = globalThis as Record<string, unknown>;

    expect(globals['PriorityChainResolver']).toBeUndefined();
    expect(globals['SwapAndEnrichInterceptor']).toBeUndefined();
  });

  it('publishes hierarchical logging methods', () => {
    const logger = new LoggerService();

    expect(typeof logger.logJobStart).toBe('function');
    expect(typeof logger.logJobResume).toBe('function');
    expect(typeof logger.logPipelineStep).toBe('function');
    expect(typeof logger.logSummary).toBe('function');
  });

  it('keeps ALDO global names disjoint from the GLF globals', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('fs') as typeof import('fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('path') as typeof import('path');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const vm = require('vm') as typeof import('vm');
    const root = path.join(__dirname, '..', '..');
    const sandbox: Record<string, unknown> = {};
    vm.createContext(sandbox);
    const baseline = new Set(
      Object.getOwnPropertyNames(vm.runInContext('globalThis', sandbox) as object)
    );
    vm.runInContext(
      `(function(){${fs.readFileSync(path.join(root, 'vendor', 'gaslibs.Code.js'), 'utf8')}}).call(globalThis)`,
      sandbox
    );
    const glf = Object.getOwnPropertyNames(vm.runInContext('globalThis', sandbox) as object).filter(
      (name) => !baseline.has(name)
    );

    const entryDir = path.join(root, 'src', 'entrypoints');
    const entryFiles = fs.readdirSync(entryDir).filter((f) => f.endsWith('.ts'));
    const entrySrc = entryFiles
      .map((f) => fs.readFileSync(path.join(entryDir, f), 'utf8'))
      .join('\n');
    const indexSrc = fs.readFileSync(path.join(root, 'src', 'index.ts'), 'utf8');
    const aldo = new Set([
      ...[...entrySrc.matchAll(/^function\s+(\w+)/gm)].map((m) => m[1]!),
      ...[...entrySrc.matchAll(/^\(globalThis as any\)\.(\w+)\s*=/gm)].map((m) => m[1]!),
      ...[...indexSrc.matchAll(/\(globalThis as any\)\.(\w+)\s*=/g)].map((m) => m[1]!)
    ]);

    expect(glf.length).toBeGreaterThan(50);
    expect(aldo.size).toBeGreaterThan(10);
    expect(glf.filter((name) => aldo.has(name))).toEqual([]);
  });
});
