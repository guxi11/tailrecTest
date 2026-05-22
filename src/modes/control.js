// Control mode: single claude session, all phases sequentially
// Context accumulates — simulates naive single-session approach

import { execa } from "execa";
import { writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { PHASES } from "../phases/definitions.js";

export async function runControl(bench, opts) {
  const workDir = join(tmpdir(), `tailrec-bench-control-${bench.name}-${Date.now()}`);
  await mkdir(workDir, { recursive: true });

  const artifacts = {};
  const metrics = { phases: [], totalTokens: 0, startTime: Date.now() };

  // Build cumulative conversation — each phase sees all prior context
  let conversationHistory = "";

  for (const phase of bench.phases) {
    const phaseStart = Date.now();
    const phaseDef = PHASES[phase];
    const prompt = phaseDef.prompt(bench, artifacts);

    // Append to conversation (simulating context accumulation)
    conversationHistory += `\n\n[Phase: ${phase}]\n${prompt}`;

    // Run claude in non-interactive mode with full accumulated context
    const { stdout, stderr } = await execa(opts.backend, ["--print", conversationHistory], {
      cwd: workDir,
      timeout: 300_000, // 5 min per phase
      reject: false,
    });

    const output = stdout || "";
    artifacts[phase] = phaseDef.extract(output);

    // Append output to conversation for next phase
    conversationHistory += `\n\n[Response]\n${output}`;

    metrics.phases.push({
      phase,
      duration: Date.now() - phaseStart,
      outputLength: output.length,
      filesGenerated: Object.keys(artifacts[phase] || {}).length,
    });
  }

  metrics.totalDuration = Date.now() - metrics.startTime;

  // Write generated files to workDir for evaluation
  for (const [phase, files] of Object.entries(artifacts)) {
    for (const [filename, content] of Object.entries(files || {})) {
      const filePath = join(workDir, filename);
      await mkdir(join(filePath, ".."), { recursive: true }).catch(() => {});
      await writeFile(filePath, content);
    }
  }

  return { mode: "control", benchmark: bench.name, workDir, artifacts, metrics };
}
