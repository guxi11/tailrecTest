# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Is

A benchmark harness comparing three approaches to multi-phase SDLC code generation:

- **control** — single `claude` session, phases run sequentially with accumulating context
- **speckit** — independent `claude` sessions per phase with structured spec templates, but full artifact passthrough
- **tailrec** — `tailrec` CLI, fresh context per phase with bridge-summary reassembly (no context bloat)

Each benchmark runs 3 phases: env-setup → implementation → unit-testing.

## Commands

```bash
npm run bench                  # Run all modes on all benchmarks
npm run bench:control          # Single-session baseline only
npm run bench:speckit          # Speckit mode only
npm run bench:tailrec          # Tailrec mode only
npm run bench -- --benchmark example  # Single benchmark
npm run eval                   # Evaluate latest results (Docker required)
npm run report                 # Print comparison table (requires eval output)
```

**Prerequisites:** `claude` CLI on PATH (for control/speckit), `tailrec` CLI on PATH (for tailrec mode), Docker (for eval).

`bench` accepts `--mode`, `--benchmark`, `--output`, `--tailrecBin`, `--backend` flags.

## Pipeline

1. `npm run bench` → writes `results/<timestamp>/<name>.<mode>.json`
2. `npm run eval` → reads latest results dir, runs generated code in Docker, writes `_evaluation.json`
3. `npm run report` → reads `_evaluation.json`, prints pass/fail table + timing

## Architecture

```
src/
  run.js          — CLI entry; parses args, loads benchmarks, dispatches to mode runners
  loader.js       — Reads benchmarks/<name>/{prd.md, design.md, meta.yaml}
  eval.js         — Post-run evaluation via Docker (install deps, check files, run tests)
  report.js       — Pretty-prints _evaluation.json as comparison table
  modes/
    control.js    — Accumulating-context mode (single session)
    speckit.js    — Spec-template mode (independent sessions, full artifacts)
    tailrec.js    — Tailrec reassembly mode (fresh context, bridge summary)
  phases/
    definitions.js         — Prompt templates + extractCodeBlocks() for control/tailrec
    speckit-definitions.js — Structured role-envelope prompts for speckit mode
```

Key patterns:
- All modes share the same `extract` logic (regex-based code-fence parser in `definitions.js`)
- Phase prompts are functions: `(bench, prevArtifacts) => string`
- Generated files are written to OS tmpdir, path stored in result JSON's `workDir`

## Adding a Benchmark

Create `benchmarks/<name>/` with:
- `prd.md` — product requirements
- `design.md` — architecture/design doc
- `meta.yaml` — metadata (name, language, runtime, test_framework, timeout_per_phase)

## Runtime Notes

- Node 20+ required (top-level await, ES modules)
- `type: "module"` in package.json — all imports use `.js` extensions
- Each phase has 5-minute timeout (`300_000ms`)
- `report.js` uses `Object.groupBy` (Node 21+ or polyfill needed for Node 20)
