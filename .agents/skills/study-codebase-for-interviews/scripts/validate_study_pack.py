#!/usr/bin/env python3
"""Validate a codebase-study package against its evidence and output contracts."""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path
from urllib.parse import unquote


COMMON_FILES = (
    "evidence-index.md",
    "analysis-manifest.json",
)

CHAPTER_FILES = (
    "01-requirements-and-context.md",
    "02-core-problem-reasoning.md",
    "03-architecture-and-decisions.md",
    "04-runtime-flows.md",
    "05-testing-and-verification.md",
    "06-interview-and-growth.md",
)

PROFILE_FILES = {
    "six-chapter": ("00-index.md", *CHAPTER_FILES, *COMMON_FILES),
    "interview-only": ("06-interview-and-growth.md", *COMMON_FILES),
}
EVIDENCE_CLASSES = {
    "FACT-SOURCE", "FACT-CONFIG", "FACT-TEST", "FACT-RUNTIME", "DOC-CLAIM",
    "INFERENCE", "HYPOTHESIS", "UNKNOWN",
}
CONFIDENCE_VALUES = {"High", "Medium", "Low"}
EVIDENCE_HEADER = (
    "ID", "Class", "Claim supported", "Location", "Symbol/key/test/command",
    "Snapshot", "Confidence", "Notes",
)
MANUAL_CHECKS = (
    "material_claim_evidence", "diagram_edge_mapping", "problem_spine_completeness",
    "resume_claim_honesty",
)
DETAIL_PREFIXES = ("topics/", "flows/", "modules/")
PLACEHOLDER_PATTERNS = (
    re.compile(r"\[TODO(?:[^\]]*)\]", re.IGNORECASE),
    re.compile(r"\b(?:TODO|FIXME|TBD)\s*:", re.IGNORECASE),
    re.compile(r"^\s*(?:TODO|FIXME|TBD)\s*$", re.IGNORECASE | re.MULTILINE),
    re.compile(r"lorem\s+ipsum", re.IGNORECASE),
    re.compile(r"待补充|占位符"),
)
LINK_PATTERN = re.compile(r"!?\[[^\]]*\]\(([^)]+)\)")
EVIDENCE_PATTERN = re.compile(r"\[E-\d{3,}\]")
SOURCE_LOCATION_PATTERN = re.compile(r"^(?![\\/])(?!(?:[A-Za-z]:[\\/]))[^:]+:\d+$")
MERMAID_PATTERN = re.compile(r"```mermaid\s*\n.*?\n```", re.IGNORECASE | re.DOTALL)
MARKDOWN_TABLE_PATTERN = re.compile(
    r"^\s*\|[^\n]+\|\s*$\n^\s*\|(?:\s*:?-{3,}:?\s*\|)+\s*$",
    re.MULTILINE,
)
LEARNING_SECTION_ALIASES = {
    "First-read task / 首次阅读任务": ("first-read task", "首次阅读任务"),
    "Understanding check / 理解检查": ("understanding check", "理解检查"),
    "After this unit / 学完你能": ("after this unit", "学完你能"),
    "Key evidence / 关键证据": ("key evidence", "关键证据"),
    "What remains uncertain / 仍不确定": ("what remains uncertain", "仍不确定"),
    "Interview bridge / 面试衔接": ("interview bridge", "面试衔接"),
}
CHINESE_LEARNING_HEADINGS = (
    "首次阅读任务",
    "理解检查",
    "学完你能",
    "关键证据",
    "仍不确定",
    "面试衔接",
)
CJK_PATTERN = re.compile(r"[\u3400-\u9fff]")
BEGINNER_TERM_PATTERN = re.compile(r"术语卡|术语表|名词解释|概念卡")
PLAIN_LANGUAGE_PATTERN = re.compile(r"大白话|通俗|生活类比|简单说|白话流程|先把.*理解成|用户动作")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", help="Learning-package directory")
    parser.add_argument("--profile", choices=tuple(PROFILE_FILES), default="six-chapter")
    parser.add_argument("--strict", action="store_true", help="Treat warnings as failures")
    parser.add_argument("--json", action="store_true", help="Emit machine-readable results")
    return parser.parse_args()


