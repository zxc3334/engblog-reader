# Interview Training and Knowledge Audit

## Contents

1. Project explanation ladder
2. Question design
3. Follow-up trees
4. Scoring
5. Honest claims
6. Demonstration artifacts

## Project explanation ladder

Generate three versions from the same evidence:

- **30 seconds**: user problem, project role, one defining mechanism, honest learner relationship.
- **2 minutes**: add architecture, representative flow, design decision, and trade-off.
- **5 minutes**: add source mechanism, failure behavior, verification, limitation, and evolution idea.

Do not memorize three unrelated scripts. Keep a shared spine so the learner can expand or contract naturally.

For a Chinese beginner, write each version in two layers: first a plain-language answer a product owner could understand, then the technical detail with exact source symbols. Expand abbreviations on first use and never use a technology name as a substitute for explaining its job.

## Question design

Every question must test a specific gap and name its evidence in the private/reference section.

Before asking a question that contains a framework, protocol, storage, middleware, or domain abbreviation, add a one-line glossary hint in the learning material: `是什么 / 在本项目做什么 / 不用会怎样`. Questions should test understanding of the project mechanism, not the learner's ability to decode unexplained English.

| Level | Tests |
|---|---|
| Easy | project value, vocabulary, entrypoints, major responsibilities |
| Medium | runtime path, state ownership, configuration, extension point, tests |
| Hard | concurrency, consistency, security, failure recovery, framework internals |
| Evolution | scale or requirement change and resulting redesign |
| Counterfactual | replacement technology or rejected alternative |
| Debugging | symptom → hypotheses → evidence → discriminating experiment |

Avoid trivia, dependency-version recall, and questions answerable from README headings alone.

For every selected problem, add one **problem triangle card** to the reference material. Its prompts are `current choice` (decision, evidence, cost), `failure boundary` (where the normal guarantee ends, including bypass/unsupported behavior), and `constraint change` (what changed requirement would require re-evaluation). Link every prompt to its evidence IDs. This is one card per selected problem, not a global question-count target.

## Follow-up trees

Build each important tree through these layers when applicable:

```text
Problem and user impact
├── Current architecture
│   ├── Runtime sequence
│   └── State ownership
├── Source mechanism
│   ├── Framework extension
│   └── Configuration
├── Failure behavior
│   ├── Detection
│   ├── Retry/rollback/cleanup
│   └── Observability
├── Trade-off
│   ├── Alternative
│   └── Cost
└── Evolution
    ├── 10× load or data
    └── changed consistency/security requirement
```

Prune branches unsupported or irrelevant to the repository.

## Scoring

Score each dimension 0–4:

| Dimension | 0 | 2 | 4 |
|---|---|---|---|
| Accuracy | materially wrong | broadly right, gaps | precise and bounded |
| Evidence | none | names files/components | traces symbols/tests/runtime evidence |
| Mechanism | labels technology | explains project use | explains lifecycle and extension points |
| Trade-off | lists benefits | compares alternative | ties choice to constraints and costs |
| Failure reasoning | ignores failure | identifies obvious case | explains detection, state, recovery, observability |
| Communication | incoherent | understandable | layered, concise, handles follow-ups |

After each answer provide:

1. what was accurate;
2. the highest-impact missing point;
3. evidence to revisit;
4. one improved answer outline;
5. the next question selected from the weakest dimension.

Keep a table in Chapter 6 or an audit log:

| Date | Question | Scores | Evidence used | Misconception | Next unit |
|---|---|---|---|---|---|

## Honest claims

Classify candidate wording:

| Level | Allowed verb examples | Required proof |
|---|---|---|
| Studied | analyzed, traced, explained, compared | notes and evidence chain |
| Reproduced | ran, reproduced, verified, benchmarked | command/test/runtime result |
| Modified | implemented, extended, fixed, added | diff, test, personal change |
| Owned in production | designed, led, operated, improved | actual responsibility and outcome |

Never upgrade a claim level through prose. If proof is missing, recommend an exercise that would earn the next level.

Treat unmeasured performance language as a claim requiring runtime evidence. Do not convert implementation intent or a code-reading argument into QPS, latency, percentage improvement, or production outcome. Use `hypothesis` or `expected mechanism` until a reproducible measurement is recorded.

## Demonstration artifacts

Prepare only from verified content:

- a five-minute live demo with setup, action, expected result, and fallback screenshot/log plan;
- a one-page architecture talk sequence;
- the existing triangle card for each selected problem, with a smaller evidence-backed subset chosen for a time-limited live demonstration;
- a shortlist of decisive source files and symbols;
- a list of commands that were actually verified or explicitly marked unverified.
