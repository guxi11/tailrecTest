// Phase definitions: prompt templates + evaluation logic for each SDLC phase

export const PHASES = {
  "env-setup": {
    prompt: (bench) => `You are setting up a software project.

Given the following PRD (Product Requirements Document):

${bench.prd}

Generate the complete dependency manifest files needed for this project.
- If Python: requirements.txt (pinned versions)
- If Node: package.json with dependencies
- If C++: CMakeLists.txt
- If Java: pom.xml or build.gradle

Output ONLY the file contents, wrapped in code fences with the filename as language tag.`,

    // Extracts generated files from LLM output
    extract: (output) => extractCodeBlocks(output),
  },

  implementation: {
    prompt: (bench, prevArtifacts) => `You are implementing a software project.

PRD:
${bench.prd}

Design:
${bench.design}

Dependencies (already set up):
${formatArtifacts(prevArtifacts["env-setup"])}

Implement the complete source code. Follow the design document exactly.
Output all source files, each wrapped in code fences with relative file path as language tag.`,

    extract: (output) => extractCodeBlocks(output),
  },

  "unit-testing": {
    prompt: (bench, prevArtifacts) => `You are writing unit tests for a software project.

PRD:
${bench.prd}

Implementation:
${formatArtifacts(prevArtifacts["implementation"])}

Write comprehensive unit tests covering all public functions/methods.
Use the standard test framework for the language (pytest, jest, gtest, junit).
Aim for >80% statement coverage.
Output test files wrapped in code fences with relative file path as language tag.`,

    extract: (output) => extractCodeBlocks(output),
  },
};

// Parse ```filename\n...\n``` blocks from LLM output
function extractCodeBlocks(text) {
  const blocks = {};
  const regex = /```([^\n]+)\n([\s\S]*?)```/g;
  let match;
  while ((match = regex.exec(text)) !== null) {
    const [, filename, content] = match;
    // Skip generic language tags
    if (!filename.includes("/") && !filename.includes(".")) continue;
    blocks[filename.trim()] = content;
  }
  return blocks;
}

function formatArtifacts(artifacts) {
  if (!artifacts) return "(none)";
  return Object.entries(artifacts)
    .map(([name, content]) => `--- ${name} ---\n${content}`)
    .join("\n\n");
}