def read_text(path: Path, errors: list[str]) -> str:
    try:
        return path.read_text(encoding="utf-8-sig")
    except (OSError, UnicodeError) as exc:
        errors.append(f"cannot read UTF-8 file {path.name}: {exc}")
        return ""


def validate_local_links(root: Path, path: Path, text: str, errors: list[str]) -> set[str]:
    links: set[str] = set()
    for raw_target in LINK_PATTERN.findall(text):
        target = raw_target.strip().strip("<>")
        if not target or target.startswith(("#", "http://", "https://", "mailto:", "data:")):
            continue
        target = unquote(target.split("#", 1)[0].split("?", 1)[0])
        if not target:
            continue
        candidate = (path.parent / target).resolve()
        try:
            candidate.relative_to(root.resolve())
        except ValueError:
            errors.append(f"local link escapes package: {path.relative_to(root)} -> {raw_target}")
            continue
        if not candidate.exists():
            errors.append(f"broken local link: {path.relative_to(root)} -> {raw_target}")
            continue
        links.add(candidate.relative_to(root.resolve()).as_posix())
    return links


def parse_table_row(line: str) -> list[str] | None:
    line = line.strip()
    if not line.startswith("|") or not line.endswith("|"):
        return None
    return [cell.strip() for cell in line[1:-1].split("|")]


def parse_evidence_index(text: str, errors: list[str]) -> dict[str, dict[str, str]]:
    lines = text.splitlines()
    header_at = next((index for index, line in enumerate(lines) if parse_table_row(line) == list(EVIDENCE_HEADER)), None)
    if header_at is None:
        errors.append("evidence-index.md must contain the exact required evidence-table columns")
        return {}
    if header_at + 1 >= len(lines) or not (cells := parse_table_row(lines[header_at + 1])) or not all(re.fullmatch(r":?-{3,}:?", cell.replace(" ", "")) for cell in cells):
        errors.append("evidence-index.md evidence table is missing its Markdown separator row")
        return {}
    records: dict[str, dict[str, str]] = {}
    for number, line in enumerate(lines[header_at + 2:], header_at + 3):
        cells = parse_table_row(line)
        if cells is None:
            if line.strip():
                break
            continue
        if len(cells) != len(EVIDENCE_HEADER):
            errors.append(f"evidence-index.md:{number} has {len(cells)} columns; expected 8")
            continue
        record = dict(zip(EVIDENCE_HEADER, cells))
        evidence_id = record["ID"]
        if not re.fullmatch(r"\[E-\d{3,}\]", evidence_id):
            errors.append(f"evidence-index.md:{number} has invalid evidence ID: {evidence_id!r}")
            continue
        if evidence_id in records:
            errors.append(f"evidence-index.md has duplicate evidence ID: {evidence_id}")
            continue
        if record["Class"] not in EVIDENCE_CLASSES:
            errors.append(f"evidence-index.md:{number} has invalid class {record['Class']!r}")
        if record["Confidence"] not in CONFIDENCE_VALUES:
            errors.append(f"evidence-index.md:{number} has invalid confidence {record['Confidence']!r}")
        if not all(record.values()):
            errors.append(f"evidence-index.md:{number} has an empty required cell")
        location = record["Location"].strip("`")
        if record["Class"] == "FACT-SOURCE" and not SOURCE_LOCATION_PATTERN.fullmatch(location):
            errors.append(f"evidence-index.md:{number} FACT-SOURCE Location must be repository-relative path:line")
        records[evidence_id] = record
    if not records:
        errors.append("evidence-index.md contains no valid evidence records")
    return records


def is_package_relative(value: object) -> bool:
    if not isinstance(value, str):
        return False
    value = value.replace("\\", "/")
    return bool(value) and not value.startswith("/") and not re.match(r"^[A-Za-z]:/", value) and ".." not in value.split("/")


