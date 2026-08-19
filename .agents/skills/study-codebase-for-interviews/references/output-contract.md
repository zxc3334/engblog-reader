# Local Six-Chapter Knowledge-Base Contract

## Contents

1. Global rules
2. Chapter 0 navigation
3. Chapter 1 requirements and context
4. Chapter 2 core problem reasoning
5. Chapter 3 architecture and decisions
6. Chapter 4 runtime flows
7. Chapter 5 testing and verification
8. Chapter 6 summary, interview, and growth
9. Detail pages
10. Manifest and update ownership

## Global rules

- Treat the generated local directory as the canonical deliverable. Chat summaries and remote copies are views of this package, never replacements for it.
- Write for the learner's stated level and language while preserving code identifiers.
- For Chinese output or beginner audiences, make every visible chapter and section heading Chinese-first. Use `## 需求与上下文（Requirements and context）` only when the English parenthetical helps search; never lead a learner-facing heading with English.
- Teach with the ladder `业务场景 → 大白话解释 → 术语卡 → 项目作用 → 源码机制 → 失败与验证`. A technical trace never replaces the plain-language pass.
- Define every abbreviation, framework, protocol, storage, middleware, design pattern, and repository-specific noun at first use. Use `中文解释（English full name，缩写）`; preserve exact code identifiers in code spans and explain them around the span.
- Chapter 1 must contain a project glossary. Every Chapter 1–6 file must contain a `本章术语卡` table with `术语/大白话是什么/本项目用来做什么/源码位置`.
- Requirements must be translated into `角色、用户动作、成功结果、约束、失败后果` before architecture. Separate explicit source requirements, code-based inferences, and runtime unknowns.
- Every runtime flow must have a plain-language numbered story before its symbol-level trace. The story must name input, identity/context, state change, user-visible output, rejection, system failure, and cleanup when applicable.
- Explain an unfamiliar technology locally with three sentences or a compact card: what it is, why this project needs it, and what would happen without it.
- Use package-relative links among generated documents. Write source locations as repository-relative code spans unless the source is intentionally packaged too.
- Put the declared source snapshot, base commit when applicable, generation date, scope, mode, and evidence legend near the front.
- Separate summary from detail: chapters teach; `topics/`, `flows/`, and `modules/` prove.
- Prefer tables for exact mappings, Mermaid for multi-step relationships, and prose for reasoning.
- After every Mermaid block, include a `Diagram evidence` / `图证据` table mapping material participants and edges to evidence IDs.
- Include Chinese-first standardized sections `首次阅读任务`, `理解检查`, `学完你能`, `关键证据`, `仍不确定`, and `面试衔接` in each chapter. English may appear after the Chinese heading in parentheses.
- Each of Chapters 1–6 must include an `After this unit` / `学完你能` section with 2–4 observable outcomes, written as one bullet per outcome. Write outcomes as actions a learner can demonstrate against this repository (for example, trace a named path, justify a decision with evidence IDs, predict a failure result, or run a verified check), not as vague familiarity claims.
- Give every chapter at least one useful evidence-backed visualization: a Mermaid diagram for relationships/sequences/state, or a Markdown table for comparisons/mappings/test matrices. Do not pad the package with decorative diagrams or quota-driven pages.
- For each selected problem, compare the implemented decision with two plausible alternatives when meaningful. If only one alternative is credible, explain that boundary instead of inventing another.
- Do not state QPS, latency, throughput, percentage improvement, or similar outcome metrics unless runtime evidence in the package supports them. Otherwise describe the mechanism, a bounded code-based expectation, or an explicitly labeled hypothesis.

## `00-index.md` — Navigation

Include:

- one-sentence project position;
- analyzed repository scope, snapshot kind and ID, base commit/branch when applicable, full-worktree state, and analyzed-scope dirty-state warning;
- learner profile, selected mode, focus, and prerequisites;
- selected problem spine with one-line reasons;
- ordered chapter and detail-page map;
- 30-minute quick route, standard route, and interview-refresh route;
- verification status and known limitations;
- recommended next learning unit and progress checklist.

The index is navigation, not a duplicate overview.

## `01-requirements-and-context.md` — Chapter 1

Answer:

- Who uses the system, for what job, and under which constraints?
- What traditional or simpler approach would fail, and why?
- What are the core business or engineering flows?
- Which requirements are explicit and which are inferred?
- What language, framework, manifests, configuration, processes, and dependencies shape execution?
- How does the learner start, test, and inspect the project safely?

Include:

