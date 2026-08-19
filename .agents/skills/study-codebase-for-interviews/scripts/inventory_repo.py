#!/usr/bin/env python3
"""Create a deterministic, content-light inventory for a repository study run."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import subprocess
import sys
import tempfile
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


IGNORED_DIRS = {
    ".git",
    ".hg",
    ".svn",
    ".idea",
    ".vscode",
    ".next",
    ".nuxt",
    ".turbo",
    ".cache",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".tox",
    ".venv",
    "venv",
    "__pycache__",
    "node_modules",
    "bower_components",
    "coverage",
    "dist",
    "build",
    "out",
    "target",
    "vendor",
}

MANIFEST_NAMES = {
    "package.json",
    "pyproject.toml",
    "setup.py",
    "setup.cfg",
    "requirements.txt",
    "pom.xml",
    "build.gradle",
    "build.gradle.kts",
    "settings.gradle",
    "settings.gradle.kts",
    "go.mod",
    "Cargo.toml",
    "Gemfile",
    "composer.json",
    "mix.exs",
    "pubspec.yaml",
    "Package.swift",
    "CMakeLists.txt",
    "Makefile",
}

LOCKFILE_NAMES = {
    "package-lock.json",
    "pnpm-lock.yaml",
    "yarn.lock",
    "bun.lock",
    "bun.lockb",
    "uv.lock",
    "poetry.lock",
    "Pipfile.lock",
    "Cargo.lock",
    "go.sum",
    "Gemfile.lock",
    "composer.lock",
    "mix.lock",
    "Podfile.lock",
}

INSTRUCTION_NAMES = {
    "AGENTS.md",
    "CLAUDE.md",
    "CONTRIBUTING.md",
    "CODE_OF_CONDUCT.md",
}

ENTRYPOINT_NAMES = {
    "__main__.py",
    "main.py",
    "app.py",
    "server.py",
    "cli.py",
    "manage.py",
    "main.ts",
    "main.tsx",
    "main.js",
    "main.jsx",
    "index.ts",
    "index.tsx",
    "index.js",
    "index.jsx",
    "server.ts",
    "server.js",
    "Program.cs",
    "Main.java",
    "main.go",
    "main.rs",
    "lib.rs",
    "Application.kt",
    "Main.kt",
    "main.rb",
    "config.ru",
    "main.php",
    "index.php",
    "main.ex",
    "main.exs",
    "main.dart",
    "main.swift",
    "main.c",
    "main.cc",
    "main.cpp",
    "main.lua",
    "main.sh",
    "main.ps1",
    "index.html",
}

DEPLOYMENT_NAMES = {
    "Dockerfile",
    "docker-compose.yml",
    "docker-compose.yaml",
    "compose.yml",
    "compose.yaml",
    "Procfile",
    "render.yaml",
    "vercel.json",
    "netlify.toml",
    "fly.toml",
    "serverless.yml",
    "serverless.yaml",
    "wrangler.toml",
    "helmfile.yaml",
    "Chart.yaml",
}

CONFIG_SUFFIXES = (
    ".config.js",
    ".config.cjs",
    ".config.mjs",
    ".config.ts",
    ".config.json",
    ".ini",
    ".toml",
    ".properties",
)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo", help="Repository or scoped subproject root")
    parser.add_argument("--output", required=True, help="Manifest JSON path")
    parser.add_argument("--mode", choices=("quick", "standard", "deep"), default="standard")
    parser.add_argument("--language", choices=("zh", "en"), default="zh")
    parser.add_argument(
        "--audience",
        choices=("beginner", "interview", "contributor", "maintainer"),
        default=None,
        help="Learner level recorded in the manifest; zh defaults to beginner when omitted",
    )
    parser.add_argument(
        "--profile",
        choices=("six-chapter", "interview-only"),
        default="six-chapter",
        help="Output contract recorded for downstream validation and publishing",
    )
    parser.add_argument("--max-files", type=int, default=50_000)
    parser.add_argument("--exclude", action="append", default=[], metavar="PATH", help="Exclude a path (repeatable)")
    parser.add_argument("--update-manifest", action="store_true", help="Refresh an owned existing manifest")
    args = parser.parse_args()
    if args.audience is None:
        args.audience = "beginner" if args.language == "zh" else "interview"
    args.teaching_profile = "beginner-first" if args.audience == "beginner" else "layered-technical"
    if args.max_files < 1:
        parser.error("--max-files must be positive")
    return args


def run_git(repo: Path, *args: str, binary: bool = False) -> tuple[bool, str | bytes]:
    try:
        result = subprocess.run(
            ["git", "-C", str(repo), *args],
            check=False,
            capture_output=True,
            text=not binary,
            encoding=None if binary else "utf-8",
            errors=None if binary else "replace",
            timeout=10,
        )
    except (OSError, subprocess.TimeoutExpired):
        return False, b"" if binary else ""
    return result.returncode == 0, result.stdout if binary else result.stdout.rstrip("\r\n")


def parse_status_paths(status: bytes) -> list[str]:
    paths: list[str] = []
    records = status.split(b"\0")
    index = 0
    while index < len(records):
        line = records[index]
        index += 1
        if len(line) < 4:
            continue
        status_code, path = line[:2], line[3:]
        paths.append(os.fsdecode(path))
        if b"R" in status_code or b"C" in status_code:
            if index < len(records) and records[index]:
                paths.append(os.fsdecode(records[index]))
            index += 1
    return sorted(dict.fromkeys(paths))


def rel(path: Path, root: Path) -> str:
    return path.relative_to(root).as_posix()


def add_if_limited(bucket: list[str], value: str, limit: int = 500) -> bool:
    if len(bucket) < limit:
        bucket.append(value)
        return True
    return False


def is_excluded(path: Path, exclusions: set[Path]) -> bool:
    return any(path == excluded or excluded in path.parents for excluded in exclusions)


def resolve_exclusions(root: Path, raw_excludes: list[str], output: Path) -> tuple[set[Path], list[str], list[str]]:
    resolved: set[Path] = set()
    displayed: list[str] = []
    errors: list[str] = []
    candidates = [Path(item) for item in raw_excludes]
    if root in output.parents:
        candidates.append(output)
    for candidate in candidates:
        candidate = (candidate if candidate.is_absolute() else root / candidate).resolve()
        try:
            value = rel(candidate, root)
        except ValueError:
            errors.append("excluded path is outside the analyzed scope")
            continue
        resolved.add(candidate)
        if value not in displayed:
            displayed.append(value)
    return resolved, sorted(displayed), errors


def scan_repository(root: Path, max_files: int, exclusions: set[Path], scan_errors: list[str]) -> tuple[dict[str, Any], str, bool]:
    groups: dict[str, list[str]] = {
        "manifests": [],
        "lockfiles": [],
        "instructions": [],
        "configuration": [],
        "environment_examples": [],
        "deployment": [],
        "entrypoint_candidates": [],
        "tests": [],
        "documentation": [],
        "migrations": [],
        "scripts": [],
    }
    extensions: Counter[str] = Counter()
    ignored_seen: Counter[str] = Counter()
    group_counts: Counter[str] = Counter()
    group_truncated: set[str] = set()
    total_files = 0
    truncated = False
    snapshot_complete = True
    digest = hashlib.sha256()

    def record_group(name: str, value: str) -> None:
        group_counts[name] += 1
        if not add_if_limited(groups[name], value):
            group_truncated.add(name)

    def on_walk_error(exc: OSError) -> None:
        nonlocal snapshot_complete
        snapshot_complete = False
        scan_errors.append(f"cannot scan: {exc.__class__.__name__}")

    for current, dirnames, filenames in os.walk(root, topdown=True, followlinks=False, onerror=on_walk_error):
        current_path = Path(current)
        kept_dirs: list[str] = []
        for dirname in sorted(dirnames):
            candidate = current_path / dirname
            if dirname in IGNORED_DIRS or candidate.is_symlink() or is_excluded(candidate.resolve(), exclusions):
                ignored_seen[dirname] += 1
            else:
                kept_dirs.append(dirname)
        dirnames[:] = kept_dirs

        for filename in sorted(filenames):
            path = current_path / filename
            if path.is_symlink() or not path.is_file() or is_excluded(path.resolve(), exclusions):
                continue
            total_files += 1
            if total_files > max_files:
                truncated = True
                break

            relative = rel(path, root)
            digest.update(relative.encode("utf-8", "surrogateescape") + b"\0")
            try:
                with path.open("rb") as handle:
                    for chunk in iter(lambda: handle.read(1024 * 1024), b""):
                        digest.update(chunk)
                digest.update(b"\0")
            except OSError as exc:
                snapshot_complete = False
                scan_errors.append(f"cannot read {relative}: {exc.__class__.__name__}")
            lower_path = relative.lower()
            lower_name = filename.lower()
            suffix = path.suffix.lower() or "[no extension]"
            extensions[suffix] += 1

            if filename in MANIFEST_NAMES or lower_name.startswith("requirements") and lower_name.endswith(".txt"):
                record_group("manifests", relative)
            if filename in LOCKFILE_NAMES:
                record_group("lockfiles", relative)
            if filename in INSTRUCTION_NAMES:
                record_group("instructions", relative)
            if lower_name.startswith(".env") and ("example" in lower_name or "sample" in lower_name or "template" in lower_name):
                record_group("environment_examples", relative)
            if filename in DEPLOYMENT_NAMES or any(part in {"k8s", "kubernetes", "helm", "terraform"} for part in Path(relative).parts):
                record_group("deployment", relative)
            if filename in ENTRYPOINT_NAMES:
                record_group("entrypoint_candidates", relative)
            if (
                any(part.lower() in {"test", "tests", "spec", "specs", "__tests__"} for part in Path(relative).parts)
                or lower_name.startswith("test_")
                or ".test." in lower_name
                or ".spec." in lower_name
            ):
                record_group("tests", relative)
            if path.suffix.lower() in {".md", ".mdx", ".rst", ".adoc"} or any(part.lower() == "docs" for part in Path(relative).parts):
                record_group("documentation", relative)
            if any(part.lower() in {"migration", "migrations", "alembic", "flyway", "liquibase"} for part in Path(relative).parts):
                record_group("migrations", relative)
            if any(part.lower() in {"script", "scripts", "bin"} for part in Path(relative).parts):
                record_group("scripts", relative)
            if lower_name.endswith(CONFIG_SUFFIXES) or lower_name in {
                "tsconfig.json", "jsconfig.json", "pytest.ini", "tox.ini", "ruff.toml", "mypy.ini",
                "application.yml", "application.yaml", "appsettings.json",
            }:
                record_group("configuration", relative)

        if truncated:
            break

    all_top_level: list[str] = []
    try:
        all_top_level = sorted(item.name for item in root.iterdir() if item.name != ".git" and not is_excluded(item.resolve(), exclusions))
        top_level = all_top_level[:500]
    except OSError as exc:
        top_level = []
        snapshot_complete = False
        scan_errors.append(f"cannot list scope root: {exc.__class__.__name__}")
    inventory_truncated = truncated or bool(group_truncated) or len(all_top_level) > len(top_level)
    return {
        "total_files_seen": min(total_files, max_files),
        "truncated": inventory_truncated,
        "scan_truncated": truncated,
        "max_files": max_files,
        "ignored_directory_names": dict(sorted(ignored_seen.items())),
        "top_level_entries": top_level,
        "top_level_entries_count": len(all_top_level),
        "top_level_entries_truncated": len(all_top_level) > len(top_level),
        "category_counts": dict(sorted(group_counts.items())),
        "category_truncated": sorted(group_truncated),
        "extension_counts": dict(extensions.most_common()),
        **groups,
    }, "sha256:" + digest.hexdigest(), snapshot_complete and not truncated


def package_scripts(root: Path) -> dict[str, Any]:
    package_json = root / "package.json"
    if not package_json.is_file():
        return {}
    try:
        data = json.loads(package_json.read_text(encoding="utf-8"))
    except (OSError, UnicodeError, json.JSONDecodeError):
        return {"parse_error": "package.json could not be parsed safely"}
    scripts = data.get("scripts")
    return {"script_names": sorted(scripts)} if isinstance(scripts, dict) else {}


def existing_outputs(output: Path, update: bool, expected_repository: dict[str, Any]) -> tuple[list[str], list[str]]:
    if not update:
        return [output.name], []
    try:
        existing = json.loads(output.read_text(encoding="utf-8-sig"))
        outputs = existing["analysis"]["outputs_created"]
    except (OSError, UnicodeError, json.JSONDecodeError, KeyError, TypeError) as exc:
        raise ValueError(f"cannot safely update existing manifest: {exc.__class__.__name__}") from exc
    if existing.get("schema_version") != 1 or not isinstance(outputs, list):
        raise ValueError("existing manifest has unsupported ownership metadata")
    existing_repository = existing.get("repository")
    if not isinstance(existing_repository, dict) or any(
        existing_repository.get(key) != expected_repository[key]
        for key in ("root_name", "scope_path", "is_git", "scope_identity")
    ):
        raise ValueError("existing manifest repository identity does not match the analyzed scope")
    if output.name not in outputs or not all(
        isinstance(item, str) and item and not Path(item).is_absolute() and ".." not in Path(item).parts
        for item in outputs
    ):
        raise ValueError("existing manifest does not safely claim ownership of this manifest")
    return list(outputs), list(outputs)


def opaque_scope_identity(root: Path) -> str:
    normalized = os.path.normcase(str(root.resolve()))
    return "sha256:" + hashlib.sha256(normalized.encode("utf-8", "surrogateescape")).hexdigest()


def scope_paths_from_git_paths(git_paths: list[str], git_root: Path, root: Path, exclusions: set[Path]) -> list[str]:
    result: list[str] = []
    for git_path in git_paths:
        candidate = (git_root / git_path).resolve()
        try:
            scope_relative = rel(candidate, root)
        except ValueError:
            continue
        if not is_excluded(candidate, exclusions):
            result.append(scope_relative)
    return sorted(dict.fromkeys(result))


def atomic_write(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    descriptor, temporary = tempfile.mkstemp(prefix=f".{path.name}.", suffix=".tmp", dir=path.parent, text=True)
    try:
        with os.fdopen(descriptor, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(content)
        os.replace(temporary, path)
    except BaseException:
        try:
            os.unlink(temporary)
        except OSError:
            pass
        raise


def main() -> int:
    args = parse_args()
    root = Path(args.repo).resolve()
    output = Path(args.output).resolve()

    if not root.is_dir():
        print(f"error: repository root is not a directory: {root}", file=sys.stderr)
        return 2
    if output.exists() and not args.update_manifest:
        print("error: output already exists; use --update-manifest for an owned manifest", file=sys.stderr)
        return 2

    exclusions, excluded_display, scan_errors = resolve_exclusions(root, args.exclude, output)
    if scan_errors:
        for error in scan_errors:
            print(f"error: {error}", file=sys.stderr)
        return 2
    scan_errors = []

    git_root_ok, git_root_text = run_git(root, "rev-parse", "--show-toplevel")
    is_git = bool(git_root_ok)
    git_root = Path(str(git_root_text)).resolve() if is_git else root
    repository_identity = {
        "root_name": git_root.name,
        "scope_path": rel(root, git_root) if is_git else ".",
        "is_git": is_git,
        "scope_identity": opaque_scope_identity(root),
    }
    try:
        outputs_created, previous_outputs = existing_outputs(output, args.update_manifest, repository_identity)
    except ValueError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    commit_ok, commit = run_git(root, "rev-parse", "HEAD") if is_git else (False, "")
    branch_ok, branch = run_git(root, "branch", "--show-current") if is_git else (False, "")
    status_ok, status = run_git(root, "status", "--porcelain=v1", "-z", "--untracked-files=normal", binary=True) if is_git else (False, b"")
    git_changed_paths = parse_status_paths(status) if status_ok else []
    changed_paths_count = len(git_changed_paths)
    changed_paths = git_changed_paths[:200]
    scope_changed_paths_full = scope_paths_from_git_paths(git_changed_paths, git_root, root, exclusions) if is_git else []
    scope_changed_paths_count = len(scope_changed_paths_full)
    scope_changed_paths = scope_changed_paths_full[:200]

    inventory, content_snapshot, snapshot_complete = scan_repository(
        root, args.max_files, exclusions, scan_errors
    )
    inventory["excluded_paths"] = excluded_display
    inventory["scan_errors"] = scan_errors
    dirty = bool(git_changed_paths) if status_ok else None
    scope_dirty = bool(scope_changed_paths_full) if status_ok else None
    if is_git and scope_dirty is False and commit_ok:
        snapshot_kind = "git-commit"
    elif is_git:
        snapshot_kind = "working-tree"
    else:
        snapshot_kind = "content-snapshot"
    snapshot_id = str(commit) if snapshot_kind == "git-commit" else content_snapshot
    manifest: dict[str, Any] = {
        "schema_version": 1,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "repository": {
            **repository_identity,
            "snapshot_kind": snapshot_kind,
            "snapshot_id": snapshot_id,
            "snapshot_complete": snapshot_complete,
            "base_commit": commit if commit_ok else None,
            "branch": branch if branch_ok and branch else None,
            "dirty": dirty,
            "changed_paths": changed_paths,
            "changed_paths_count": changed_paths_count,
            "changed_paths_truncated": changed_paths_count > len(changed_paths),
            "scope_dirty": scope_dirty,
            "scope_changed_paths": scope_changed_paths,
            "scope_changed_paths_count": scope_changed_paths_count,
            "scope_changed_paths_truncated": scope_changed_paths_count > len(scope_changed_paths),
        },
        "request": {
            "mode": args.mode,
            "language": args.language,
            "audience": args.audience,
            "teaching_profile": args.teaching_profile,
            "profile": args.profile,
        },
        "inventory": inventory,
        "safe_manifest_metadata": {
            "package_json": package_scripts(root),
        },
        "analysis": {
            "selected_problems": [],
            "selected_flows": [],
            "selected_modules": [],
            "files_inspected": [],
            "commands_run": [
                {
                    "command": "inventory_repo.py",
                    "outcome": "repository filenames and Git metadata inventoried; target code was not executed",
                }
            ],
            "outputs_created": outputs_created,
            "previous_outputs": previous_outputs,
            "retired_outputs": [],
            "unresolved_questions": [],
            "unverified_runtime_claims": [],
            "manual_checks": {
                "material_claim_evidence": False,
                "diagram_edge_mapping": False,
                "problem_spine_completeness": False,
                "resume_claim_honesty": False,
            },
        },
    }

    atomic_write(output, json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    print(
        json.dumps(
            {
                "output": output.name,
                "files_seen": inventory["total_files_seen"],
                "truncated": inventory["truncated"],
                "snapshot_id": snapshot_id,
                "dirty": dirty,
            },
            ensure_ascii=False,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