def validate_manifest(path: Path, errors: list[str], warnings: list[str]) -> dict:
    try:
        data = json.loads(path.read_text(encoding="utf-8-sig"))
    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        errors.append(f"invalid analysis-manifest.json: {exc}")
        return {}

    for key in ("schema_version", "generated_at", "repository", "request", "inventory", "analysis"):
        if key not in data:
            errors.append(f"manifest missing top-level key: {key}")

    request = data.get("request", {})
    if not isinstance(request, dict):
        errors.append("manifest request must be an object")
    elif request.get("profile") not in PROFILE_FILES:
        errors.append("manifest request.profile must be six-chapter or interview-only")
    elif request.get("teaching_profile") is not None and request.get("teaching_profile") not in {
        "beginner-first",
        "layered-technical",
        "legacy",
    }:
        errors.append("manifest request.teaching_profile must be beginner-first, layered-technical, or legacy")

    repository = data.get("repository", {})
    if not isinstance(repository, dict):
        errors.append("manifest repository must be an object")
        repository = {}
    for key in ("root_name", "scope_path", "is_git", "snapshot_kind", "snapshot_id", "snapshot_complete", "scope_dirty"):
        if key not in repository:
            errors.append(f"manifest repository missing key: {key}")
    snapshot_id = repository.get("snapshot_id")
    if not isinstance(snapshot_id, str) or not (re.fullmatch(r"sha256:[0-9a-f]{64}", snapshot_id) or re.fullmatch(r"[0-9a-fA-F]{7,64}", snapshot_id)):
        errors.append("manifest repository.snapshot_id must be a sha256 content snapshot or Git commit")
    snapshot_kind = repository.get("snapshot_kind")
    if snapshot_kind not in {"git-commit", "working-tree", "content-snapshot"}:
        errors.append("manifest repository.snapshot_kind must be git-commit, working-tree, or content-snapshot")
    elif snapshot_kind == "git-commit" and not isinstance(snapshot_id, str) or (
        snapshot_kind == "git-commit" and not re.fullmatch(r"[0-9a-fA-F]{7,64}", snapshot_id)
    ):
        errors.append("git-commit snapshot_kind requires a Git commit snapshot_id")
    elif snapshot_kind in {"working-tree", "content-snapshot"} and (
        not isinstance(snapshot_id, str) or not re.fullmatch(r"sha256:[0-9a-f]{64}", snapshot_id)
    ):
        errors.append(f"{snapshot_kind} snapshot_kind requires a sha256 content snapshot_id")
    if isinstance(repository, dict) and repository.get("is_git") and repository.get("dirty") is None:
        warnings.append("manifest does not establish whether the worktree was dirty")
    if isinstance(repository, dict) and repository.get("scope_dirty") is None:
        warnings.append("manifest does not establish whether the analyzed scope was dirty")

    analysis = data.get("analysis", {})
    required_analysis = (
        "selected_problems",
        "selected_flows",
        "selected_modules",
        "files_inspected",
        "commands_run",
        "outputs_created",
        "unresolved_questions",
        "unverified_runtime_claims",
        "manual_checks",
    )
    if not isinstance(analysis, dict):
        errors.append("manifest analysis must be an object")
    else:
        for key in required_analysis:
            if key not in analysis:
                errors.append(f"manifest analysis missing key: {key}")
        for key in ("outputs_created", "previous_outputs", "retired_outputs"):
            if key in analysis and not isinstance(analysis[key], list):
                errors.append(f"manifest analysis.{key} must be a list")
            for item in analysis.get(key, []) if isinstance(analysis.get(key, []), list) else []:
                if not is_package_relative(item):
                    errors.append(f"manifest analysis.{key} must use package-relative paths: {item!r}")
        checks = analysis.get("manual_checks")
        if not isinstance(checks, dict):
            errors.append("manifest analysis.manual_checks must be an object")
        else:
            for key in MANUAL_CHECKS:
                if not isinstance(checks.get(key), bool):
                    errors.append(f"manifest analysis.manual_checks.{key} must be boolean")
                elif not checks[key]:
                    warnings.append(f"manual check not completed: {key}")
        if not analysis.get("selected_problems"):
            warnings.append("manifest has no selected problems")
        if not analysis.get("files_inspected"):
            warnings.append("manifest has no recorded files_inspected")
    return data


