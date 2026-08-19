---
name: study-codebase-for-interviews
description: "Study an unfamiliar software repository and generate a source-backed local six-chapter knowledge base by default for broad project research, scanning, decomposition, architecture analysis, learning, documentation, or interview-preparation requests. For Chinese or beginner learners, translate requirements into everyday language before technology, define technical/professional terms and abbreviations at first use, use Chinese-first headings, and explain plain-language flows before symbol-level traces. Use for whole-project prompts such as '研究这个项目', '扫描所有代码', '整体理解一下', '拆解这个仓库', '生成项目学习文档', or '整理成知识库', and for focused source tracing, framework explanations, interview artifacts, or live audits. Keep Feishu/Lark publishing as an optional second step handled by publish-study-pack-to-feishu after the local package validates."
---

# Study Codebase for Interviews

IRON LAW: NEVER TEACH AN IMPLEMENTATION CLAIM THAT CANNOT RESOLVE TO SOURCE, CONFIGURATION, TEST, RUNTIME EVIDENCE, OR AN EXPLICITLY LABELED INFERENCE AT THE DECLARED SOURCE SNAPSHOT.

## Beginner-first teaching contract

Treat the learner as a beginner unless the user explicitly asks for contributor-level or maintainer-level depth. A Chinese learner-facing package is a teaching document first and an engineering reference second. Apply this sequence to every new concept:

`业务场景 → 大白话解释 → 术语卡 → 项目中的作用 → 源码机制 → 失败与验证`

Apply these rules to every persistent chapter and every substantial chat explanation:

1. **Chinese-first titles**: when `--language zh`, write the chapter title and every section heading in Chinese. If an English label helps search, put it after the Chinese text in parentheses: `## 需求与上下文（Requirements and context）`. Never lead a learner-facing heading with an unexplained English phrase.
2. **Explain before reuse**: at first occurrence, expand every abbreviation, framework name, protocol, storage, middleware, design pattern, and repository-specific noun as `中文解释（English full name，缩写）`. For a code identifier, preserve the identifier after a plain-language explanation: `服务间调用客户端（Feign，代码中的 GcsOrderFeignClient）`.
3. **Maintain a glossary**: Chapter 1 must contain a project-specific glossary. Each chapter must add a `本章术语卡` table for terms introduced there, with `术语/大白话是什么/本项目用来做什么/源码位置`. Do not define a term only in a diagram label or code comment.
4. **Translate requirements before architecture**: start Chapter 1 with role, user action, success result, constraints, and the consequence of doing nothing. Separate `源码明确要求` from `根据代码推断的要求`. Do not open with a component list or technology inventory.
5. **Use a two-pass flow explanation**: first give a numbered plain-language story with no unexplained abbreviations; then give the symbol-level trace and evidence. Every flow must state input, identity, state change, output, rejection, system failure, and cleanup in beginner language before its technical names.
6. **Teach unfamiliar technology locally**: before using a framework or protocol in reasoning, add one sentence answering `它是什么、为什么需要、在本项目哪一层、如果不用会怎样`. Link the source/config evidence immediately.
7. **Keep English for searchability, not as prose**: preserve exact class, method, route, field, configuration, and command names in code spans. Translate surrounding prose and explain what each name means. Avoid strings of unexplained acronyms.
8. **Use analogy carefully**: a daily-life analogy may introduce a mechanism, but label it as an analogy and follow it with the real source behavior. Never let an analogy become an unsupported implementation claim.
9. **No jargon stacking**: introduce at most two new technical terms in one paragraph for beginner output. If a paragraph needs more, split it into a concept card and a source trace.

If the repository or user language is English, keep the same explanation order in English. The language rule changes the words, not the teaching depth.

Use a **problem spine** rather than a directory tour:

`business pressure → constraints → alternatives → decision → runtime path → source mechanism → failure behavior → interview defense`

## Options

Interpret natural-language equivalents of these flags; literal flags are optional.

