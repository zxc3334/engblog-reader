# Evidence Standard

## Contents

1. Claim classes
2. Evidence record
3. Citation rules
4. Confidence
5. Diagram and interview evidence

## Claim classes

Label material claims with one of these classes:

| Class | Meaning |
|---|---|
| `FACT-SOURCE` | Directly established by implementation source |
| `FACT-CONFIG` | Established by build, environment, deployment, or runtime configuration |
| `FACT-TEST` | Behavior asserted by an automated test or fixture |
| `FACT-RUNTIME` | Behavior observed in a command, log, trace, response, or state change |
| `DOC-CLAIM` | Claimed by project documentation but not independently verified |
| `INFERENCE` | Best explanation derived from multiple facts; not directly stated |
| `HYPOTHESIS` | Testable explanation or risk awaiting verification |
| `UNKNOWN` | Evidence is missing or contradictory |

## Evidence record

Use unique, stable IDs such as `E-001`. Keep class and confidence tokens in English so they remain machine-checkable. `evidence-index.md` must contain exactly these columns:

| ID | Class | Claim supported | Location | Symbol/key/test/command | Snapshot | Confidence | Notes |
|---|---|---|---|---|---|---|---|

For source evidence, cite repository-relative `path:line` plus symbol when line numbers are stable. For configuration, cite the key or section. For tests, cite test name and assertion purpose. For runtime evidence, record the exact command and concise outcome; do not paste secrets or unbounded logs.

Every record's `Snapshot` value must exactly match `repository.snapshot_id` in `analysis-manifest.json`. A clean Git scope uses the commit as its snapshot ID. A dirty Git scope uses a deterministic working-tree content hash and separately records its base commit. A non-Git directory uses a deterministic content snapshot. Never describe current working-tree evidence as if it came from the base commit.

One evidence item may support multiple claims. One material claim may require multiple evidence items.

For beginner-facing term cards, cite the source that establishes the term's project-specific role. A general definition may be marked `背景知识`, but the sentence saying how the project uses the term must have a repository evidence ID. Do not use a glossary definition to smuggle in an unverified runtime behavior.

## Citation rules

- Add `[E-001]` adjacent to every architecture decision, runtime edge, state owner, failure behavior, security boundary, performance conclusion, and interview answer point.
- Every cited ID must resolve to exactly one evidence-index record. Do not create orphan records or reuse an ID for different evidence.
- Cite generated files only as supporting evidence and trace them back to their source input when possible.
- Cite docs as `DOC-CLAIM`, never silently upgrade them to implementation fact.
- Do not cite a directory path when a concrete file, symbol, config key, or test exists.
- Keep quotations short; paraphrase implementation behavior.
- When evidence conflicts, show both records and label the conclusion `UNKNOWN` or a bounded `INFERENCE`.

## Confidence

Use these exact canonical values:

- **High**: direct source/config plus test or runtime corroboration, or an unambiguous binding.
- **Medium**: direct static evidence with unexecuted behavior, or a multi-source inference.
- **Low**: documentation-only, unresolved dynamic binding, incomplete repository, or hypothesis.

Confidence describes proof quality, not prose certainty.

## Diagram and interview evidence

Every Mermaid diagram must be followed by a `Diagram evidence` or `图证据` table that maps each material participant or edge to one or more evidence IDs and labels inferred edges. Diagram layout requires no evidence; component existence and communication do.

Every strong interview answer must cite the evidence IDs the learner should be able to explain. Generic background knowledge may be included, but mark it as background rather than project fact.

The validator can check record shape, ID resolution, snapshots, links, and required sections. It cannot decide whether every prose claim is material or whether a diagram mapping is semantically honest. Record completed human review in `analysis.manual_checks`; leave a flag `false` rather than claiming an audit that did not happen.
