import { parser as js } from "@lezer/javascript";
import { parser as java } from "@lezer/java";
import { parser as py } from "@lezer/python";
import { parser as rs } from "@lezer/rust";
import { parser as css } from "@lezer/css";
import { parser as html } from "@lezer/html";
import { parseDocument } from "yaml";
import { parse as toml } from "smol-toml";

const parsers = {
  java,
  py,
  rs,
  css,
  html,
  htm: html,
  js: js.configure({ dialect: "jsx" }),
  ts: js.configure({ dialect: "ts" }),
  tsx: js.configure({ dialect: "ts jsx" }),
};
export const script = /\.[cm]?[jt]sx?$/i;
export const suite =
  /(?:^|\/)(?:(?:[^/]+\.)?(?:spec|test|tests)|(?:tests?|__tests__)\/[^/]+)\.[cm]?[jt]sx?$/i;
export function resolvePath(from, spec, files) {
  const parts = from.split("/").slice(0, -1);
  for (const p of spec.split(/[?#]/)[0].split("/")) {
    if (p === "..") {
      if (!parts.length) return;
      parts.pop();
    } else if (p && p !== ".") parts.push(p);
  }
  const base = parts.join("/");
  const suffixes = [
    ".js",
    ".ts",
    ".jsx",
    ".tsx",
    ".cjs",
    ".mjs",
    ".cts",
    ".mts",
    ".json",
  ];
  const candidates = [
    base,
    ...suffixes.map((x) => base + x),
    ...suffixes.map((x) => (base ? base + "/" : "") + "index" + x),
  ];
  if (/\.[cm]?js$/.test(base))
    candidates.push(base.replace(/js$/, "ts"), base.replace(/js$/, "tsx"));
  return candidates.find((x) => files.has(x));
}
export function inspect(data, progress = () => {}) {
  const { files, paths, name, sha, total, count, skipped } = data;
  const findings = [],
    list = [],
    suites = [],
    scenarios = [],
    tools = new Set(),
    frequencies = new Map(),
    asyncModules = new Set(),
    links = new Map();
  let imports = 0,
    flagged = 0,
    checked = 0;
  for (const [path, body] of files) {
    const extension = path.split(".").pop().toLowerCase();
    const lang = script.test(path) ? extension.replace(/^[cm]/, "") : extension;
    const base = path.split("/").pop();
    const refs = {};
    const before = flagged;
    function warn(message, line = 1) {
      flagged++;
      if (findings.length < 160)
        findings.push({ path, line, message: message.slice(0, 220) });
    }
    if (suite.test(path)) suites.push(path);
    frequencies.set(lang, (frequencies.get(lang) || 0) + 1);
    if (base === "Cargo.toml") tools.add("Rust / Cargo");
    if (base === "pyproject.toml" || lang === "py") tools.add("Python");
    if (lang === "java") tools.add("Java");
    if (lang === "ts" || lang === "tsx") tools.add("TypeScript");
    if (lang === "js" || lang === "jsx") tools.add("JavaScript");
    if (base === "package.json") tools.add("Node.js");
    try {
      if (lang === "json" || lang === "chronos") {
        const j = JSON.parse(body);
        if (
          lang === "chronos" ||
          j?.format === "chronos/1" ||
          (Array.isArray(j?.actions) &&
            Number.isInteger(j.nodes) &&
            Number.isInteger(j.seed))
        )
          scenarios.push(path);
        if (base === "package.json") {
          if (!j || Array.isArray(j) || typeof j !== "object")
            warn("Expected a package manifest object.");
          else {
            if (typeof j.scripts?.test === "string")
              tools.add("npm test declared");
            for (const dep of [
              "react",
              "express",
              "next",
              "vitest",
              "jest",
              "mocha",
              "vue",
              "fastify",
            ]) {
              if (j.dependencies?.[dep] || j.devDependencies?.[dep])
                tools.add(dep);
            }
          }
        }
      } else if (lang === "toml") toml(body);
      else if (lang === "yaml" || lang === "yml") {
        const d = parseDocument(body, { prettyErrors: false });
        for (const err of d.errors.slice(0, 4))
          warn(
            "YAML parse error · " + err.code,
            body.slice(0, err.pos?.[0] || 0).split("\n").length,
          );
      } else if (parsers[lang]) {
        const lines = [0];
        for (let i = 0; i < body.length; i++)
          if (body.charCodeAt(i) === 10) lines.push(i + 1);
        function line(offset) {
          let a = 0,
            b = lines.length;
          while (a < b) {
            const mid = Math.floor((a + b) / 2);
            if (lines[mid] <= offset) a = mid + 1;
            else b = mid;
          }
          return a;
        }
        let errors = 0;
        parsers[lang].parse(body).iterate({
          enter(n) {
            if (n.type.isError && errors++ < 3)
              warn(
                "Parser could not match this syntax. Check the compiler for confirmation.",
                line(n.from),
              );
            if (!script.test(path)) return;
            if (n.name === "AwaitExpression") {
              let parent = n.node.parent;
              while (
                parent &&
                ![
                  "FunctionDeclaration",
                  "FunctionExpression",
                  "ArrowFunction",
                  "MethodDeclaration",
                ].includes(parent.name)
              )
                parent = parent.parent;
              if (!parent) asyncModules.add(path);
            }
            if (n.name !== "String") return;
            const parent = n.node.parent;
            const req =
              parent?.name === "ArgList" &&
              parent.parent?.name === "CallExpression" &&
              body.slice(parent.parent.from, parent.from).trim() === "require";
            if (
              !req &&
              ![
                "ImportDeclaration",
                "ExportDeclaration",
                "DynamicImport",
              ].includes(parent?.name)
            )
              return;
            const spec = body.slice(n.from + 1, n.to - 1);
            if (!/^\.{1,2}(\/|$)/.test(spec)) return;
            imports++;
            const dest = resolvePath(path, spec, paths);
            if (!dest) warn("Unresolved local import " + spec, line(n.from));
            else refs[spec] = dest;
          },
        });
      }
    } catch (err) {
      const line = Number(
        /line (\d+)/i.exec(err.message)?.[1] || err.line || 1,
      );
      warn(
        "Could not parse " +
          extension.toUpperCase() +
          ". Check the file near this line.",
        line,
      );
    }
    links.set(path, refs);
    list.push({
      path,
      language: lang,
      issues: flagged - before,
      dependencies: Object.values(refs),
    });
    if (++checked % 25 === 0) progress("Checking source", checked, files.size);
  }
  const report = {
    name,
    sha,
    total,
    count,
    skipped,
    checked,
    flagged,
    findings,
    list,
    imports,
    tools: [...tools],
    languages: [...frequencies],
    suites,
    scenarios,
  };
  return { report, links, asyncModules };
}
