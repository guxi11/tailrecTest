// Benchmark loader — reads benchmark definitions from benchmarks/ directory
// Each benchmark is a directory with: prd.md, design.md, expected/

import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import yaml from "yaml";

export async function loadBenchmarks(dir, filter) {
  const entries = await readdir(dir);
  const benchmarks = [];

  for (const entry of entries) {
    if (filter !== "all" && entry !== filter) continue;

    const benchDir = join(dir, entry);
    const s = await stat(benchDir);
    if (!s.isDirectory()) continue;

    const prd = await readFile(join(benchDir, "prd.md"), "utf-8");
    const design = await readFile(join(benchDir, "design.md"), "utf-8");

    // Optional manifest with metadata
    let meta = {};
    try {
      const metaRaw = await readFile(join(benchDir, "meta.yaml"), "utf-8");
      meta = yaml.parse(metaRaw);
    } catch {}

    benchmarks.push({
      name: entry,
      dir: benchDir,
      prd,
      design,
      meta,
      phases: ["env-setup", "implementation", "unit-testing"],
    });
  }

  return benchmarks;
}