- scenario-led opening in plain language: role → user action → success result → constraints → failure consequence;
- traditional/simpler versus implemented-project comparison;
- repository anatomy and entrypoint map;
- project-specific syntax/framework primer;
- domain glossary with code mappings; every entry explains the term before the identifier;
- explicit requirements versus inferred requirements versus runtime unknowns;
- provisional architecture preview clearly labeled as a map to be justified later.
- at least one scenario/process visualization and one compact traditional/simpler-versus-current comparison table when evidence supports both.

For Chinese beginner output, use visible headings such as `需求场景与成功结果`, `先用大白话理解`, `术语卡`, `源码明确要求与代码推断`, and `如何开始、检查和验证`. Do not begin with a technology inventory.

`After this unit` / `学完你能` contains 2–4 outcomes such as identifying the repository's entrypoint and user job, separating explicit requirements from inference, locating a prerequisite/configuration source, and explaining why a simpler approach misses a stated constraint.

## `02-core-problem-reasoning.md` — Chapter 2

Provide a ranked decision table, then one section or linked `topics/<slug>.md` per selected problem using the complete template from `problem-spine.md`.

Each problem must expose the reasoning chain:

`scenario → WHY → WHAT → alternatives → trade-off → implemented decision → wrong/naive approach → failure → verification → interview follow-up`

Render that chain for beginners as `场景 → 为什么要解决 → 需要什么能力 → 方案对比 → 权衡 → 当前实现 → 容易犯错的做法 → 失败表现 → 如何验证 → 面试追问`. Keep `WHY/WHAT` only as an optional parenthetical after the Chinese heading.

Compare only plausible alternatives. Do not imply authors considered an alternative unless evidence says so; phrase unstated comparisons as analysis.

Include the decisive code mechanism inside the problem section or a linked `topics/<slug>.md` / `modules/<slug>.md` page: interfaces, fields, configuration, database model, extension point, and real source snippets or clearly labeled pseudocode. Compare a naive/wrong implementation with the repository mechanism only when the comparison teaches a real failure mode.

`After this unit` / `学完你能` contains 2–4 outcomes such as ranking a repository-derived problem, defending its implemented decision with evidence IDs, naming the relevant semantic fields or configuration, and predicting one bounded failure case.

## `03-architecture-and-decisions.md` — Chapter 3

Include:

- system boundary and external actors;
- decision summary: pressure → choice → evidence → cost;
- responsibility-based components and dependency direction;
- decisive source modules, interfaces, framework extension points, and configuration bindings that realize each component;
- state ownership and lifecycle;
- context, component, data, or deployment diagrams only when the relationship is materially clearer than a compact responsibility/decision table; use the smallest sufficient representation;
- quality attributes grounded in implementation: security, consistency, concurrency, reliability, performance, observability, portability;
- architecture limits and likely evolution points, labeled by evidence class.

Build this chapter from Chapter 2 decisions. Do not introduce unexplained boxes.

Before the architecture diagram, include a beginner map that says what each box is responsible for in everyday language. Keep exact repository/module names in a separate `代码名称` column or parenthetical; do not make acronyms carry the explanation.

`After this unit` / `学完你能` contains 2–4 outcomes such as mapping a responsibility boundary to source evidence, explaining state ownership and lifecycle, distinguishing a fact from an inference in a diagram, and stating the cost of one design choice.

## `04-runtime-flows.md` — Chapter 4

Start with a flow catalog. For each flow, summarize and link a `flows/<slug>.md` page when detail is substantial.

Each selected flow contains:

- trigger, preconditions, input, and identity/context;
- entrypoint and ordered symbol-level path;
- state reads and writes;
- transaction, async, retry, timeout, and cleanup boundaries where applicable;
- output or observable completion;
- happy-path sequence diagram when ordering, concurrency, or cross-boundary interaction is materially hard to follow in the trace table; otherwise the ordered trace is sufficient;
- rejection and system-failure comparison;
- state-transition or lifecycle visualization when the flow changes meaningful state;
- an exception matrix covering validation/rejection, dependency failure, retry/rollback/cleanup, and observable outcome where applicable;
- debugging entrypoints, logs, tests, and trace exercise;
- evidence IDs for each material edge.

For Chinese beginner output, put a `白话流程` list before `技术追踪` for every flow. The white-language list must be understandable without knowing Feign, AOP, ORM, MQ, ES, DTO, VO, or similar terms; define those terms in a nearby term card before using them in the technical trace.

For standard/deep mode, include at least one failure flow. Do not invent runtime ordering from folder structure.

`After this unit` / `学完你能` contains 2–4 outcomes such as tracing a named trigger to observable completion, locating state reads and writes, predicting rejection versus system-failure behavior, and choosing a concrete debugging entrypoint.

## `05-testing-and-verification.md` — Chapter 5