def section_body(text: str, aliases: tuple[str, ...]) -> str | None:
    alias_pattern = "|".join(re.escape(alias) for alias in aliases)
    heading = re.search(
        rf"^#{{2,6}}\s+(?:{alias_pattern})(?:\s*[（(][^）)]*[）)])?\s*$",
        text,
        re.IGNORECASE | re.MULTILINE,
    )
    if not heading:
        return None
    following = text[heading.end():]
    next_heading = re.search(r"^#{1,6}\s+", following, re.MULTILINE)
    return following[:next_heading.start() if next_heading else len(following)]


def validate_chapter_structure(filename: str, text: str, errors: list[str]) -> None:
    bodies: dict[str, str] = {}
    for label, aliases in LEARNING_SECTION_ALIASES.items():
        body = section_body(text, aliases)
        if body is None:
            errors.append(f"chapter missing required learning section ({label}): {filename}")
        else:
            bodies[label] = body
    outcomes = bodies.get("After this unit / 学完你能")
    if outcomes is not None:
        outcome_items = re.findall(r"^\s*[-*+]\s+\S.*$", outcomes, re.MULTILINE)
        if not 2 <= len(outcome_items) <= 4:
            errors.append(f"After this unit / 学完你能 must contain 2–4 bullet outcomes: {filename}")
    signals = {
        "01-requirements-and-context.md": ("scenario|context|场景|上下文", "entrypoint|glossary|入口|术语", "start|test|inspect|启动|测试|检查"),
        "02-core-problem-reasoning.md": ("why|what|scenario|为什么|是什么|场景", "alternative|trade-off|替代|权衡", "failure|verification|失败|验证"),
        "03-architecture-and-decisions.md": ("boundary|component|边界|组件", "state.*ownership|状态.*归属", "limit|evolution|局限|演进"),
        "04-runtime-flows.md": ("flow.*catalog|流程.*清单", "state|output|failure|状态|输出|失败", "debug|trace|调试|追踪"),
        "05-testing-and-verification.md": ("test|verification|测试|验证", "executed|skipped|blocked|observed|执行|跳过|阻塞|观测", "gap|coverage|unknown|缺口|覆盖|未知"),
        "06-interview-and-growth.md": ("summary|highlight|总结|亮点", "debt|improvement|growth|技术债|改进|成长", "30.*second|2.*minute|5.*minute|30.*秒|2.*分钟|5.*分钟", "follow-up|question|追问|问题", "audit|rubric|answer log|审计|评分|回答记录", "resume|ownership|简历|归属", "demo|演示"),
    }
    for signal in signals[filename]:
        if not re.search(signal, text, re.IGNORECASE):
            errors.append(f"chapter missing key teaching content ({signal}): {filename}")
    if not MERMAID_PATTERN.search(text) and not MARKDOWN_TABLE_PATTERN.search(text):
        errors.append(f"chapter has no useful visualization (Mermaid or Markdown table): {filename}")


def validate_beginner_teaching_contract(
    filename: str,
    text: str,
    errors: list[str],
) -> None:
    """Enforce the Chinese beginner language contract for new beginner-first packages."""
    in_fence = False
    headings: list[str] = []
    for line in text.splitlines():
        if line.strip().startswith("```"):
            in_fence = not in_fence
            continue
        if not in_fence and re.match(r"^#{1,6}\s+", line):
            headings.append(re.sub(r"^#{1,6}\s+", "", line).strip())

    for heading in headings:
        if not CJK_PATTERN.search(heading):
            errors.append(
                f"beginner-first Chinese package requires Chinese-first heading: {filename}: {heading}"
            )

    for required in CHINESE_LEARNING_HEADINGS:
        if not any(heading.startswith(required) for heading in headings):
            errors.append(f"beginner-first chapter missing Chinese section ({required}): {filename}")

    if not BEGINNER_TERM_PATTERN.search(text):
        errors.append(f"beginner-first chapter missing glossary/term-card content: {filename}")
    if not PLAIN_LANGUAGE_PATTERN.search(text):
        errors.append(f"beginner-first chapter missing plain-language explanation: {filename}")

    if filename == "01-requirements-and-context.md":
        if not re.search(r"需求|场景|用户动作", text):
            errors.append("beginner-first Chapter 1 must explain requirements through a user scenario")
        if not re.search(r"明确|显式|推断|推理|未知", text):
            errors.append("beginner-first Chapter 1 must separate explicit, inferred, and unknown requirements")


