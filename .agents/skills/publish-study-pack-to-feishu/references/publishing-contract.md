# Publishing Contract

## Contents

1. Canonical input
2. Publish state
3. Operation planning
4. Idempotency and recovery
5. Result contract

## Canonical input

The local study package is the source of truth. Read `analysis-manifest.json` and accept only package-relative paths listed in `analysis.outputs_created`. Reject absolute paths, `..` traversal, missing files, unowned detail pages, and a manifest whose strict profile fails.

Compute the package hash by sorting normalized relative paths, then hashing each path separator and raw file bytes. Exclude the publish-state file, transport logs, converted temporary files, caches, and operating-system metadata. Record the hash algorithm and adapter version.

## Publish state

Store JSON beside the package unless the user chooses another local path:

```json
{
  "schema_version": 1,
  "adapter": {"kind": "connector|mcp|lark-cli", "version": "observed"},
  "package": {"snapshot_id": "...", "hash": "sha256:..."},
  "destination": {"tenant": "sanitized", "space_id": "...", "parent_node": "..."},
  "mode": "create|update",
  "layout": "single|chapter-tree",
  "nodes": {
    "00-index.md": {"node_token": "...", "document_id": "...", "revision": 3}
  },
  "operations": [],
  "status": "preview|running|verified|partial|failed|unknown",
  "published_at": null
}
```

Do not store access tokens, refresh tokens, cookies, authorization headers, secrets, raw credential errors, or unrestricted response dumps. Sanitize user-facing tokens when the full value is not needed for recovery.

## Operation planning

Each operation records:

| Field | Meaning |
|---|---|
| `id` | Stable local operation ID |
| `source` | Package-relative source file |
| `action` | `create`, `update`, `no-op`, or separately confirmed `cleanup` |
| `remote_node` | Existing owned mapping, if any |
| `base_revision` | Required for update |
| `content_hash` | Converted content identity |
| `status` | `planned`, `acknowledged`, `verified`, `failed`, or `unknown` |
| `attempts` | Bounded attempt records without secrets |

Present create/update/no-op/cleanup counts before confirmation. Update mode requires a prior state mapping whose destination matches the probed destination. `overwrite` is only an update behavior with that owned mapping and a matching base revision; it is never valid during create. Title similarity does not establish ownership.

Confirmation is bound to the preview: it must arrive after the current preview and affirm the displayed destination and operation plan. A prior instruction to publish, disabling dry-run, or a generic grant of autonomy does not count. Any destination, mapping, action, content hash, or base-revision change invalidates the confirmation and requires a new preview.

## Idempotency and recovery

- Same package hash and fully verified mapping: return no-op.
- Same node, new hash, unchanged base revision: update in place.
- Revision drift: stop and re-preview; do not overwrite.
- Create acknowledged, content unverified: mark unknown and reconcile only by the returned ID; never issue another create for that operation.
- Some chapter nodes verified: mark partial and resume from the first non-verified operation.
- Cleanup: propose only for a node created by the current run and verified empty; require separate confirmation.

Write state atomically after each remote acknowledgement and verification.

Every reconciliation attempt has a recorded deadline and bounded polling policy. Expiry does not convert ambiguity into failure or success: preserve `unknown` with the known ID, last observation, and safe manual/next-run reconciliation step.

## Result contract

Return local snapshot/hash, adapter/capabilities, sanitized destination/mapping, operation counts, per-node revisions, read-back checks, unresolved conversions, state path, resumable next operation, links, and exactly one outcome: `verified`, `partial`, `failed`, or `unknown`.

Never report `verified` solely from an adapter exit code or create/update acknowledgement.