| Option | Meaning | Default |
|---|---|---|
| `<repo>` | Local repository root | Current workspace |
| `--target <path>` | Learning-package output directory | `<repo>/learning` |
| `--mode quick\|standard\|deep` | Evidence depth and learning scope | `standard` |
| `--focus <problem>` | Prioritize one flow, module, or mechanism | Auto-select |
| `--audience beginner\|interview\|contributor\|maintainer` | Adapt prerequisites, exercises, and explanation depth | `beginner` for broad Chinese learning requests; otherwise infer |
| `--language zh\|en` | Learner-facing language | User's language |
| `--package` | Force the complete local six-chapter package | Automatically on for broad whole-project requests |
| `--chat` | Force a read-only focused answer with no local knowledge-base files | Off |
| `--interview-only` | Generate or update Chapter 6 only | Off |
| `--audit-only` | Run a read-only interactive audit without revealing answers first | Off |
| `--update` | Refresh an existing package against the current source snapshot | Off |
| `--yes` | Accept the proposed problem spine and file plan | Off |

Depth controls evidence, not verbosity:

- `quick`: usually one or two defining problems; trace at least one real flow.
- `standard`: cover the smallest coherent problem set; trace happy, rejection, and failure behavior.
- `deep`: extend that coherent set into framework mechanisms, more failure paths, and operational limits.

Complete-package depth always keeps the same six-chapter navigation. Reduce topic count before evidence quality.

## Local-First Contract

The primary deliverable for a broad repository-study request is a **validated local six-chapter knowledge base**, not a long chat answer. Treat requests to scan, study, decompose, reverse-engineer, understand, document, or prepare an entire project as authorization to create the package under the resolved target, even when the user does not say `--package` or “write files.”

Use chat only for a clearly narrow question, one flow, one mechanism, one comparison, or an interactive lesson. A concise architecture summary may accompany package delivery, but it never substitutes for the local files.

Local generation and remote publishing are separate stages:

1. Complete and strictly validate the local package.
2. Deliver local paths and validation results.
3. Only when the user explicitly requests Feishu/Lark publishing, hand the validated package to `publish-study-pack-to-feishu` as a second workflow. Do not probe, preview, authenticate, or write Feishu state from this skill.

## Route Before Work

Choose exactly one route in Step 0:

| Route | Trigger | Persistent writes | Completion |
|---|---|---|---|
| `chat` | A clearly focused question, one trace/mechanism, guided unit, or explicit `--chat` | None | Evidence-backed focused answer or one guided unit |
| `package` | Broad whole-project scan, study, decomposition, overall understanding, knowledge-base, documentation, or explicit `--package`/`--target` request | Local six chapters + evidence + manifest | `six-chapter` validation |
| `interview` | Pass `--interview-only` or explicitly request an interview artifact | Chapter 6 + evidence + manifest after file-plan confirmation | `interview-only` validation |
| `audit` | Pass `--audit-only` or request a live mock interview | None by default | One question, scored after the learner answers |
| `update` | Pass `--update` for an existing generated package | Only confirmed generated files | `six-chapter` validation plus stale-output check |

Default broad project-level requests to `package`. Default narrowly scoped “why”, “how”, single architecture decision, call-chain, or source-reading questions to `chat`. Scope controls the route; the absence of words such as “file” or “package” does not downgrade a broad repository study to chat.

## Workflow

Copy and update this checklist while working:

```text
Codebase Study Progress

- [ ] Step 0: Resolve scope and existing outputs ⚠️ REQUIRED
- [ ] Step 1: Build a source inventory ⛔ BLOCKING
  - [ ] 1.1 Record repository scope, source snapshot, worktree state, language, and target
  - [ ] 1.2 Identify manifests, configuration, entrypoints, tests, docs, and generated artifacts
  - [ ] 1.3 Trace at least one real input-to-output path
- [ ] Step 2: Build and confirm the problem spine ⚠️ REQUIRED
  - [ ] 2.1 Extract domain vocabulary and system boundaries
  - [ ] 2.2 Rank candidate problems from repository evidence
  - [ ] 2.3 Propose selected problems, flows, modules, and output files
- [ ] Step 3: Model architecture and decisions
- [ ] Step 4: Generate route-specific output (conditional)
- [ ] Step 5: Generate interview training and honest project claims
- [ ] Step 6: Validate evidence, diagrams, manifest, and package structure ⚠️ REQUIRED
- [ ] Step 7: Deliver one recommended next learning unit
```

