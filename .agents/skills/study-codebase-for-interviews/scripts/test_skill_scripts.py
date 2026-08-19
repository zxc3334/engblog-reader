#!/usr/bin/env python3
"""Regression tests for the bundled inventory and study-pack validators."""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


SCRIPT_DIR = Path(__file__).resolve().parent
INVENTORY = SCRIPT_DIR / "inventory_repo.py"
VALIDATOR = SCRIPT_DIR / "validate_study_pack.py"
SNAPSHOT = "sha256:" + "a" * 64

CHAPTERS = (
    "01-requirements-and-context.md",
    "02-core-problem-reasoning.md",
    "03-architecture-and-decisions.md",
    "04-runtime-flows.md",
    "05-testing-and-verification.md",
    "06-interview-and-growth.md",
)

GLOBAL_SECTIONS = """
## First-read task
Read the decisive source. [E-001]

## Understanding check
Explain the mechanism and its boundary. [E-001]

## After this unit
- Trace one verified path. [E-001]
- Defend one trade-off. [E-001]

## Key evidence
[E-001]

## What remains uncertain
Runtime behavior remains unverified. [E-002]

## Interview bridge
Explain the source-backed choice. [E-001]

## Visual evidence summary
| Item | Evidence |
|---|---|
| Decisive path | [E-001] |
"""

CHAPTER_BODY = {
    "01-requirements-and-context.md": """
## Scenario and constraints
A user needs a verified workflow. [E-001]
## Repository entrypoint and glossary
`src/main.py:1` starts the program. [E-001]
## Start, test, and inspect
Inspect statically before running. [E-001]
""",
    "02-core-problem-reasoning.md": """
## Scenario, WHY, and WHAT
The constraint requires a bounded decision. [E-001]
## Alternatives and trade-off
The implemented decision is compared with one plausible alternative. [E-001]
## Failure, verification, and interview follow-up
The failure remains unverified. [E-002]
""",
    "03-architecture-and-decisions.md": """
## System boundary and components
The caller reaches the service boundary. [E-001]
## Decision and state ownership
The process owns transient state. [E-001]
## Architecture limits
External behavior is unknown. [E-002]
""",
    "04-runtime-flows.md": """
## Flow catalog and entrypoint
Input reaches `main`. [E-001]
## State, output, and failure
The static path returns a value; runtime is unknown. [E-001][E-002]
## Debug and trace exercise
Trace from `src/main.py:1`. [E-001]
""",
    "05-testing-and-verification.md": """
## Test and verification inventory
Static inspection is the only executed verification. [E-001]
## Executed, skipped, blocked, and observed checks
Runtime execution was skipped; the observed source path remains static. [E-001][E-002]
## Coverage gaps and unknown behavior
Runtime behavior is an unknown coverage gap. [E-002]
""",
    "06-interview-and-growth.md": """
## Summary and architecture highlights
The verified highlight is a small entrypoint with a bounded static path. [E-001]
## Technical debt, improvement, and growth
Runtime verification is the next improvement and learning step. [E-002]
## 30 seconds, 2 minutes, and 5 minutes
Explain the user problem, mechanism, failure, and evidence. [E-001][E-002]
## Follow-up questions and answer points
Why this choice, what fails, and what changes at a new constraint? [E-001]
## Audit rubric and answer log
Score accuracy, evidence, mechanism, trade-off, failure, and communication. [E-001]
## Resume claims and honest ownership
This package was studied, not authored or operated in production. [E-001]
## Demo plan
Show the static entrypoint trace. [E-001]
""",
}


def run(*args: str, cwd: Path | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, *args],
        cwd=cwd,
        check=False,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


