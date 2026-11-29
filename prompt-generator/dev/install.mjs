import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const folder = path.dirname(fileURLToPath(import.meta.url));
const sourceArg = process.argv[2];
if (process.argv.length !== 3 || !sourceArg || !path.isAbsolute(sourceArg)) {
  throw Error('請明確指定已整合 MooshieUIplus 的 MooshieUI 2.4.11 原始碼絕對路徑：node install.mjs "D:\\path\\to\\source"');
}
const source = path.resolve(sourceArg);
const packageFile = path.join(source, "package.json");
if (!fs.existsSync(packageFile)) throw Error("找不到來源 package.json：" + source);
const version = JSON.parse(fs.readFileSync(packageFile, "utf8")).version;
if (version !== "2.4.11") {
  throw Error("Prompt Generator 1.2.0 僅驗證已整合 MooshieUIplus 的 MooshieUI 2.4.11；此來源版本為 " + version);
}

// This updates an existing integration. The retained 2.3.x patches are historical
// references and must not be applied to newer or unverified source trees.
function requireIntegration(relativePath, patterns) {
  const file = path.join(source, relativePath);
  if (!fs.existsSync(file)) throw Error("缺少既有整合檔案：" + relativePath);
  const text = fs.readFileSync(file, "utf8");
  if (patterns.some(pattern => !pattern.test(text))) {
    throw Error("來源缺少 Prompt Generator 所需的既有整合或 store 契約：" + relativePath);
  }
}

requireIntegration("src/lib/components/generation/BottomPanel.svelte", [
  /import\s+PromptGeneratorPage\s+from\s+["'][^"']*addons\/prompt-generator\/PromptGeneratorPage\.svelte["']/,
  /<PromptGeneratorPage(?:\s|\/|>)/,
]);
requireIntegration("src/lib/addons/prompt-generator/PromptGeneratorPage.svelte", [
  /picture_generator_action/,
]);
requireIntegration("src-tauri/src/commands/mod.rs", [
  /pub\s+mod\s+picture_generator\s*;/,
]);
requireIntegration("src-tauri/src/lib.rs", [
  /commands::picture_generator::picture_generator_action/,
]);
requireIntegration("src/lib/stores/generation.svelte.ts", [
  /export\s+const\s+generation\b/,
  /\bpositivePrompt\b/,
  /\bsaveSettings\s*\(/,
]);
requireIntegration("src/lib/stores/generationTabs.svelte.ts", [
  /export\s+const\s+generationTabs\b/,
  /\bactiveId\b/, /\bactiveIndex\b/, /\bactiveTab\b/,
]);

const files = [
  ["PromptGeneratorPage.svelte", "src/lib/addons/prompt-generator/PromptGeneratorPage.svelte"],
  ["promptWorkflow.ts", "src/lib/addons/prompt-generator/promptWorkflow.ts"],
  ["version.json", "src/lib/addons/prompt-generator/version.json"],
  ["picture_generator.rs", "src-tauri/src/commands/picture_generator.rs"],
  ["service.cjs", "src-tauri/src/commands/service.cjs"],
];
for (const [filename] of files) {
  if (!fs.existsSync(path.join(folder, filename))) throw Error("缺少模組開發檔案：" + filename);
}
for (const [filename, relativePath] of files) {
  fs.copyFileSync(path.join(folder, filename), path.join(source, relativePath));
}
console.log("Prompt Generator 1.2.0 source updated in " + source + ". Rebuild the application before deployment; portable B runtime is packaged separately.");