## Step 0: Resolve Scope and Existing Outputs

Determine:

- Which repository, subproject, branch, or commit is in scope?
- Is the learner a beginner, interview candidate, contributor, or maintainer?
- Is the request a complete package, a focused mechanism, an interview session, or an update?
- Does the target already contain learning documents?

Select one route from **Route Before Work**. Read repository instructions before analysis and preserve user changes.

For `audit`, load an existing Chapter 6 and evidence index when available, verify their snapshot against the repository, then go to Step 5 without writing. For `chat`, inspect only enough source to answer or teach the requested unit; do not create a target directory or manifest.

For `package`, `interview`, or `update`, delay persistent output until Step 2 has shown the exact target and file plan in commentary. A broad package request authorizes continuing after that plan without a blocking confirmation when the target is new/empty or every overwritten file is owned by the prior manifest. Stop for confirmation when scope is ambiguous, the target contains unowned files, stale outputs require retirement, or an operation needs credentials, external infrastructure, downloads, significant compute, or destructive changes. `--update` authorizes refreshing files owned by the old manifest, not hand-written files.

## Step 1: Build a Source Inventory ⛔ BLOCKING

For a persistent route, run the deterministic inventory into an OS temporary directory before broad reading. Temporary inventory is diagnostic state, not a delivered artifact. For a narrow `chat` or `audit` route, use direct static inspection when an inventory would add no value.

Resolve script paths relative to this skill directory, not the target repository. Run:

```bash
python <this-skill>/scripts/inventory_repo.py <repo> --output <temp>/analysis-manifest.json --mode <mode> --language <language> --audience <audience> --profile six-chapter [--exclude <target>]
```

Load [references/evidence-standard.md](references/evidence-standard.md) when creating the first evidence or trace record. Then load [references/recon-and-tracing.md](references/recon-and-tracing.md) and complete the gates proportionate to the selected route.

If the inventory reports truncation or scan errors, narrow the scope, raise the explicit file limit, or record the uncovered area as an analysis boundary. Never treat an incomplete filename inventory as complete repository coverage.

Ask:

- What executable process starts first, and which objects does it create?
- Where do input, identity, configuration, state, and side effects enter?
- Which files prove a responsibility instead of merely naming it?
- Which tests, examples, migrations, logs, or generated schemas prove behavior?
- Which folders are caches, dependencies, builds, generated clients, vendored code, or stale docs?

README files establish intent and setup claims. Source, configuration, tests, and runtime traces establish implementation facts.

Before Step 2, trace at least one representative path from a real entrypoint to an observable output or state change. If reflection, dependency injection, routing, code generation, or messaging hides an edge, find its binding configuration or label the edge as inferred.

Before Step 2, also collect the learner's prerequisite vocabulary. For every recurring domain or technical term, record: plain-language meaning, where it appears, what role it plays, and which source proves it. Treat `README` prose as intent until source/config/test evidence confirms it.

## Step 2: Build and Confirm the Problem Spine ⚠️ REQUIRED

Load [references/problem-spine.md](references/problem-spine.md). Extract candidate problems from the repository rather than from a fixed technology checklist.

Rank candidates on:

1. business or user pressure;
2. architectural centrality;
3. evidence quality;
4. failure and boundary richness;
5. interview differentiation.

Select the smallest set that explains why the project is shaped this way. Include at least one end-to-end flow and, when present, one security, consistency, concurrency, reliability, or performance problem.

For a persistent route, present a concise plan with repository and source snapshot, learner level, selected problems, flows and modules, possible verification commands, exact target/output files, files owned by the prior manifest, stale files to retire, uncertainties, and operations needing services, credentials, downloads, or significant compute.

After the plan is accepted or is safe to continue under the broad-package authorization above, persist the manifest. Exclude a target nested inside the source scope so generated study files never change the source snapshot. For a new package run:

