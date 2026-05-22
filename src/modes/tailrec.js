// Tailrec mode: each phase gets a fresh session via tailrec reassemble
// Only a bridge summary carries forward — no context accumulation

import { execa } from "execa";
import { writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { PHASES } from "../phases/definitions.js";

export async function runTailrec(bench, opts) {
  const workDir = join(tmpdir(), `tailrec-bench-tailrec-${bench.name}-${Date.now()}`);
  await mkdir(workDir, { recursive: true });

  const artifacts = {};
  const metrics = { phases: [], totalTokens: 0, startTime: Date.now() };

  for (const phase of bench.phases) {
    const phaseStart = Date.now();
    const phaseDef = PHASES[phase];

    // Each phase: fresh prompt with only relevant prior artifacts (via bridge summary)
    const prompt = phaseDef.prompt(bench, artifacts);

    // tailrec run: non-interactive, single task, triggers reassemble internally
    const { stdout } = await execa(
      opts.tailrecBin,
      ["run", opts.backend, prompt, "--spec", `bench-${bench.name}`],
      {
        cwd: workDir,
        timeout: 300_000,
        reject: false,
      }
    );

    const output = stdout || "";
    artifacts[phase] = phaseDef.extract(output);

    metrics.phases.push({
      phase,
      duration: Date.now() - phaseStart,
      outputLength: output.length,
      filesGenerated: Object.keys(artifacts[phase] || {}).length,
    });
  }

  metrics.totalDuration = Date.now() - metrics.startTime;

  // Write generated files
  for (const [, files] of Object.entries(artifacts)) {
    for (const [filename, content] of Object.entries(files || {})) {
      const filePath = join(workDir, filename);
      await mkdir(join(filePath, ".."), { recursive: true }).catch(() => {});
      await writeFile(filePath, content);
    }
  }

  return { mode: "tailrec", benchmark: bench.name, workDir, artifacts, metrics };
}
