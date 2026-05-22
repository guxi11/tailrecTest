// Speckit mode: structured SDD workflow, phase-by-phase with spec templates
// Each phase is an independent session with structured spec input,
// but ALL prior artifacts are passed forward (no context selection)

import { execa } from "execa";
import { writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { PHASES_SPECKIT } from "../phases/speckit-definitions.js";

export async function runSpeckit(bench, opts) {
  const workDir = join(tmpdir(), `tailrec-bench-speckit-${bench.name}-${Date.now()}`);
  await mkdir(workDir, { recursive: true });

  const artifacts = {};
  const metrics = { phases: [], totalTokens: 0, startTime: Date.now() };

  for (const phase of bench.phases) {
    const phaseStart = Date.now();
    const phaseDef = PHASES_SPECKIT[phase];

    // Structured spec prompt — independent session, but full prior artifacts included
    const prompt = phaseDef.prompt(bench, artifacts);

    // Fresh session per phase (like speckit's phase isolation)
    // but passes ALL accumulated artifacts in the spec
    const { stdout } = await execa(
      opts.backend,
      ["--print", prompt],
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

  for (const [, files] of Object.entries(artifacts)) {
    for (const [filename, content] of Object.entries(files || {})) {
      const filePath = join(workDir, filename);
      await mkdir(join(filePath, ".."), { recursive: true }).catch(() => {});
      await writeFile(filePath, content);
    }
  }

  return { mode: "speckit", benchmark: bench.name, workDir, artifacts, metrics };
}
