// Report: compare control vs speckit vs tailrec side-by-side

import { readFile, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import chalk from "chalk";

const resultsDir = resolve(process.argv[2] || "./results");
const entries = await readdir(resultsDir);
const latest = entries.sort().at(-1);
const targetDir = join(resultsDir, latest);

const evalData = JSON.parse(await readFile(join(targetDir, "_evaluation.json"), "utf-8"));

const grouped = Object.groupBy(evalData, (e) => e.benchmark);
const MODES = ["control", "speckit", "tailrec"];

console.log(chalk.bold("\n╔═══════════════════════════════════════════════════════════╗"));
console.log(chalk.bold("║          tailrec SDLC Benchmark Report                    ║"));
console.log(chalk.bold("╚═══════════════════════════════════════════════════════════╝\n"));

for (const [bench, results] of Object.entries(grouped)) {
  console.log(chalk.underline(`\n${bench}`));

  const byMode = Object.fromEntries(MODES.map((m) => [m, results.find((r) => r.mode === m)]));

  const header = "Phase".padEnd(20) + MODES.map((m) => m.padEnd(12)).join("");
  console.log(chalk.dim(header));
  console.log(chalk.dim("─".repeat(56)));

  for (const phase of ["env-setup", "implementation", "unit-testing"]) {
    const icons = MODES.map((m) => {
      const pass = byMode[m]?.phases[phase]?.pass;
      return (pass ? chalk.green("✓") : chalk.red("✗")).padEnd(11);
    }).join(" ");
    console.log(`  ${phase.padEnd(18)} ${icons}`);
  }

  console.log(chalk.dim("─".repeat(56)));
  const rates = MODES.map((m) => fmt(byMode[m]?.overall?.passRate ?? 0).padEnd(11)).join(" ");
  console.log(`  ${"Overall".padEnd(18)} ${rates}`);
}

// Token/time comparison
console.log(chalk.bold("\n\n── Timing ──\n"));
const resultFiles = (await readdir(targetDir)).filter((f) => f.endsWith(".json") && !f.startsWith("_"));

const byMode = {};
for (const file of resultFiles) {
  const r = JSON.parse(await readFile(join(targetDir, file), "utf-8"));
  byMode[r.mode] = byMode[r.mode] || [];
  byMode[r.mode].push(r);
}

for (const mode of MODES) {
  if (!byMode[mode]) continue;
  console.log(chalk.bold(`  ${mode}:`));
  for (const r of byMode[mode]) {
    const totalDur = (r.metrics?.totalDuration / 1000).toFixed(1);
    console.log(`    ${r.benchmark}: ${totalDur}s`);
    for (const p of r.metrics?.phases || []) {
      console.log(`      ${p.phase}: ${(p.duration / 1000).toFixed(1)}s, ${p.filesGenerated} files`);
    }
  }
}

function fmt(rate) {
  const pct = (rate * 100).toFixed(0) + "%";
  return rate >= 0.8 ? chalk.green(pct) : rate >= 0.5 ? chalk.yellow(pct) : chalk.red(pct);
}