```bash
python <this-skill>/scripts/inventory_repo.py <repo> --output <target>/analysis-manifest.json --mode <mode> --language <language> --audience <audience> --profile six-chapter [--exclude <target>]
```

For `interview`, pass `--profile interview-only`. For `update`, preserve the profile owned by the prior manifest unless the user explicitly requests a profile change.

For update, add `--update-manifest`; it must verify prior ownership and retain the prior output list. Continue without another question only when `--yes` was passed, the user explicitly requested autonomous/full generation, or the request already fixed the target and output scope. Always ask before credentials, external infrastructure, dependency installation, or destructive state changes.

## Step 3: Model Architecture and Decisions

Build architecture from verified local decisions, then compose the system view. For each selected problem, determine:

- Which constraint forces a decision?
- Which alternatives were plausible for this repository and scale?
- Which alternative is implemented, and where is that commitment visible?
- Which runtime objects, state owners, protocols, and extension points realize it?
- What cost, failure mode, or future limit follows?

Create only useful diagrams: context for actors and external systems; components for responsibility boundaries; sequences for important runtime paths; data/state when lifecycle is unclear; deployment only when deployment evidence exists. Every participant and material edge must map to evidence in a nearby `Diagram evidence` / `图证据` table; mark inferred edges.

For framework internals, transactions, locks, connection pools, ORM behavior, dependency injection, lifecycle, or extension points, also use `framework-mechanism-learner` when available. Keep this skill responsible for the project problem spine and evidence chain.

## Step 4: Generate Route-Specific Output

For `chat`, answer in chat with adjacent repository evidence; do not create the package below. For `audit`, go to Step 5 and ask one question without revealing its answer. For any persistent teaching or interview output, load the relevant output, problem-spine, and interview references before drafting; they define learner outcomes, field semantics, exceptions, and problem-level interview cards.

For `package` or `update`, load [references/output-contract.md](references/output-contract.md) and generate:

```text
<target>/
├── 00-index.md
├── 01-requirements-and-context.md
├── 02-core-problem-reasoning.md
├── 03-architecture-and-decisions.md
├── 04-runtime-flows.md
├── 05-testing-and-verification.md
├── 06-interview-and-growth.md
├── topics/                  # selected problem deep dives, as needed
├── flows/                   # detailed traces, as needed
├── modules/                 # responsibility deep dives, as needed
├── evidence-index.md
└── analysis-manifest.json
```

For `interview`, also load the global and Chapter 6 requirements in [references/output-contract.md](references/output-contract.md), then generate only `06-interview-and-growth.md`, `evidence-index.md`, and `analysis-manifest.json`, or update those files in a complete existing package. Do not create six empty chapter stubs.

The six chapter roles are invariant and intentionally match the local knowledge-base learning path:

1. requirements and context;
2. core problem reasoning with WHY → WHAT → alternatives → decision → code;
3. architecture and decision summary;
4. complete runtime chains, state, and failure paths;
5. testing, verification results, gaps, and reproducible checks;
6. summary, improvements, technical debt, interview defense, and growth.

Their actual topics remain repository-derived. A frontend may select rendering, state synchronization, routing, and accessibility. An agent system may select orchestration, tools, memory, checkpointing, and recovery. A data platform may select ingestion, lineage, consistency, scheduling, and quality. Never force SaaS, microservice, database, design-pattern, or AI topics into a project that does not contain them.

Every chapter must contain at least one useful evidence-backed visualization: a Markdown comparison/mapping table or a Mermaid diagram. Chapter 2 should compare the implemented choice with at least two plausible alternatives when the problem genuinely admits them; if it does not, explicitly explain why fewer alternatives are meaningful. Never invent author rationale, performance numbers, or fake project code merely to satisfy the teaching shape.

For `--language zh` or a beginner audience, apply this chapter recipe in addition to the evidence contract:

