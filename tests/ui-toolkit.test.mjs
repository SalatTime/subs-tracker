import test from "node:test";
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";

const requiredFiles = [
  "../AGENTS.md",
  "../docs/UI-TOOLKIT.md",
  "../.agents/skills/lopyra-visual-design/SKILL.md",
  "../.agents/skills/lopyra-visual-qa/SKILL.md",
  "../.agents/skills/ui-ux-pro-max/SKILL.md",
  "../.agents/skills/ui-ux-pro-max/LICENSE",
  "../.agents/skills/ui-ux-pro-max/scripts/search.py",
  "../.agents/skills/ui-ux-pro-max/scripts/core.py",
  "../.agents/skills/ui-ux-pro-max/scripts/design_system.py",
  "../.agents/skills/ui-ux-pro-max/data/styles.csv",
  "../.agents/skills/ui-ux-pro-max/data/ui-reasoning.csv",
  "../.agents/skills/ui-ux-pro-max/data/ux-guidelines.csv",
];

test("Lopyra Codex visual skills and their required search data are present", async () => {
  for (const relativePath of requiredFiles) {
    await access(new URL(relativePath, import.meta.url));
  }
});

test("development-only design skills are not copied into the app bundle", async () => {
  const buildScript = await readFile(new URL("../scripts/build-web.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(buildScript, /\.agents|UI-TOOLKIT/);
  assert.match(buildScript, /for \(const file of \["index\.html"/);
});

test("project guidance preserves offline vanilla and Red Orbit constraints", async () => {
  const guidance = await readFile(new URL("../AGENTS.md", import.meta.url), "utf8");
  assert.match(guidance, /vanilla HTML, CSS, and JavaScript/);
  assert.match(guidance, /Never merge, publish/);
  assert.match(guidance, /Red Orbit/);
});
