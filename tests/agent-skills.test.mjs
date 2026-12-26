import test from "node:test";
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";

const root = new URL("../.agents/skills/", import.meta.url);
const skills = [
  "agent-reach",
  "ui-ux-pro-max",
  "impeccable",
  "frontend-design",
  "webapp-testing",
  "marketing-video",
  "app-store-optimization",
  "copywriting",
  "product-onboarding",
  "product-launch"
];

test("all adopted Agent Skills expose valid entry-point metadata", async () => {
  for (const skill of skills) {
    const source = await readFile(new URL(skill + "/SKILL.md", root), "utf8");
    assert.match(source, /^---\s*\n/);
    const name = source.match(/\nname:\s*([^\n]+)/)?.[1]?.trim();
    assert.equal(name, skill, `skill metadata name must match folder: ${skill}`);
    assert.match(source, /\ndescription:\s*[^\n]+/);
  }
});

test("Agent-Reach vendored skill contains no release-template placeholders", async () => {
  const source = await readFile(new URL("agent-reach/SKILL.md", root), "utf8");
  assert.doesNotMatch(source, /\\{\\{(?:VERSION|CHANNEL_TABLE)\\}\\}/);
});

test("UI UX Pro Max includes local search data and stack catalogues", async () => {
  const required = [
    "ui-ux-pro-max/scripts/search.py",
    "ui-ux-pro-max/scripts/core.py",
    "ui-ux-pro-max/data/styles.csv",
    "ui-ux-pro-max/data/ux-guidelines.csv",
    "ui-ux-pro-max/data/colors.csv",
    "ui-ux-pro-max/data/charts.csv",
    "ui-ux-pro-max/data/stacks/html-tailwind.csv",
    "ui-ux-pro-max/data/stacks/jetpack-compose.csv"
  ];
  for (const item of required) await access(new URL(item, root));
});

test("Impeccable review playbooks and launcher are present", async () => {
  const required = [
    "impeccable/scripts/impeccable",
    "impeccable/reference/routing.md",
    "impeccable/reference/craft-floor.md",
    "impeccable/reference/audit.md",
    "impeccable/reference/critique.md",
    "impeccable/reference/operate.md",
    "impeccable/reference/harden.md"
  ];
  for (const item of required) await access(new URL(item, root));
});

test("marketing and browser-testing skills include selected references", async () => {
  const required = [
    "marketing-video/references/product-demo-recording.md",
    "app-store-optimization/references/google-play-specs.md",
    "copywriting/references/copy-frameworks.md",
    "product-onboarding/references/minimum-path-to-value.md",
    "product-launch/references/site-launch-qa.md",
    "webapp-testing/scripts/with_server.py"
  ];
  for (const item of required) await access(new URL(item, root));
});

test("developer skills remain outside customer app dependencies and bundle", async () => {
  const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  assert.equal(Object.keys(deps).some(name => /agent-reach|impeccable|marketingskills|ui-ux-pro-max|mempalace|openclaw|three/i.test(name)), false);
  const build = await readFile(new URL("../scripts/build-web.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(build, /\.agents\/skills/);
});