1. **第一章先讲需求**: open with a role-based story such as `谁要在什么场景完成什么任务`; describe success, constraints, and the cost of failure in everyday Chinese. Then give a table separating explicit requirements, code-based inferences, and unknown runtime assumptions.
2. **每章先给导航**: begin with `本章要解决什么` and a 3–5 line `先用大白话理解` summary before any architecture diagram, code, or acronym.
3. **每条流程分两层**: `白话流程` (numbered human-readable steps) followed by `技术追踪` (components, symbols, fields, routes, and evidence). The technical trace cannot be the only explanation.
4. **每个技术点带三问**: `它是什么？为什么这里需要？不使用它会怎样？` Answer in one or two sentences before discussing implementation.
5. **每个需求带结果**: include `用户动作 → 系统行为 → 用户看到的结果 → 失败时怎么办`; do not substitute “调用接口/写数据库” for the user-visible outcome.
6. **术语数量可控**: add a glossary/term card before the first dense sequence diagram. Explain acronyms in prose and in the diagram evidence table; diagram node labels may keep identifiers only when the adjacent table translates them.

Use the exact learner-facing section headings below when `--language zh`; English may appear only after the Chinese heading in parentheses:

```text
# 第一章：需求与上下文
## 首次阅读任务
## 本章先用大白话理解
## 需求场景与成功结果
## 术语卡
## 入口、启动与依赖
## 理解检查
## 学完你能
## 关键证据
## 仍不确定
## 面试衔接
```

Use these Chinese-first chapter titles:

| 文件 | 可见标题 |
|---|---|
| `01-requirements-and-context.md` | `第一章：需求与上下文` |
| `02-core-problem-reasoning.md` | `第二章：核心问题推理` |
| `03-architecture-and-decisions.md` | `第三章：架构与设计取舍` |
| `04-runtime-flows.md` | `第四章：完整运行流程` |
| `05-testing-and-verification.md` | `第五章：测试与验证` |
| `06-interview-and-growth.md` | `第六章：总结、面试与成长` |

Use the same Chinese-first section vocabulary in Chapters 2–6, adding local headings such as `问题场景`, `为什么要解决`, `需要什么能力`, `方案对比`, `权衡`, `代码如何实现`, `失败时会怎样`, `如何验证`, `白话流程`, `技术追踪`, and `本章术语卡`. Do not copy the English section labels from the file names into the visible chapter prose.

Organize detail pages around selected problems, runtime flows, and responsibilities—not folder names. Main chapters summarize and link; detail pages carry source-heavy analysis.

## Step 5: Generate Interview Training

Load [references/interview-and-audit.md](references/interview-and-audit.md).

Generate 30-second, 2-minute, and 5-minute explanations; repository-specific question levels and follow-up trees; strong-answer points with evidence IDs; shallow-answer indicators; a demo and architecture explanation plan; and claims separated into `studied`, `reproduced`, `modified`, and `owned in production`.

Never attribute original authors' work to the learner. For an interactive audit, ask one question at a time, record the answer before revealing reference material, score evidence, mechanism, trade-off, failure, and communication depth, then select the next question from the weakest dimension.

## Step 6: Validate ⚠️ REQUIRED

Reload [references/evidence-standard.md](references/evidence-standard.md) and audit material claims. Skip file validation for read-only `chat` and `audit` routes. For a complete package/update run:

```bash
python <this-skill>/scripts/validate_study_pack.py <target> --profile six-chapter --strict
```

For `interview`, run `--profile interview-only --strict`; if updating a complete package, then also run the six-chapter profile. Repair failed checks and rerun. Resolve warnings or list them in the appropriate delivered document and manifest.

Before final validation, manually audit every material claim, every diagram edge, the completeness of each selected problem spine, the honesty of resume claims, and the learner-facing language. Completion also requires 2–4 demonstrable outcomes in each teaching chapter, a Chinese-first heading check for Chinese output, a glossary plus per-chapter term cards, a plain-language pass before every technical flow, semantic reasoning and explicit bypass/unsupported handling for material fields/configuration, and a completed triangle card for every selected problem. Set the matching `analysis.manual_checks` flag to `true` only after completing that audit; script success never substitutes for this review. Update the manifest with snapshot identity, worktree/scope state, selected problems/flows/modules, files inspected, commands and outcomes, package-relative current outputs, prior/retired outputs, unresolved questions, unverified runtime claims, and the learner audience/teaching profile.

