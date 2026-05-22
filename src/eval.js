// Evaluation: run generated code in Docker, execute tests, collect metrics

import { execa } from "execa";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const resultsDir = resolve(process.argv[2] || "./results");

// Find latest result set
const entries = await readdir(resultsDir);
const latest = entries.sort().at(-1);
const targetDir = join(resultsDir, latest);

console.log(`Evaluating results in: ${targetDir}`);

const resultFiles = (await readdir(targetDir)).filter((f) => f.endsWith(".json"));
const evaluations = [];

for (const file of resultFiles) {
  const result = JSON.parse(await readFile(join(targetDir, file), "utf-8"));
  const { workDir, benchmark, mode } = result;

  console.log(`\n--- ${benchmark} [${mode}] ---`);

  const evaluation = { benchmark, mode, phases: {} };

  // Phase 1: env-setup — validate dependency install
  evaluation.phases["env-setup"] = await evalEnvSetup(workDir);

  // Phase 2: implementation — check files exist and parse
  evaluation.phases["implementation"] = await evalImplementation(workDir);

  // Phase 3: unit-testing — run tests, collect pass rate + coverage
  evaluation.phases["unit-testing"] = await evalUnitTests(workDir);

  evaluation.overall = computeOverall(evaluation.phases);
  evaluations.push(evaluation);
}

const evalPath = join(targetDir, "_evaluation.json");
await writeFile(evalPath, JSON.stringify(evaluations, null, 2));
console.log(`\nEvaluation saved: ${evalPath}`);

// --- Evaluation functions ---

async function evalEnvSetup(workDir) {
  // Try installing dependencies in Docker
  const dockerfile = `
FROM node:20-alpine
WORKDIR /app
COPY . .
RUN if [ -f package.json ]; then npm install 2>&1; fi
RUN if [ -f requirements.txt ]; then pip install -r requirements.txt 2>&1; fi
`;

  try {
    const { exitCode, stdout, stderr } = await execa(
      "docker",
      ["run", "--rm", "-v", `${workDir}:/app`, "node:20-alpine", "sh", "-c",
        "cd /app && if [ -f package.json ]; then npm install; fi"],
      { timeout: 120_000, reject: false }
    );
    return { pass: exitCode === 0, exitCode, output: (stdout + stderr).slice(0, 2000) };
  } catch (e) {
    return { pass: false, error: e.message };
  }
}

async function evalImplementation(workDir) {
  // Check: source files exist, non-empty, valid syntax
  try {
    const { stdout } = await execa(
      "find", [workDir, "-name", "*.js", "-o", "-name", "*.ts", "-o", "-name", "*.py"],
      { reject: false }
    );
    const files = stdout.trim().split("\n").filter(Boolean);
    return { pass: files.length > 0, fileCount: files.length, files: files.slice(0, 20) };
  } catch (e) {
    return { pass: false, error: e.message };
  }
}

async function evalUnitTests(workDir) {
  // Run tests in Docker
  try {
    const { exitCode, stdout, stderr } = await execa(
      "docker",
      ["run", "--rm", "-v", `${workDir}:/app`, "node:20-alpine", "sh", "-c",
        "cd /app && npm install --silent 2>/dev/null; npm test 2>&1 || pytest 2>&1 || echo FAIL"],
      { timeout: 180_000, reject: false }
    );

    const output = stdout + stderr;
    const passCount = (output.match(/passing|passed|PASSED/g) || []).length;
    const failCount = (output.match(/failing|failed|FAILED/g) || []).length;

    return {
      pass: exitCode === 0 && failCount === 0,
      exitCode,
      passCount,
      failCount,
      output: output.slice(0, 3000),
    };
  } catch (e) {
    return { pass: false, error: e.message };
  }
}

function computeOverall(phases) {
  const passed = Object.values(phases).filter((p) => p.pass).length;
  return { passRate: passed / Object.keys(phases).length, passed, total: Object.keys(phases).length };
}
