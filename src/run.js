// tailrec-bench: SDLC benchmark harness
// Tests tailrec's context reassembly vs single-session baseline
//
// Three SDLC phases:
//   1. Environment Setup — generate dependency manifest from PRD
//   2. Implementation — generate code from PRD + design
//   3. Unit Testing — generate tests from code
//
// Three modes:
//   - control: single claude session, all 3 phases sequentially (context accumulates)
//   - speckit: independent sessions + structured spec templates, but full artifact passthrough
//   - tailrec: tailrec claude, reassemble between phases (fresh context each phase)

import { parseArgs } from "node:util";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, join } from "node:path";
import { execa } from "execa";
import { loadBenchmarks } from "./loader.js";
import { runControl } from "./modes/control.js";
import { runSpeckit } from "./modes/speckit.js";
import { runTailrec } from "./modes/tailrec.js";

const { values: args } = parseArgs({
  options: {
    mode: { type: "string", default: "all" }, // control | speckit | tailrec | all
    benchmark: { type: "string", default: "all" }, // benchmark name or "all"
    output: { type: "string", default: "./results" },
    tailrecBin: { type: "string", default: "tailrec" },
    backend: { type: "string", default: "claude" },
  },
});

const benchmarks = await loadBenchmarks(
  resolve("./benchmarks"),
  args.benchmark
);

const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
const outDir = resolve(args.output, timestamp);
await mkdir(outDir, { recursive: true });

const runners = {
  control: runControl,
  speckit: runSpeckit,
  tailrec: runTailrec,
};

const modes = args.mode === "all" ? ["control", "speckit", "tailrec"] : [args.mode];

for (const bench of benchmarks) {
  console.log(`\n=== Benchmark: ${bench.name} ===`);

  for (const mode of modes) {
    console.log(`  → Mode: ${mode}`);
    const result = await runners[mode](bench, {
      backend: args.backend,
      tailrecBin: args.tailrecBin,
    });

    const resultPath = join(outDir, `${bench.name}.${mode}.json`);
    await writeFile(resultPath, JSON.stringify(result, null, 2));
    console.log(`  ✓ Saved: ${resultPath}`);
  }
}

console.log(`\nResults in: ${outDir}`);