## Step 7: Deliver

For persistent routes, report the local target directory and clickable chapter paths, source snapshot, selected problem spine, files created/updated/retired, verification and limitations, the validator's quality statistics, and one recommended next learning unit. Treat statistics as observability—not quotas or proof that the prose is correct. Do not paste the full package into chat.

If the same user request also asks to publish to Feishu/Lark, finish this workflow first, then explicitly announce the handoff to `publish-study-pack-to-feishu` with the validated package directory. The publisher's dry-run, destination preview, confirmation, ownership, and read-back rules govern stage two. If publishing was not requested, stop after local delivery.

For `chat`, deliver the focused answer plus decisive source locations. For `audit`, stop after asking the current question or, after an answer, deliver its score and next question.

Do not dump the package into chat. In guided learning, teach only the recommended unit with at most two decisive source files and one trace exercise, then stop for the learner's answer.

## Anti-Patterns

- README paraphrase presented as architecture.
- Directory tree presented as module design.
- Generic technology definitions detached from project use.
- Design-pattern labels applied before proving the collaboration and change point.
- Mermaid edges with no source, configuration, test, or labeled inference.
- Happy-path-only explanations with no rejection, rollback, retry, or cleanup behavior.
- Generic interview questions that would fit any repository.
- Performance or scalability claims without measurements, code reasoning, or a hypothesis label.
- Hundreds of shallow pages generated by file count.
- Answering a broad whole-project study or decomposition request only in chat instead of producing the local six-chapter package.
- Treating the local package as optional merely because the user did not say `--package`.
- Mixing repository analysis and Feishu mutation into one workflow or publishing before strict local validation.
- Answers revealed before the learner attempts an audit question.
- Resume statements implying authorship or production ownership without evidence.
- English-first headings or a paragraph of unexplained abbreviations in Chinese learner output.
- Requirements written as a component/technology list without a user role, action, success result, constraint, or failure consequence.
- A sequence diagram or stack trace presented before a plain-language explanation of what the user is trying to accomplish.
- Framework names, protocol names, storage names, or domain abbreviations used without a first-use definition and project-specific role.

## Pre-Delivery Checklist

- [ ] The declared snapshot and worktree/scope state appear in persistent outputs.
- [ ] Complete-package routes contain all six linked chapters; interview routes contain Chapter 6, evidence, and manifest.
- [ ] Broad whole-project requests produced local files under the declared target rather than only a chat summary.
- [ ] Chapter 5 records executed verification separately from proposed tests and never fabricates performance results.
- [ ] Each teaching chapter contains at least one useful evidence-backed table or Mermaid diagram.
- [ ] Every selected problem follows WHY → WHAT → HOW → trade-off → decision → code → failure → test → interview.
- [ ] Chinese learner output uses Chinese-first chapter/section headings; English appears only as a searchable parenthetical or exact code identifier.
- [ ] Chapter 1 translates the requirements into role, action, success, constraints, failure consequence, explicit requirements, inferred requirements, and unknowns before technical architecture.
- [ ] Every recurring technical/professional term is defined at first use; Chapter 1 has a glossary and every chapter has a term-card table.
- [ ] Every technical flow has a plain-language pass before the symbol-level trace, with input, identity, state change, output, rejection, system failure, and cleanup explained.
- [ ] At least one real input-to-output path names entrypoint, state change, output, and failure behavior.
- [ ] Every material architecture and runtime claim cites an evidence ID.
- [ ] Every diagram participant maps to a real component; inferred edges are labeled.
- [ ] Facts, documentation claims, hypotheses, inferences, and unknowns are visibly distinct.
- [ ] Interview questions cite repository evidence and include follow-up directions.
- [ ] Resume wording distinguishes study, reproduction, modification, and ownership.
- [ ] No placeholder markers remain.
- [ ] The route-appropriate strict validation exits successfully, or the read-only route performs no package validation.
