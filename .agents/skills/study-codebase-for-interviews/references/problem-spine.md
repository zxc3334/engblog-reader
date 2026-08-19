# Problem-Spine Selection

## Contents

1. Candidate extraction
2. Ranking
3. Core topic template
4. Coverage rules
5. Red flags

## Candidate extraction

Find problems from evidence, not fashionable technologies. Candidate signals include:

- repeated domain terms across APIs, models, tables, events, and tests;
- cross-cutting middleware, interceptors, hooks, providers, or base classes;
- complex state transitions or lifecycle code;
- retry, transaction, locking, idempotency, cache, queue, permission, or recovery logic;
- multiple implementations behind one interface;
- configuration that materially changes runtime behavior;
- large or central test suites;
- comments, ADRs, issues, or migrations documenting a constraint;
- operational code for deployment, monitoring, migration, or degradation.

Technology presence alone is not a problem. Convert it to pressure and constraint. Example: `Redis exists` is weak; `multiple processes need expiring shared session state without database reads on every request` is a candidate problem.

## Ranking

Score each dimension 0–3:

| Dimension | 0 | 1 | 2 | 3 |
|---|---|---|---|---|
| Business pressure | incidental | internal convenience | important user behavior | defines project value |
| Centrality | isolated | one module | multiple modules | shapes architecture |
| Evidence | name/docs only | partial source | source + tests/config | source + tests/runtime |
| Boundary richness | trivial | one error case | meaningful trade-offs | security/consistency/failure depth |
| Interview value | generic | technology fact | project-specific mechanism | defensible decision and evolution |

Prefer high totals, then adjust for coverage. Do not select five variants of the same concern.

## Core topic template

Use this structure for every selected problem. Omit a subsection only when it truly does not apply and state why.

1. **Scenario** — What user or operator situation makes the problem visible?
2. **WHY** — What breaks if it is ignored?
3. **WHAT** — What capability and constraints are required?
4. **HOW alternatives** — Which plausible approaches could satisfy them?
5. **Comparison** — Compare isolation, correctness, cost, complexity, operability, and scale as relevant.
6. **Decision** — Which approach does this source snapshot implement? Separate explicit rationale from inferred rationale.
7. **Architecture** — Which responsibilities and boundaries participate?
8. **Runtime** — What happens step-by-step in happy and failure paths?
9. **Code mechanism** — Which interfaces, functions, state, framework extensions, and configuration implement it?
10. **Wrong or naive approach** — Show a repository-relevant failure-prone alternative; do not fabricate fake project code.
11. **Failure and edge cases** — What happens under invalid identity, duplication, concurrency, timeout, partial failure, empty data, or cleanup as applicable?
12. **Verification** — Which test, command, or experiment proves the claim?
13. **Evidence** — Cite evidence IDs and confidence.
14. **Interview defense** — Give a starting question, follow-up tree, and strong-answer points.
15. **Exercise** — Ask the learner to trace, predict, compare, debug, or modify something without revealing the answer first.

### Beginner rendering order

For Chinese or beginner learners, render every selected problem in this order before the compact engineering template:

1. `问题场景` — name the person, action, expected result, and what goes wrong without a solution.
2. `先用大白话理解` — explain the problem with ordinary words or a clearly marked analogy; do not use a new acronym as the explanation.
3. `术语卡` — define each new technical/domain term with its Chinese meaning, full English name, abbreviation, project role, and source location.
4. `技术推理` — only now introduce interfaces, annotations, protocols, storage, queues, or framework mechanisms.
5. `验证练习` — give a short trace/prediction task and state whether its answer is sourced, inferred, or still unknown.

If the reader would need to search a term before understanding the business sentence, rewrite the sentence. A diagram label may retain a code identifier, but its immediately adjacent table must translate the identifier.

Use this term-card shape:

| 术语 | 大白话是什么 | English full name/缩写 | 本项目用来做什么 | 源码位置 |
|---|---|---|---|---|
| 示例：服务间调用 | 一个服务请另一个服务帮忙完成工作 | declarative HTTP client / Feign | Portal 或 Admin 调用 Center 的接口 | `path/to/file:line` |

### Semantic fields, configuration, and exceptions

For every material schema, protocol payload, persistence column, event field, or configuration key used in a selected problem, name the field/key, semantic role, producer and consumer (when known), validation/default/compatibility behavior, and why that shape is needed for the decision. Cite evidence and label inferred semantics.

State every bypass or unsupported exception explicitly: which caller, mode, payload, or environment does not follow the normal path; how it is detected; and whether it is intentionally supported, rejected, or unknown. Do not silently universalize a mechanism with an escape hatch.

### Problem triangle interview card

Each selected problem's Interview defense includes one compact card:

| Current choice | Failure boundary | Constraint change |
|---|---|---|
| What this snapshot chooses, with decisive evidence and cost. | The invalid input, timeout, concurrency, bypass, or unsupported case where the normal guarantee ends; include observed/rejected/unknown behavior. | One changed requirement and the smallest justified redesign or investigation; label it as inference when not implemented. |

This is one card per selected problem, not a fixed question quota. The learner must answer every corner without asserting that repository authors considered an unproven alternative.

## Coverage rules

Across the selected spine, cover:

- project value and one representative user journey;
- architecture boundary and state ownership;
- at least one complete runtime path;
- important failure behavior;
- one nontrivial design decision and alternative;
- project setup, configuration, and testing;
- production qualities only when the repository exposes them.

## Red flags

Rebuild the candidate list when:

- selected topics match a generic interview syllabus better than repository evidence;
- every topic is named after a dependency;
- no selected topic crosses a responsibility boundary;
- the most important user flow is absent;
- a topic has many claims but only README evidence;
- a pattern name appears before the variation or constraint it solves.
