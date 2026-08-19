---
name: publish-study-pack-to-feishu
description: "Publish a validated Markdown study package to Feishu/Lark Wiki through an available connector, MCP tool, or lark-cli adapter with dry-run, confirmation, idempotency, and read-back verification. Use to publish, export, upload, sync, republish, preview, resume, or verify a learning package, project-study document, Markdown chapters, evidence index, interview kit, Feishu Wiki node, Lark document, or remote documentation tree. Trigger on requests such as '发布到飞书', '同步学习包到飞书 Wiki', '把项目解读传到飞书', '预览飞书发布计划', '更新已有飞书文档', or '续传上次失败的发布'."
---

# Publish Study Pack to Feishu

IRON LAW: REMOTE STATE CHANGES REQUIRE A VALIDATED LOCAL PACKAGE, AN EXACT DESTINATION PREVIEW, AND EXPLICIT USER CONFIRMATION; AN UNVERIFIED REMOTE OUTCOME IS NEVER SUCCESS.

This skill is a publishing adapter. It does not analyze a repository or repair learning content. Use `study-codebase-for-interviews` first when the package does not exist or fails local content validation.

## Options

Interpret natural-language equivalents; literal flags are optional.

| Option | Meaning | Default |
|---|---|---|
| `<package_dir>` | Validated local learning package | Required |
| `--parent <wiki-url>` | Exact Feishu/Lark Wiki parent node | Required for create |
| `--mode create\|update` | Create a child tree or update an owned mapping | `create` |
| `--layout single\|chapter-tree` | One remote document or index plus chapter children | `chapter-tree` |
| `--dry-run` | Inspect, convert, and preview without remote writes | On |
| `--state <path>` | Local publish-state file | `<package_dir>/feishu-publish-state.json` |
| `--transport auto\|connector\|mcp\|lark-cli` | Publishing adapter | `auto` |
| `--resume` | Continue a partial operation from owned state | Off |

## Workflow

Copy this checklist and check off items as you complete them:

```
Feishu Publish Progress

- [ ] Step 0: Resolve package, destination, mode, layout, and dry-run ⚠️ REQUIRED
- [ ] Step 1: Validate local package and compute package hash ⛔ BLOCKING
- [ ] Step 2: Probe transport and destination read-only ⛔ BLOCKING
- [ ] Step 3: Build conversion, ownership, and operation preview ⚠️ REQUIRED
- [ ] Step 4: Confirm exact remote mutations ⚠️ REQUIRED
- [ ] Step 5: Publish with revision guards and resumable state
- [ ] Step 6: Poll and read back remote content ⚠️ REQUIRED
- [ ] Step 7: Report verified, partial, failed, or unknown outcome
```

## Step 0: Resolve Scope

Identify the package directory, target tenant/space/parent, create or update mode, layout, transport preference, and state path. Capture the user's expected destination identity (at minimum the displayed parent title plus tenant or space when available) so the read-only probe has a human-approved baseline. Default to `--dry-run` whenever the user has not explicitly requested the remote write.

Turning dry-run off only arms a possible mutation after Step 4. It is never confirmation by itself.

Read [references/publishing-contract.md](references/publishing-contract.md) before inspecting publish state. Accept only package-relative content owned by `analysis-manifest.json`. Never treat a remote document discovered by title alone as owned.

## Step 1: Validate Local Package ⛔ BLOCKING

Locate the producing study skill and run its strict validator with the profile recorded by the manifest. Stop on validation errors. Compute a deterministic package hash from normalized package-relative paths and bytes, excluding publish state and temporary conversion files.

If the manifest snapshot, evidence index, or generated-file ownership is missing, return the validation failure and route content repair back to `study-codebase-for-interviews`.

## Step 2: Probe Transport and Destination ⛔ BLOCKING

Load [references/transport-adapters.md](references/transport-adapters.md). Select the first user-authorized adapter that exposes every required capability. Probe version, authentication state, write limits, supported content blocks, and destination metadata using read-only operations.

