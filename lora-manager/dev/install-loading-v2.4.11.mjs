/**
 * Restore the LoRA Manager 1.5.1 loading changes onto the already-integrated
 * MooshieUI 2.4.11 / MooshieUIplus 0.3.9 baseline (local commit 155f96c).
 * This is a module update, not a clean-upstream or cross-version installer.
 *
 * Usage: node install-loading-v2.4.11.mjs <source-tree> [--check]
 * --check reads only. A complete existing application of the patch is a no-op.
 * The patch owns Gallery, the keyed queue/tests, and the localOnly API in both
 * desktop and browser modes. No build, deployment, network or Git commit runs.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const here = path.dirname(fileURLToPath(import.meta.url));
const [target, ...flags] = process.argv.slice(2);
if (!target || target.startsWith("--") || flags.some((flag) => flag !== "--check")) {
  throw new Error("Usage: node install-loading-v2.4.11.mjs <source-tree> [--check]");
}
const checkOnly = flags.includes("--check");
const source = path.resolve(target);
const packageFile = path.join(source, "package.json");
const version = JSON.parse(fs.readFileSync(packageFile, "utf8")).version;
if (version !== "2.4.11") {
  throw new Error("LoRA loading update is only adapted to MooshieUI 2.4.11: " + version);
}
const gallery = fs.readFileSync(path.join(source, "src/lib/components/generation/LoraGallery.svelte"), "utf8");
const installedVersion = path.join(source, "src/lib/addons/lora-browser/version.json");
if (!gallery.includes("import LoraFilterBar") || !gallery.includes("import LoraExternalSearch") || !fs.existsSync(installedVersion)) {
  throw new Error("Apply the existing MooshieUIplus 2.4.11 integration first; the LoRA base module is missing.");
}
const versionFile = path.join(here, "version.json");
if (JSON.parse(fs.readFileSync(versionFile, "utf8")).version !== "1.5.1") {
  throw new Error("This version-specific update requires the matching LoRA Manager 1.5.1 source manifest.");
}
const patchFile = path.join(here, "loading-v2.4.11.patch");
function gitApply(args) {
  const result = spawnSync("git", ["-c", "core.hooksPath=/dev/null", "apply", "--whitespace=nowarn", ...args, patchFile], {
    cwd: source, encoding: "utf8", windowsHide: true,
  });
  if (result.error) throw result.error;
  return result;
}
const alreadyApplied = gitApply(["--reverse", "--check"]).status === 0;
if (!alreadyApplied) {
  const check = gitApply(["--check"]);
  if (check.status !== 0) {
    throw new Error("LoRA loading patch does not match this source; no changes made.\n" + check.stderr);
  }
}
if (checkOnly) {
  console.log(alreadyApplied ? "LoRA 1.5.1 loading patch already present; no changes made." : "LoRA 1.5.1 loading patch can be applied; no changes made.");
} else {
  if (!alreadyApplied) {
    const applied = gitApply([]);
    if (applied.status !== 0) throw new Error("LoRA loading patch failed.\n" + applied.stderr);
  }
  fs.copyFileSync(versionFile, installedVersion);
  console.log("LoRA Manager 1.5.1 loading source is present in MooshieUI 2.4.11. No build or deployment was performed.");
}
