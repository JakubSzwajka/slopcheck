#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Jakub Szwajka

import * as fs from "node:fs";

const DEPENDENCY_FIELDS = ["dependencies", "devDependencies", "optionalDependencies"];
const EXACT_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u;
const COMMIT_PINNED_GIT = /^(?:github:|git\+https:\/\/|git\+ssh:\/\/)[^#]+#[0-9a-f]{40}$/u;
const WORKSPACE_LIST_ITEM = /^\s*-\s+["']?([^"'#\s]+)["']?\s*(?:#.*)?$/u;
const BLANK_OR_COMMENT = /^\s*(?:#.*)?$/u;

export const isExact = (spec) => {
  if (spec.startsWith("workspace:")) return EXACT_VERSION.test(spec.slice("workspace:".length));
  const target = spec.startsWith("npm:") ? spec.slice(spec.lastIndexOf("@") + 1) : spec;
  return EXACT_VERSION.test(target) || COMMIT_PINNED_GIT.test(spec);
};

export const workspaceManifests = (workspaceFile) => {
  const lines = fs.readFileSync(workspaceFile, "utf8").split("\n");
  const start = lines.findIndex((line) => line.trimEnd() === "packages:");
  const patterns = [];
  for (const line of start === -1 ? [] : lines.slice(start + 1)) {
    if (BLANK_OR_COMMENT.test(line)) continue;
    const item = WORKSPACE_LIST_ITEM.exec(line);
    if (item === null) break;
    patterns.push(`${item[1]}/package.json`);
  }
  if (patterns.length === 0) throw new Error(`no \`packages:\` list found in ${workspaceFile}`);
  return ["package.json", ...fs.globSync(patterns).sort()];
};

export const looseSpecs = (manifest) => {
  const loose = DEPENDENCY_FIELDS.flatMap((field) =>
    Object.entries(manifest[field] ?? {})
      .filter(([, spec]) => !isExact(spec))
      .map(([name, spec]) => `${field}.${name}: ${spec}`),
  );
  const packageManager = manifest.packageManager;
  if (packageManager !== undefined && !EXACT_VERSION.test(packageManager.split("@").pop() ?? ""))
    loose.push(`packageManager: ${packageManager}`);
  return loose;
};

if (import.meta.main) {
  const paths =
    process.argv.length > 2 ? process.argv.slice(2) : workspaceManifests("pnpm-workspace.yaml");
  let failed = false;
  for (const manifestPath of paths) {
    const loose = looseSpecs(JSON.parse(fs.readFileSync(manifestPath, "utf8")));
    if (loose.length === 0) continue;
    failed = true;
    console.error(`Dependencies in ${manifestPath} must be exact versions or full commit SHAs:`);
    for (const line of loose) console.error(`  ${line}`);
  }
  if (failed) process.exit(1);
  console.log(`pins: every dependency is exact in ${paths.join(", ")}`);
}
