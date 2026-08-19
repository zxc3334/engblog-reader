# Repository Reconnaissance and Runtime Tracing

## Contents

1. Evidence order
2. Reconnaissance gates
3. Entrypoint tracing
4. Hidden-edge handling
5. Verification levels

## Evidence order

Inspect in this order, adapting names to the ecosystem:

1. Repository instructions and current Git state.
2. Root structure, manifests, lockfiles, build files, environment examples, and deployment definitions.
3. Executable entrypoints: server bootstrap, CLI, routes, workers, scheduled jobs, migrations, examples.
4. Domain models and state owners.
5. Integration boundaries: database, network, queues, filesystem, models, plugins, browser APIs.
6. Tests, fixtures, demos, logs, generated schemas, and migration history.
7. README and design documents, cross-checked against implementation.

Prefer `rg --files` and `rg` for discovery. Exclude dependency, cache, build, generated, binary, and vendored directories unless the question specifically concerns them.

Treat inventory truncation, access errors, submodules not present, and excluded paths as analysis boundaries. Resolve them before broad architectural claims or record them in the manifest and relevant uncertainty sections.

## Reconnaissance gates

Do not design the learning map until every applicable gate has an answer.

### Learner-language shape

For Chinese beginner output, answer these before drafting any technical trace:

- Can the system's user job be stated without a framework, protocol, or abbreviation?
- Has every recurring technical/domain term got a plain-language definition and a source-backed project role?
- Can each selected flow be explained as `user action → system response → visible result` before naming classes or middleware?
- Which words are source facts, which are engineering inferences, and which are runtime unknowns?

If any answer is no, pause the architecture prose and add the missing scenario or term card first.

### Runtime shape

- What processes exist?
- Which command starts each process?
- Which file is the executable entrypoint?
- Which configuration sources are loaded, in what precedence?
- Which external services are required versus optional?

### Domain shape

- What user-visible job does the system perform?
- Which terms recur in models, routes, tables, events, and tests?
- Which object owns each important state transition?
- Which invariants are enforced in code, schema, or tests?

### Flow shape

- Where does a representative input enter?
- Which functions, handlers, messages, or components carry it?
- Where does identity and authorization enter?
- Where does persistent or externally visible state change?
- What output proves completion?
- Where can the path reject, retry, roll back, compensate, or leak state?

### Engineering shape

- What concurrency model is used?
- Where are transaction, retry, timeout, and idempotency boundaries?
- How are logs, metrics, traces, and errors exposed?
- What deployment assumptions are encoded?
- Which tests prove the most important behavior, and what remains untested?

## Entrypoint tracing

For each selected flow, maintain a trace table:

| Step | Runtime component | Symbol or binding | Input → output/state | Evidence ID | Confidence |
|---|---|---|---|---|---|

The trace begins at an externally meaningful entrypoint and ends at an observable result. A list of imports is not a trace.

Trace at least:

- one happy path;
- one rejection or validation path when present;
- one infrastructure or system failure path for standard/deep mode.

Record cleanup behavior in `finally`, context managers, hooks, transaction handlers, unmount functions, disposers, or message acknowledgment code.

## Hidden-edge handling

Static calls may disappear behind framework machinery. Resolve them using the appropriate binding source:

| Mechanism | Look for |
|---|---|
| Dependency injection | provider/module registrations, annotations, containers, factories |
| Routing | route tables, decorators, filesystem routes, generated manifests |
| ORM | entity mappings, interceptors, repositories, migrations, query logs |
| Events/messages | producer topic, binding config, consumer registration, acknowledgment |
| Reflection/plugins | registries, entry points, service loaders, decorators, dynamic imports |
| Code generation | schema/config input plus generated output and build step |
| Frontend state | store/provider creation, selectors, effects, event handlers, network layer |

If the binding cannot be recovered, write `inferred edge` and explain the missing proof.

## Verification levels

Use the least risky level that answers the question:

1. **Static**: source, config, schema, and test inspection.
2. **Existing test**: run a focused repository test without changing dependencies or state.
3. **Local trace**: run a safe example or targeted command and capture observable behavior.
4. **Instrumented experiment**: add temporary diagnostics or a focused test only with authorization to modify the repository.
5. **External integration**: use services, credentials, downloads, or infrastructure only after confirmation.

Never claim a level was performed when it was only proposed.
