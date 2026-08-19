# Transport Adapters

## Contents

1. Capability contract
2. Selection order
3. Connector or MCP adapter
4. `lark-cli` adapter
5. Conversion profile
6. Errors and polling

## Capability contract

An adapter must expose or emulate:

| Capability | Required behavior |
|---|---|
| `probe_auth` | Read-only authentication and version check |
| `get_parent` | Resolve and return tenant/space/parent identity |
| `get_node` | Read owned node identity, revision, title, and parent |
| `create_node` | Create one child only after confirmation |
| `update_document` | Update with a base-revision or equivalent conflict guard |
| `get_job` | Poll asynchronous work when the transport provides a job |
| `read_back` | Return revision plus content/block identity sufficient for verification |
| `limits` | Report observed payload, block, rate, and supported-content limits |

If a required mutation or verification capability is absent, remain in dry-run and report the missing capability.

## Selection order

For `--transport auto`:

1. Use an already connected Feishu/Lark app or connector with the required capabilities.
2. Use an already available Feishu/Lark MCP server with explicit tool schemas.
3. Use an installed and authenticated `lark-cli` after confirming its observed version and command contract.
4. Otherwise return a prerequisite; do not install or log in automatically.

Do not declare a hard MCP dependency in `agents/openai.yaml` when the Skill supports multiple transports.

## Connector or MCP adapter

Inspect callable tool names and schemas rather than guessing them. Map structured parameters directly; never embed tokens or titles in unescaped shell/JSON strings. Validate success using documented status and returned node/job identifiers.

If a tool can create but cannot read back or guard revisions, it is insufficient for non-dry-run publishing.

## `lark-cli` adapter

Treat CLI commands as versioned capabilities, not timeless syntax. Before use:

1. locate the executable without installing it;
2. inspect `--version` and command help;
3. confirm authentication read-only;
4. map structured inputs through supported argument/file mechanisms;
5. parse JSON responses and propagate returned IDs explicitly;
6. check process status and API-level status separately.

Stage converted Markdown in an OS-created unique temporary directory. Use direct process arguments rather than interpolated shell. Clean successful temporary state; retain only a sanitized recovery pointer after failure.

## Conversion profile

Discover supported Markdown blocks and Mermaid diagram types from the observed adapter/platform version where possible. Keep compatibility rules in the publisher, not the study package.

- Preserve headings, tables, code fences, links, and evidence IDs.
- Split at semantic document boundaries.
- Convert unsupported diagrams to a supported diagram, table, or fenced source with an explicit loss warning.
- Validate balanced fences and conversion counts before mutation.
- Prefer a chapter tree when single-document or block limits are uncertain.

## Errors and polling

| Class | Examples | Action |
|---|---|---|
| Blocking | unauthenticated, forbidden, invalid target, unsupported block, ownership/revision conflict | Stop and re-preview or request user action |
| Transient | rate limit, timeout before acknowledgement, documented server error | Bounded retry with jitter/backoff and server hint |
| Ambiguous | timeout after possible acknowledgement, missing job status | Mark unknown and reconcile by returned/known remote ID |

Use bounded polling with a recorded deadline. Reconcile ambiguous operations only through their returned or previously owned remote ID and verify the exact operation's revision/content after acknowledgement. If the deadline expires, preserve `unknown` and a resumable reconciliation record. Never issue another create merely because polling timed out.
