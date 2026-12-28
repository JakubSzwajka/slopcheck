// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Jakub Szwajka

import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import path from "node:path";

const SCHEME = /^[a-z][a-z0-9+.-]*:/iu;

const REPO_LOCAL_GIT_ENV = [
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_COMMON_DIR",
  "GIT_CONFIG",
  "GIT_CONFIG_COUNT",
  "GIT_CONFIG_PARAMETERS",
  "GIT_DIR",
  "GIT_GRAFT_FILE",
  "GIT_IMPLICIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_NO_REPLACE_OBJECTS",
  "GIT_OBJECT_DIRECTORY",
  "GIT_PREFIX",
  "GIT_REPLACE_REF_BASE",
  "GIT_SHALLOW_FILE",
  "GIT_WORK_TREE",
];

export const relativeLinkPath = (target) => {
  const trimmed = target.trim();
  if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("//")) return null;
  if (SCHEME.test(trimmed) || trimmed.includes("{")) return null;
  const bare = trimmed.split("#")[0].split("?")[0];
  try {
    return decodeURIComponent(bare);
  } catch {
    return bare;
  }
};

export const resolveLink = (fromFile, linkedPath) => {
  const joined = linkedPath.startsWith("/")
    ? linkedPath.slice(1)
    : path.posix.join(path.posix.dirname(fromFile), linkedPath);
  const normalized = path.posix.normalize(joined || ".").replace(/\/+$/u, "");
  const resolved = normalized === "." ? "" : normalized;
  return resolved === ".." || resolved.startsWith("../") ? null : resolved;
};

const git = (args, cwd) => {
  // Hooks export GIT_DIR and friends, which would pin git to the hook's repository and cwd.
  const env = { ...process.env };
  for (const name of REPO_LOCAL_GIT_ENV) delete env[name];
  return execFileSync("git", args, {
    cwd,
    env,
    encoding: "utf8",
    maxBuffer: 512 * 1024 * 1024,
    stdio: ["ignore", "pipe", "ignore"],
  });
};

const nullSeparated = (output) => output.split("\0").filter(Boolean);

const repositoryOf = (directory) => {
  try {
    return realpathSync(path.resolve(git(["rev-parse", "--show-toplevel"], directory).trim()));
  } catch {
    return null;
  }
};

const trackedPaths = (root) => {
  const paths = new Set([""]);
  for (const file of nullSeparated(git(["ls-files", "-z"], root))) {
    const parts = file.split("/");
    for (let end = 1; end <= parts.length; end += 1) paths.add(parts.slice(0, end).join("/"));
  }
  return paths;
};

const toPosix = (relativePath) => relativePath.split(path.sep).join("/");

export const noBrokenRelativeLinksRule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Require relative Markdown links, images, and definitions to point at a git-tracked path.",
    },
    messages: {
      broken: 'Broken relative link "{{target}}": no tracked file or directory at that path.',
    },
    schema: [],
  },

  create(context) {
    const filename = path.resolve(context.cwd, context.physicalFilename ?? context.filename);
    const directory = realpathSync(path.dirname(filename));
    let repository;

    const check = (node) => {
      const linked = relativeLinkPath(node.url ?? "");
      if (linked === null) return;
      if (repository === undefined) {
        const root = repositoryOf(directory);
        repository =
          root === null
            ? null
            : {
                paths: trackedPaths(root),
                fromFile: toPosix(
                  path.relative(root, path.join(directory, path.basename(filename))),
                ),
              };
      }
      if (repository === null) return;
      const resolved = resolveLink(repository.fromFile, linked);
      if (resolved !== null && repository.paths.has(resolved)) return;
      context.report({ loc: node.position, messageId: "broken", data: { target: node.url } });
    };

    return { link: check, image: check, definition: check };
  },
};
