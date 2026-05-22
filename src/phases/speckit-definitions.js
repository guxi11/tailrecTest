// Speckit-style phase definitions: structured role prompts + full artifact passthrough
// Key difference from control: independent sessions + templated spec format
// Key difference from tailrec: no context selection, ALL prior artifacts included

import { PHASES } from "./definitions.js";

const ROLE_PREAMBLE = {
  "env-setup": `You are a senior DevOps engineer performing environment setup.
Your task is strictly scoped to dependency management. Follow the spec exactly.`,

  implementation: `You are a senior software engineer implementing from a validated spec.
Follow the design document precisely. Do not deviate from the architecture.`,

  "unit-testing": `You are a senior QA engineer writing unit tests.
You have access to the full implementation. Cover all public APIs.`,
};

// Structured spec envelope wrapping the raw content
const specEnvelope = (phase, sections) => `${ROLE_PREAMBLE[phase]}

---
# SPEC: ${phase}
${sections.map(([heading, content]) => `## ${heading}\n${content}`).join("\n\n")}
---

Deliverable: Output ONLY the requested files, each in a code fence with the relative file path as the language tag.
Do not explain. Do not summarize. Code only.`;

export const PHASES_SPECKIT = {
  "env-setup": {
    prompt: (bench) =>
      specEnvelope("env-setup", [
        ["Product Requirements", bench.prd],
        ["Design Constraints", bench.design],
        ["Task", "Generate the complete dependency manifest for this project."],
      ]),
    extract: PHASES["env-setup"].extract,
  },

  implementation: {
    prompt: (bench, prevArtifacts) =>
      specEnvelope("implementation", [
        ["Product Requirements", bench.prd],
        ["Design", bench.design],
        ["Dependencies (validated)", formatAll(prevArtifacts)],
        ["Task", "Implement all source files per the design."],
      ]),
    extract: PHASES["implementation"].extract,
  },

  "unit-testing": {
    prompt: (bench, prevArtifacts) =>
      specEnvelope("unit-testing", [
        ["Product Requirements", bench.prd],
        ["Design", bench.design],
        ["Full Implementation", formatAll(prevArtifacts)],
        ["Task", "Write comprehensive unit tests. Target >80% statement coverage."],
      ]),
    extract: PHASES["unit-testing"].extract,
  },
};

function formatAll(artifacts) {
  if (!artifacts || Object.keys(artifacts).length === 0) return "(none)";
  return Object.entries(artifacts)
    .flatMap(([, files]) => Object.entries(files || {}))
    .map(([name, content]) => `--- ${name} ---\n${content}`)
    .join("\n\n");
}