def run_git(*args: str, cwd: Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["git", *args],
        cwd=cwd,
        check=False,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


def initialize_git_repository(root: Path, files: dict[str, str]) -> None:
    root.mkdir(parents=True, exist_ok=True)
    for relative, content in files.items():
        path = root / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")
    for args in (("init",), ("config", "user.email", "skill-test@example.invalid"), ("config", "user.name", "Skill Test"), ("add", "."), ("commit", "-m", "initial")):
        result = run_git(*args, cwd=root)
        if result.returncode:
            raise RuntimeError(result.stderr)


def write_valid_manifest(root: Path, outputs: list[str], profile: str = "six-chapter") -> None:
    manifest = {
        "schema_version": 1,
        "generated_at": "2026-08-13T00:00:00+00:00",
        "repository": {
            "root_name": "fixture",
            "scope_path": ".",
            "is_git": False,
            "snapshot_kind": "content-snapshot",
            "snapshot_id": SNAPSHOT,
            "snapshot_complete": True,
            "base_commit": None,
            "branch": None,
            "dirty": None,
            "scope_dirty": False,
        },
        "request": {
            "mode": "quick",
            "language": "en",
            "audience": "interview",
            "teaching_profile": "layered-technical",
            "profile": profile,
        },
        "inventory": {"truncated": False, "scan_errors": [], "excluded_paths": []},
        "analysis": {
            "selected_problems": ["verified entrypoint behavior"],
            "selected_flows": ["input to return value"],
            "selected_modules": ["entrypoint"],
            "files_inspected": ["src/main.py"],
            "commands_run": [{"command": "static inspection", "outcome": "completed"}],
            "outputs_created": outputs,
            "previous_outputs": [],
            "retired_outputs": [],
            "unresolved_questions": [],
            "unverified_runtime_claims": ["target program was not executed"],
            "manual_checks": {
                "material_claim_evidence": True,
                "diagram_edge_mapping": True,
                "problem_spine_completeness": True,
                "resume_claim_honesty": True,
            },
        },
    }
    (root / "analysis-manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )


def write_evidence(root: Path) -> None:
    (root / "evidence-index.md").write_text(
        """# Evidence index

| ID | Class | Claim supported | Location | Symbol/key/test/command | Snapshot | Confidence | Notes |
|---|---|---|---|---|---|---|---|
| [E-001] | FACT-SOURCE | The entrypoint returns success | `src/main.py:1` | `main` | """ + SNAPSHOT + """ | Medium | Static evidence |
| [E-002] | UNKNOWN | Runtime behavior is not verified | `src/main.py:1` | target not executed | """ + SNAPSHOT + """ | Low | Requires safe execution |
""",
        encoding="utf-8",
    )


def write_full_package(root: Path) -> None:
    outputs = ["00-index.md", *CHAPTERS, "evidence-index.md", "analysis-manifest.json"]
    links = "\n".join(f"- [{name}]({name})" for name in CHAPTERS)
    (root / "00-index.md").write_text(
        f"""# Study package

Source snapshot: `{SNAPSHOT}`  
Worktree state: non-Git content snapshot; analyzed scope clean.

## Navigation
{links}
""",
        encoding="utf-8",
    )
    for chapter in CHAPTERS:
        (root / chapter).write_text(
            f"# {chapter}\n{CHAPTER_BODY[chapter]}\n{GLOBAL_SECTIONS}", encoding="utf-8"
        )
    write_evidence(root)
    write_valid_manifest(root, outputs, profile="six-chapter")


def write_interview_package(root: Path) -> None:
    outputs = ["06-interview-and-growth.md", "evidence-index.md", "analysis-manifest.json"]
    chapter = "06-interview-and-growth.md"
    (root / chapter).write_text(
        f"# Interview and growth\n{CHAPTER_BODY[chapter]}\n{GLOBAL_SECTIONS}", encoding="utf-8"
    )
    write_evidence(root)
    write_valid_manifest(root, outputs, profile="interview-only")


class InventoryTests(unittest.TestCase):
    def test_non_git_snapshot_exclusion_and_root_entrypoint(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            base = Path(temporary)
            repo = base / "source"
            repo.mkdir()
            (repo / "__main__.py").write_text("raise SystemExit(0)\n", encoding="utf-8")
            generated = repo / "learning"
            generated.mkdir()
            (generated / "old.md").write_text("old generated content\n", encoding="utf-8")
            output = base / "manifest.json"

            result = run(
                str(INVENTORY), str(repo), "--output", str(output),
                "--exclude", str(generated), "--mode", "quick", "--language", "en",
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            manifest_text = output.read_text(encoding="utf-8")
            manifest = json.loads(manifest_text)
            self.assertEqual(manifest["repository"]["snapshot_kind"], "content-snapshot")
            self.assertRegex(manifest["repository"]["snapshot_id"], r"^sha256:[0-9a-f]{64}$")
            self.assertEqual(manifest["request"]["profile"], "six-chapter")
            self.assertEqual(manifest["request"]["audience"], "interview")
            self.assertEqual(manifest["request"]["teaching_profile"], "layered-technical")
            self.assertNotIn(str(repo), manifest_text)
            self.assertIn("__main__.py", manifest["inventory"]["entrypoint_candidates"])
            self.assertNotIn("learning/old.md", json.dumps(manifest["inventory"]))

    def test_inventory_records_interview_only_profile(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            base = Path(temporary)
            repo = base / "source"
            repo.mkdir()
            (repo / "main.py").write_text("print('profile')\n", encoding="utf-8")
            output = base / "manifest.json"

            result = run(
                str(INVENTORY), str(repo), "--output", str(output),
                "--profile", "interview-only",
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            manifest = json.loads(output.read_text(encoding="utf-8"))
            self.assertEqual(manifest["request"]["profile"], "interview-only")

    def test_inventory_defaults_chinese_to_beginner_first(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            base = Path(temporary)
            repo = base / "source"
            repo.mkdir()
            (repo / "main.py").write_text("print('beginner')\n", encoding="utf-8")
            output = base / "manifest.json"

            result = run(
                str(INVENTORY), str(repo), "--output", str(output),
                "--language", "zh",
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            manifest = json.loads(output.read_text(encoding="utf-8"))
            self.assertEqual(manifest["request"]["audience"], "beginner")
            self.assertEqual(manifest["request"]["teaching_profile"], "beginner-first")

    def test_default_refuses_overwrite_and_update_preserves_ownership(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            repo = Path(temporary) / "source"
            repo.mkdir()
            (repo / "main.py").write_text("print('safe')\n", encoding="utf-8")
            output = Path(temporary) / "analysis-manifest.json"
            first = run(str(INVENTORY), str(repo), "--output", str(output))
            self.assertEqual(first.returncode, 0, first.stderr)
            data = json.loads(output.read_text(encoding="utf-8"))
            data["analysis"]["outputs_created"] = ["00-index.md", "analysis-manifest.json"]
            output.write_text(json.dumps(data), encoding="utf-8")

            refused = run(str(INVENTORY), str(repo), "--output", str(output))
            self.assertNotEqual(refused.returncode, 0)
            updated = run(
                str(INVENTORY), str(repo), "--output", str(output), "--update-manifest"
            )
            self.assertEqual(updated.returncode, 0, updated.stderr)
            refreshed = json.loads(output.read_text(encoding="utf-8"))
            self.assertEqual(
                refreshed["analysis"]["previous_outputs"],
                ["00-index.md", "analysis-manifest.json"],
            )
            self.assertEqual(
                refreshed["analysis"]["manual_checks"],
                {
                    "material_claim_evidence": False,
                    "diagram_edge_mapping": False,
                    "problem_spine_completeness": False,
                    "resume_claim_honesty": False,
                },
            )

    def test_update_rejects_manifest_owned_by_another_repository(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            base = Path(temporary)
            repo_a = base / "repo-a"
            repo_b = base / "repo-b"
            repo_a.mkdir()
            repo_b.mkdir()
            (repo_a / "main.py").write_text("print('a')\n", encoding="utf-8")
            (repo_b / "main.py").write_text("print('b')\n", encoding="utf-8")
            output = base / "analysis-manifest.json"

            first = run(str(INVENTORY), str(repo_a), "--output", str(output))
            self.assertEqual(first.returncode, 0, first.stderr)
            update = run(str(INVENTORY), str(repo_b), "--output", str(output), "--update-manifest")
            self.assertNotEqual(update.returncode, 0)
            self.assertIn("identity", update.stderr.lower())

    @unittest.skipUnless(shutil.which("git"), "Git is required for inventory Git-state regression tests")
    def test_dirty_git_scope_remains_dirty_after_more_than_200_excluded_changes(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            base = Path(temporary)
            repo = base / "repo"
            files = {"keep.py": "initial\n"}
            files.update({f"excluded/file-{index:03}.py": "initial\n" for index in range(201)})
            initialize_git_repository(repo, files)
            for path in (repo / "excluded").glob("*.py"):
                path.write_text("changed\n", encoding="utf-8")
            (repo / "keep.py").write_text("changed\n", encoding="utf-8")
            output = base / "analysis-manifest.json"

            result = run(
                str(INVENTORY), str(repo), "--output", str(output), "--exclude", "excluded"
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            manifest = json.loads(output.read_text(encoding="utf-8"))
            repository = manifest["repository"]
            self.assertTrue(repository["scope_dirty"])
            self.assertEqual(repository["snapshot_kind"], "working-tree")
            self.assertGreater(repository["changed_paths_count"], 200)
            self.assertTrue(repository["changed_paths_truncated"])

    @unittest.skipUnless(shutil.which("git"), "Git is required for inventory Git-state regression tests")
    def test_subproject_paths_are_scope_relative_and_honor_exclusions(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            base = Path(temporary)
            repo = base / "repo"
            initialize_git_repository(
                repo,
                {"sub/keep.py": "initial\n", "sub/excluded/hidden.py": "initial\n"},
            )
            (repo / "sub" / "keep.py").write_text("changed\n", encoding="utf-8")
            (repo / "sub" / "excluded" / "hidden.py").write_text("changed\n", encoding="utf-8")
            output = base / "analysis-manifest.json"

            result = run(
                str(INVENTORY), str(repo / "sub"), "--output", str(output), "--exclude", "excluded"
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            repository = json.loads(output.read_text(encoding="utf-8"))["repository"]
            self.assertTrue(repository["scope_dirty"])
            self.assertEqual(repository["scope_changed_paths"], ["keep.py"])

    @unittest.skipUnless(shutil.which("git"), "Git is required for inventory Git-state regression tests")
    def test_rename_out_of_scope_still_marks_scope_dirty(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            base = Path(temporary)
            repo = base / "repo"
            initialize_git_repository(repo, {"keep/item.py": "initial\n"})
            (repo / "excluded").mkdir()
            moved = run_git("mv", "keep/item.py", "excluded/item.py", cwd=repo)
            self.assertEqual(moved.returncode, 0, moved.stderr)
            output = base / "analysis-manifest.json"

            result = run(
                str(INVENTORY), str(repo), "--output", str(output), "--exclude", "excluded"
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            repository = json.loads(output.read_text(encoding="utf-8"))["repository"]
            self.assertTrue(repository["scope_dirty"])
            self.assertEqual(repository["snapshot_kind"], "working-tree")
            self.assertIn("keep/item.py", repository["scope_changed_paths"])


class ValidatorTests(unittest.TestCase):
    def test_six_chapter_strict_profile_passes(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            write_full_package(root)
            result = run(str(VALIDATOR), str(root), "--profile", "six-chapter", "--strict")
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_interview_only_profile_passes_without_empty_chapters(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            write_interview_package(root)
            result = run(str(VALIDATOR), str(root), "--profile", "interview-only", "--strict")
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_working_tree_snapshot_is_valid(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            write_full_package(root)
            manifest_path = root / "analysis-manifest.json"
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            manifest["repository"]["is_git"] = True
            manifest["repository"]["snapshot_kind"] = "working-tree"
            manifest["repository"]["base_commit"] = "b" * 40
            manifest["repository"]["dirty"] = True
            manifest["repository"]["scope_dirty"] = True
            manifest_path.write_text(json.dumps(manifest), encoding="utf-8")

            result = run(str(VALIDATOR), str(root), "--strict")
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_chinese_standardized_headings_are_valid(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            write_full_package(root)
            replacements = {
                "First-read task": "首次阅读任务",
                "Understanding check": "理解检查",
                "After this unit": "学完你能",
                "Key evidence": "关键证据",
                "What remains uncertain": "仍不确定",
                "Interview bridge": "面试衔接",
                "Scenario and constraints": "场景与约束",
                "Repository entrypoint and glossary": "仓库入口与术语",
                "Start, test, and inspect": "启动、测试与检查",
                "Scenario, WHY, and WHAT": "场景、为什么与是什么",
                "Alternatives and trade-off": "替代方案与权衡",
                "Failure, verification, and interview follow-up": "失败、验证与面试追问",
                "System boundary and components": "系统边界与组件",
                "Decision and state ownership": "决策与状态归属",
                "Architecture limits": "架构局限与演进",
                "Flow catalog and entrypoint": "流程清单与入口",
                "State, output, and failure": "状态、输出与失败",
                "Debug and trace exercise": "调试与追踪练习",
                "Test and verification inventory": "测试与验证清单",
                "Executed, skipped, blocked, and observed checks": "已执行、跳过、阻塞与观测的检查",
                "Coverage gaps and unknown behavior": "覆盖缺口与未知行为",
                "Summary and architecture highlights": "总结与架构亮点",
                "Technical debt, improvement, and growth": "技术债、改进与成长",
                "30 seconds, 2 minutes, and 5 minutes": "30 秒、2 分钟与 5 分钟",
                "Follow-up questions and answer points": "追问与回答要点",
                "Audit rubric and answer log": "审计评分与回答记录",
                "Resume claims and honest ownership": "简历表述与诚实归属",
                "Demo plan": "演示计划",
            }
            for chapter in CHAPTERS:
                path = root / chapter
                text = path.read_text(encoding="utf-8")
                for source, target in replacements.items():
                    text = text.replace(source, target)
                for chinese, english in {
                    "首次阅读任务": "首次阅读任务（First-read task）",
                    "理解检查": "理解检查（Understanding check）",
                    "学完你能": "学完你能（After this unit）",
                    "关键证据": "关键证据（Key evidence）",
                    "仍不确定": "仍不确定（What remains uncertain）",
                    "面试衔接": "面试衔接（Interview bridge）",
                }.items():
                    text = text.replace(chinese, english)
                path.write_text(text, encoding="utf-8")

            result = run(str(VALIDATOR), str(root), "--strict")
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_beginner_first_contract_requires_terms_and_plain_language(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            write_full_package(root)
            manifest_path = root / "analysis-manifest.json"
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            manifest["request"].update({
                "language": "zh",
                "audience": "beginner",
                "teaching_profile": "beginner-first",
            })
            manifest_path.write_text(json.dumps(manifest, ensure_ascii=False), encoding="utf-8")
            headings = {
                "01-requirements-and-context.md": "第一章：需求与上下文",
                "02-core-problem-reasoning.md": "第二章：核心问题推理",
                "03-architecture-and-decisions.md": "第三章：架构与决策",
                "04-runtime-flows.md": "第四章：运行流程",
                "05-testing-and-verification.md": "第五章：测试与验证",
                "06-interview-and-growth.md": "第六章：面试与成长",
            }
            replacements = {
                "First-read task": "首次阅读任务",
                "Understanding check": "理解检查",
                "After this unit": "学完你能",
                "Key evidence": "关键证据",
                "What remains uncertain": "仍不确定",
                "Interview bridge": "面试衔接",
            }
            for chapter in CHAPTERS:
                path = root / chapter
                text = path.read_text(encoding="utf-8")
                text = text.replace(f"# {chapter}", f"# {headings[chapter]}")
                for source, target in replacements.items():
                    text = text.replace(source, target)
                translated_lines = []
                for line in text.splitlines():
                    if line.startswith("#") and not any("\u3400" <= char <= "\u9fff" for char in line):
                        prefix, heading = line.split(" ", 1)
                        line = f"{prefix} 中文说明：{heading}"
                    translated_lines.append(line)
                text = "\n".join(translated_lines) + "\n"
                text = "## 术语卡\n| 术语 | 大白话是什么 | 本项目作用 | 源码位置 |\n|---|---|---|---|\n| 示例术语 | 通俗解释 | 说明 | `src/main.py:1` |\n\n## 先用大白话理解\n先用生活中的话说明这个章节，再看技术实现。\n\n" + text
                if chapter == CHAPTERS[0]:
                    text += "\n## 需求场景\n用户动作、成功结果、明确要求、代码推断和运行未知。\n"
                path.write_text(text, encoding="utf-8")

            result = run(str(VALIDATOR), str(root), "--strict")
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_missing_after_this_unit_fails(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            write_full_package(root)
            chapter = root / CHAPTERS[0]
            chapter.write_text(
                chapter.read_text(encoding="utf-8").replace("## After this unit", "## Outcomes"),
                encoding="utf-8",
            )
            result = run(str(VALIDATOR), str(root), "--strict")
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("After this unit", result.stdout + result.stderr)

    def test_json_quality_statistics_include_evidence_and_runtime_gaps(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            write_full_package(root)
            result = run(str(VALIDATOR), str(root), "--json")
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            quality = json.loads(result.stdout)["quality"]
            self.assertEqual(quality["evidence_by_class"]["FACT-SOURCE"], 1)
            self.assertEqual(quality["unknown_records"], 1)
            self.assertEqual(quality["unverified_runtime_claims"], 1)
            self.assertEqual(quality["detail_pages"], 0)
            self.assertEqual(quality["orphan_detail_pages"], 0)
            self.assertEqual(quality["unmapped_mermaid_diagrams"], 0)
            self.assertEqual(quality["validation_errors"], 0)

    def test_unknown_evidence_id_fails(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            write_full_package(root)
            chapter = root / CHAPTERS[0]
            chapter.write_text(chapter.read_text(encoding="utf-8") + "\nUnknown [E-999]\n", encoding="utf-8")
            result = run(str(VALIDATOR), str(root), "--strict")
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("E-999", result.stdout + result.stderr)

    def test_orphan_detail_page_fails(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            write_full_package(root)
            detail = root / "topics" / "stale.md"
            detail.parent.mkdir()
            detail.write_text("# stale\n[E-001]\n", encoding="utf-8")
            result = run(str(VALIDATOR), str(root), "--strict")
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("topics/stale.md", result.stdout + result.stderr)

    def test_placeholder_and_broken_link_fail(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            write_full_package(root)
            chapter = root / CHAPTERS[0]
            chapter.write_text(
                chapter.read_text(encoding="utf-8") + "\nTODO\n[missing](missing.md)\n",
                encoding="utf-8",
            )
            result = run(str(VALIDATOR), str(root), "--strict")
            self.assertNotEqual(result.returncode, 0)
            combined = result.stdout + result.stderr
            self.assertIn("placeholder", combined.lower())
            self.assertIn("broken local link", combined.lower())


if __name__ == "__main__":
    unittest.main(verbosity=2)