Include:

- test inventory by layer, framework, fixture, and selected problem;
- exact safe commands discovered from manifests/configuration and whether each command was executed, skipped, blocked, or failed;
- a functional verification matrix for representative happy paths;
- rejection, boundary, and infrastructure-failure test cases;
- runtime or integration checks only when services, credentials, cost, and state changes were authorized;
- observed results separated from proposed tests and hypotheses;
- coverage gaps, flaky or placeholder tests, skipped-test build flags, and the risk each gap creates;
- debugging probes, logs, metrics, traces, or reproducible experiments tied to selected flows;
- performance test results only when actually measured at the declared snapshot; otherwise provide an explicitly unexecuted test plan with no invented numbers.

Use a table to distinguish `verified`, `statically reasoned`, `proposed`, `blocked`, and `unknown`. A command listed in a README or build file is not an executed result.

`After this unit` / `学完你能` contains 2–4 outcomes such as running or locating a safe verification command, explaining which behavior is actually covered, distinguishing an observed result from a proposal, predicting a failure test, and prioritizing the highest-risk coverage gap.

## `06-interview-and-growth.md` — Chapter 6

Include:

- project summary, architecture highlights, and the strongest evidence-backed decisions;
- limitations, improvement opportunities, technical debt, and a prioritized growth path;
- 30-second, 2-minute, and 5-minute project explanations;
- project highlights, limits, and honest learner relationship;
- easy, medium, hard, failure, evolution, and counterfactual questions;
- follow-up trees with evidence-backed strong-answer points;
- shallow-answer and red-flag indicators;
- knowledge-audit rubric and blank answer log;
- learning gaps and recommended progression;
- resume wording for studied/reproduced/modified/owned levels;
- five-minute demo plan, architecture-talk plan, problem cards, and core-code shortlist;
- commonly used commands verified from manifests or docs.

For standard/deep complete packages, build a repository-specific bank of roughly 20 or more questions only when the selected problem set can support them without generic filler. Cover architecture, implemented choices/mechanisms, failure/consistency/security, and project-specific debugging/evolution. Quick mode may use a smaller bank. Every strong-answer point must resolve to evidence.

Keep reference answers collapsible or separated after prompts where the medium permits. In interactive chat, never show them before the learner answers.

Interview scripts must have a plain-language version before the technical version. Expand abbreviations in the first 30-second explanation; the 2-minute and 5-minute versions may reuse the defined term but should still translate the consequence for a non-specialist listener.

`After this unit` / `学完你能` contains 2–4 outcomes such as giving an evidence-backed explanation at two time depths, answering one problem card without overstating ownership, identifying the weakest rubric dimension in an answer, and selecting a source-backed next exercise.

## Detail pages

### `topics/<slug>.md`

Use the full core-topic template. Create one when a selected problem would make Chapter 2 unwieldy.

### `flows/<slug>.md`

Use a symbol-level trace table. Add a sequence diagram only when ordering, concurrency, or cross-boundary interaction is materially hard to follow from the table.

### `modules/<slug>.md`

Organize by responsibility, not folder. Explain boundary, API, state, collaborators, configuration, flows, failures, tests, debugging, trade-offs, and interview defense.

Do not create empty directories or stub pages.

## Manifest and update ownership

`analysis-manifest.json` is the reproducibility record and generated-file ownership boundary. It must contain:

- normalized repository identity without absolute local usernames or machine paths;
- `snapshot_kind`, `snapshot_id`, base commit/branch when available, and full/scope dirty states;
- inventory completeness, exclusions, scan errors, and truncation state;
- mode, language, selected problems/flows/modules, inspected files, and command outcomes;
- learner audience and `teaching_profile` (`beginner-first` for Chinese beginner packages; `layered-technical` otherwise);
- output profile (`six-chapter` or `interview-only`) so downstream publishers select the correct validator;
- package-relative `outputs_created`, plus `previous_outputs` and `retired_outputs` during updates;
- unresolved questions and unverified runtime claims;
- boolean manual checks for material claims, diagram edges, problem-spine completeness, and resume-claim honesty.
- validator quality statistics: evidence counts by class, UNKNOWN/HYPOTHESIS and uncited records, unresolved questions, unverified runtime claims, diagram count/evidence checks, orphan/detail-link errors, and validation result. These are observability signals, never minimum quotas or substitutes for manual review.

On update, use the prior manifest as the only generated-file ownership source. Present create/update/retire operations before writing. A stale page under `topics/`, `flows/`, or `modules/` must be linked and retained, explicitly retired after confirmation, or reported as an error; never silently mix snapshots. Do not overwrite an unowned hand-written file.