def validate_mermaid_evidence(relative: str, text: str, errors: list[str]) -> int:
    diagrams = list(MERMAID_PATTERN.finditer(text))
    for diagram in diagrams:
        following = text[diagram.end():]
        next_heading = re.search(r"^#{1,6}\s", following, re.MULTILINE)
        nearby = following[:next_heading.start() if next_heading else len(following)]
        if not re.search(r"diagram evidence", nearby, re.IGNORECASE) or not EVIDENCE_PATTERN.search(nearby):
            errors.append(f"Mermaid diagram lacks following Diagram evidence mapping: {relative}")
    return len(diagrams)


def main() -> int:
    args = parse_args()
    root = Path(args.target).resolve()
    errors: list[str] = []
    warnings: list[str] = []

    if not root.is_dir():
        print(f"error: target is not a directory: {root}", file=sys.stderr)
        return 2

    required_files = PROFILE_FILES[args.profile]
    for filename in required_files:
        if not (root / filename).is_file():
            errors.append(f"missing required file for {args.profile}: {filename}")

    texts: dict[str, str] = {}
    document_links: dict[str, set[str]] = {}
    for path in sorted(root.rglob("*.md")):
        text = read_text(path, errors)
        relative = path.relative_to(root).as_posix()
        texts[relative] = text
        document_links[relative] = validate_local_links(root, path, text, errors)
        for pattern in PLACEHOLDER_PATTERNS:
            match = pattern.search(text)
            if match:
                line = text.count("\n", 0, match.start()) + 1
                errors.append(f"placeholder marker in {relative}:{line}: {match.group(0)}")

    manifest = validate_manifest(root / "analysis-manifest.json", errors, warnings) if (root / "analysis-manifest.json").is_file() else {}
    repository = manifest.get("repository", {}) if isinstance(manifest, dict) else {}
    snapshot_id = repository.get("snapshot_id") if isinstance(repository, dict) else None
    analysis = manifest.get("analysis", {}) if isinstance(manifest, dict) else {}
    request = manifest.get("request", {}) if isinstance(manifest, dict) else {}
    if isinstance(request, dict) and request.get("profile") and request.get("profile") != args.profile:
        errors.append(
            f"validator profile {args.profile} does not match manifest request.profile {request.get('profile')}"
        )
    index = texts.get("00-index.md", "")
    if args.profile == "six-chapter":
        for chapter in CHAPTER_FILES:
            if chapter not in document_links.get("00-index.md", set()):
                errors.append(f"00-index.md must contain a working Markdown link to chapter: {chapter}")
        if snapshot_id and snapshot_id not in index:
            errors.append("00-index.md does not contain the declared source snapshot")
    if index and not re.search(r"dirty|clean|工作树|未提交|干净", index, re.IGNORECASE):
        warnings.append("00-index.md does not clearly state worktree cleanliness")

    active_chapters = CHAPTER_FILES if args.profile == "six-chapter" else ("06-interview-and-growth.md",)
    beginner_first = isinstance(request, dict) and request.get("teaching_profile") == "beginner-first"
    cited_ids: Counter[str] = Counter()
    mermaid_count = 0
    markdown_table_count = 0
    for relative, text in texts.items():
        if relative != "evidence-index.md":
            cited_ids.update(EVIDENCE_PATTERN.findall(text))
        mermaid_count += validate_mermaid_evidence(relative, text, errors)
        markdown_table_count += len(MARKDOWN_TABLE_PATTERN.findall(text))
    for chapter in active_chapters:
        text = texts.get(chapter, "")
        if text and not EVIDENCE_PATTERN.search(text):
            errors.append(f"chapter has no evidence citation: {chapter}")
        if text:
            validate_chapter_structure(chapter, text, errors)
            if beginner_first:
                validate_beginner_teaching_contract(chapter, text, errors)

    records = parse_evidence_index(texts.get("evidence-index.md", ""), errors)
    for evidence_id in sorted(cited_ids):
        if evidence_id not in records:
            errors.append(f"unknown evidence ID cited by package: {evidence_id}")
    for evidence_id, record in records.items():
        if snapshot_id and record["Snapshot"] != snapshot_id:
            errors.append(f"evidence {evidence_id} snapshot does not match manifest repository.snapshot_id")
        if not cited_ids[evidence_id]:
            warnings.append(f"evidence record is not cited by a study document: {evidence_id}")
    outputs = set(analysis.get("outputs_created", [])) if isinstance(analysis, dict) and isinstance(analysis.get("outputs_created"), list) else set()
    retired = set(analysis.get("retired_outputs", [])) if isinstance(analysis, dict) and isinstance(analysis.get("retired_outputs"), list) else set()
    for filename in required_files:
        if filename not in outputs:
            errors.append(f"manifest outputs_created does not own required package file: {filename}")
    all_links = set().union(*document_links.values()) if document_links else set()
    detail_pages = 0
    orphan_detail_pages = 0
    for relative in sorted(texts):
        if relative.startswith(DETAIL_PREFIXES):
            detail_pages += 1
            if relative not in outputs:
                errors.append(f"detail page is not owned by manifest outputs_created: {relative}")
                orphan_detail_pages += 1
            if relative not in all_links:
                errors.append(f"detail page is not linked by the package: {relative}")
                orphan_detail_pages += 1
    for output in outputs:
        if output not in retired and not (root / output).exists():
            errors.append(f"manifest outputs_created references missing file: {output}")

    evidence_by_class = Counter(record.get("Class") for record in records.values())
    unverified_runtime_claims = analysis.get("unverified_runtime_claims", []) if isinstance(analysis, dict) else []
    unresolved_questions = analysis.get("unresolved_questions", []) if isinstance(analysis, dict) else []
    quality = {
        "evidence_records": len(records),
        "evidence_by_class": dict(sorted(evidence_by_class.items())),
        "evidence_citations": sum(cited_ids.values()),
        "uncited_evidence_records": sum(not cited_ids[evidence_id] for evidence_id in records),
        "unknown_records": evidence_by_class["UNKNOWN"],
        "hypothesis_records": evidence_by_class["HYPOTHESIS"],
        "unknown_or_hypothesis_records": sum(record.get("Class") in {"UNKNOWN", "HYPOTHESIS"} for record in records.values()),
        "unknown_or_hypothesis_citations": sum(cited_ids[item] for item, record in records.items() if record.get("Class") in {"UNKNOWN", "HYPOTHESIS"}),
        "unresolved_questions": len(unresolved_questions) if isinstance(unresolved_questions, list) else 0,
        "unverified_runtime_claims": len(unverified_runtime_claims) if isinstance(unverified_runtime_claims, list) else 0,
        "mermaid_diagrams": mermaid_count,
        "markdown_tables": markdown_table_count,
        "unmapped_mermaid_diagrams": sum("Mermaid diagram lacks" in error for error in errors),
        "detail_pages": detail_pages,
        "orphan_detail_pages": orphan_detail_pages,
        "validation_errors": len(errors),
        "validation_warnings": len(warnings),
        "completed_manual_checks": sum(bool(analysis.get("manual_checks", {}).get(key)) for key in MANUAL_CHECKS) if isinstance(analysis, dict) else 0,
    }
    result = {
        "target": str(root),
        "profile": args.profile,
        "strict": args.strict,
        "errors": errors,
        "warnings": warnings,
        "quality": quality,
        "statistics": quality,
        "valid": not errors and (not args.strict or not warnings),
    }
    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
    else:
        print(f"Study pack: {root}")
        print(f"Errors: {len(errors)}; Warnings: {len(warnings)}")
        print("Quality: " + ", ".join(f"{key}={value}" for key, value in quality.items()))
        for error in errors:
            print(f"ERROR: {error}")
        for warning in warnings:
            print(f"WARNING: {warning}")
        if result["valid"]:
            print("VALID")
        elif args.strict and not errors and warnings:
            print("STRICT: warnings make this package invalid")
    return 0 if result["valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