Authentication is a user-performed prerequisite. Never start interactive login, install software, or request new permissions implicitly. Validate the parent URL structurally and confirm that the returned tenant, space, parent token, and title match the preview target.

## Step 3: Build Preview

Choose `single` only when the adapter can safely write and verify the complete converted document. Prefer `chapter-tree` when payload/block limits, independent updates, or recovery favor smaller documents. Split at Markdown heading/AST boundaries; keep code fences, Mermaid blocks, tables, and evidence citations intact.

Render a preview containing package snapshot/hash, sanitized destination, adapter, mode/layout, title/node plan, create/update/no-op operations with base revisions, conversion losses, owned mappings, partial recovery state, and any optional cleanup.

If `--dry-run` remains on, stop after this preview. If it is off, still stop and wait at Step 4; do not mutate in the same response that first reveals the plan.

## Step 4: Confirm ⚠️ REQUIRED

Ask for confirmation after showing the exact preview. A valid confirmation is an affirmative response made after that preview which accepts its destination and mutation plan. A request made before the preview (for example, “publish directly”), a generic grant of autonomy, or merely disabling dry-run does not satisfy this gate. Confirmation covers only the listed destination, node mapping, mode, layout, base revisions, and operations. Re-preview after any material change or remote revision drift.

Remote cleanup is a separate confirmation. It may target only a node created by the current operation and verified empty. Never delete or overwrite an unowned node.

## Step 5: Publish

Create or update one node at a time. `overwrite` is valid only as an `update` operation against an owned mapping with a matching base revision; it is never a create shortcut. Persist sanitized state after each acknowledged operation so `--resume` can continue without duplicating nodes. Use package hash for no-op detection and base revision for update guards. Apply bounded retries only to documented transient failures; honor retry hints.

Treat authentication/authorization, invalid input, ownership conflict, unsupported content, and revision conflict as blocking failures.

## Step 6: Verify ⚠️ REQUIRED

Poll boundedly with backoff using a returned job identifier or revision endpoint. Compare pre/post revision, parent mapping, title, expected node count, and read-back content or adapter-supported content hash. A fixed sleep, process exit code, or `revision_id > 1` is insufficient.

Classify timeout or ambiguous write acknowledgement as `unknown`. Reconcile only through the returned or previously owned remote ID, using a bounded read-only polling deadline recorded in state. If reconciliation cannot establish the exact operation's revision and content identity by the deadline, keep the outcome `unknown`, preserve state, and do not retry by creating another document.

## Step 7: Deliver

Report package hash, adapter, sanitized destination, node mapping, pre/post revisions, attempts, read-back checks, state path, limitations, and links. Use exactly one outcome: `verified`, `partial`, `failed`, or `unknown`.

## Anti-Patterns

- Re-analyzing source code inside the publisher.
- Creating a node before local validation and destination preview.
- Updating a title match with no owned remote-node mapping.
- Splitting by fixed line count and breaking a code fence, table, or Mermaid block.
- Concatenating local chunks and calling the single upload “chunked publishing.”
- Using fixed sleeps or revision existence as proof of current-content success.
- Recreating a document after an ambiguous timeout.
- Persisting credentials, authorization headers, or unsanitized logs.
- Hard-coding mutable Feishu capabilities into the core study skill.

## Pre-Delivery Checklist

- [ ] The local strict validator passed for the recorded profile.
- [ ] Package hash excludes state and temporary files.
- [ ] Destination identity came from a read-only probe, not URL string slicing alone.
- [ ] The user confirmed the exact remote mutation plan after preview.
- [ ] Every update has owned mapping and a base-revision guard.
- [ ] State contains no credentials and is sufficient for resume/reconciliation.
- [ ] Read-back establishes the reported outcome; ambiguity is labeled `unknown`.
- [ ] No placeholder markers remain in delivered publisher artifacts.
