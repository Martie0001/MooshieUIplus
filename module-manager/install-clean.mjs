/**
 * Integrate all MooshieUIplus add-ons into a pristine matching MooshieUI source.
 * Each complete patch belongs to the exact upstream version in its filename.
 * This script never touches installed EXEs, models, or user profiles.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const supported = ["2.3.51", "2.4.0", "2.4.4", "2.4.11", "2.4.13", "2.4.16", "2.4.19", "2.4.21", "2.4.25", "2.4.27", "2.4.30", "2.4.31"];
if (!process.argv[2]) {
  throw new Error("Usage: node module-manager/install-clean.mjs <matching MooshieUI source path>. Supported: " + supported.join(", "));
}
const source = path.resolve(process.argv[2]);
const packageFile = path.join(source, "package.json");
if (!fs.existsSync(packageFile)) throw new Error("MooshieUI source package.json not found");
const version = JSON.parse(fs.readFileSync(packageFile, "utf8")).version;
if (!supported.includes(version)) {
  throw new Error("No complete integration for " + version + ". Supported: " + supported.join(", ") + ". Use a matching historical bundle for older versions.");
}
const patch = path.join(here, `integrated-${version}.patch`);
if (!fs.existsSync(patch)) throw new Error("Matching integration patch not found: " + patch);
const git = (args, stdio = "inherit") =>
  execFileSync("git", ["-c", "core.hooksPath=/dev/null", ...args], { cwd: source, stdio });

// An exact previous application is a no-op, including all required helper files.
let alreadyApplied = false;
try {
  git(["apply", "--reverse", "--check", patch], "pipe");
  alreadyApplied = true;
} catch {
  // Check the forward patch below. Diverged or older integrations are not overwritten.
}
if (alreadyApplied) {
  console.log(`MooshieUIplus integration already matches the local ${version} patch. No EXE deployed.`);
  process.exit(0);
}
try {
  git(["apply", "--check", patch]);
} catch {
  throw new Error("This source does not match the complete patch. Use pristine matching upstream source, or the version-specific module updater for an existing integration. No files changed.");
}
git(["apply", patch]);
console.log(`MooshieUIplus source integration complete for ${version}. No EXE deployed.`);
