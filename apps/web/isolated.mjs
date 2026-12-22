import variant from "@jitl/quickjs-singlefile-cjs-release-sync";
import { newQuickJSWASMModuleFromVariant } from "quickjs-emscripten-core";
import { transform } from "sucrase";
import { script } from "./checks.mjs";

// Serialized into the guest VM. Do not expose host callbacks or native modules.
function harness(records, entry, probe) {
  const modules = new Map(records),
    cache = new Map(),
    groups = [],
    rows = [];
  function unsupported(message) {
    const err = new Error(message);
    err.name = "UnsupportedCase";
    throw err;
  }
  function statusOf(e) {
    return e?.name === "UnsupportedCase"
      ? "unsupported"
      : e?.name === "AssertionError"
        ? "fail"
        : "error";
  }
  function describe(name, f) {
    groups.push(String(name));
    try {
      const r = f();
      if (r?.then)
        unsupported("Asynchronous suites require the original test runner");
    } finally {
      groups.pop();
    }
  }
  function test(name, f) {
    if (typeof f !== "function" || f.length || arguments.length !== 2)
      unsupported("Only synchronous two-argument tests are supported");
    let status = "pass",
      detail = "";
    try {
      const value = f();
      if (value?.then) {
        status = "unsupported";
        detail = "Async test requires the original test runner";
      }
    } catch (e) {
      status = statusOf(e);
      detail = String(e?.message || e).slice(0, 300);
    }
    if (rows.length >= 500) throw Error("More than 500 cases in one suite");
    rows.push({
      name: [...groups, String(name)].join(" / ").slice(0, 180),
      status,
      detail,
    });
  }
  function fail(reason) {
    const e = new Error(String(reason || "Assertion failed"));
    e.name = "AssertionError";
    throw e;
  }
  function assert(value, msg) {
    if (!value) fail(msg);
  }
  function strictEqual(a, b, msg) {
    if (!Object.is(a, b))
      fail(
        msg ||
          "Expected " +
            String(b).slice(0, 70) +
            ", received " +
            String(a).slice(0, 70),
      );
  }
  function deep(a, b) {
    if (Object.is(a, b)) return true;
    if (
      !a ||
      !b ||
      typeof a !== "object" ||
      typeof b !== "object" ||
      Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)
    )
      return false;
    if (
      ![Object.prototype, Array.prototype, null].includes(
        Object.getPrototypeOf(a),
      )
    )
      throw Error("Only plain objects and arrays support deep checks here");
    if (Array.isArray(a) && a.length !== b.length) return false;
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length &&
      keys.every((k) => Object.hasOwn(b, k) && deep(a[k], b[k]))
    );
  }
  function deepEqual(a, b, m) {
    if (!deep(a, b)) fail(m || "Expected matching objects");
  }
  Object.assign(assert, {
    fail,
    strictEqual,
    deepStrictEqual: deepEqual,
    deepEqual,
    ok: assert,
    strict: assert,
    equal(a, b, m) {
      if (a != b) fail(m || "Expected equal values");
    },
    notStrictEqual(a, b, m) {
      if (Object.is(a, b)) fail(m || "Expected distinct values");
    },
    throws(f, exp) {
      let caught = false;
      try {
        f();
      } catch (e) {
        caught = true;
        if (exp instanceof RegExp && !exp.test(String(e)))
          fail("Thrown error did not match");
        if (typeof exp === "function" && !(e instanceof exp))
          fail("Unexpected error type");
        if (exp && typeof exp === "object" && !(exp instanceof RegExp))
          throw Error("Unsupported exception matcher");
      }
      if (!caught) fail("Expected an exception");
    },
  });
  const strict = Object.assign((v, m) => assert(v, m), assert, {
    equal: strictEqual,
  });
  Object.assign(test, { it: test, test, describe });
  const expect = (value) => ({
    toBe: (x) => strictEqual(value, x),
    toEqual: (x) => deepEqual(value, x),
    toStrictEqual: (x) => deepEqual(value, x),
    toBeTruthy: () => assert(value),
    toBeFalsy: () => assert(!value),
    toBeNull: () => strictEqual(value, null),
    toHaveLength: (x) => strictEqual(value.length, x),
  });
  const runner = { it: test, test, describe, expect };
  Object.assign(globalThis, runner, {
    console: { log() {}, info() {}, warn() {}, error() {} },
  });
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const rec = modules.get(file);
    if (!rec) throw Error("Module unavailable in isolated test · " + file);
    if (rec.asyncModule)
      unsupported(
        "Top-level await in " + file + " requires the original test runner.",
      );
    const mod = { exports: {} };
    cache.set(file, mod);
    function require(spec) {
      if (["assert", "node:assert"].includes(spec)) return assert;
      if (["assert/strict", "node:assert/strict"].includes(spec)) return strict;
      if (spec === "node:test") return test;
      if (["vitest", "@jest/globals", "mocha"].includes(spec)) return runner;
      if (!Object.hasOwn(rec.refs, spec)) {
        if (spec.startsWith(".")) throw Error("Missing local module · " + spec);
        unsupported(
          "Use the project’s own test runner for " +
            spec +
            ". This dependency is unavailable in the browser.",
        );
      }
      return load(rec.refs[spec]);
    }
    if (rec.json) mod.exports = JSON.parse(rec.source);
    else
      new Function("module", "exports", "require", rec.source)(
        mod,
        mod.exports,
        require,
      );
    return mod.exports;
  }
  try {
    const exports = load(entry);
    if (probe) {
      const fn =
        probe.method === "default" && typeof exports === "function"
          ? exports
          : Object.hasOwn(exports, probe.method)
            ? exports[probe.method]
            : null;
      if (typeof fn !== "function")
        throw Error(
          "Choose an exported function with the signature (state, request).",
        );
      const invoke = (state) => {
        const next = fn(
          JSON.parse(JSON.stringify(state)),
          JSON.parse(JSON.stringify(probe.request)),
        );
        if (next === undefined || next?.then || typeof next === "function")
          throw Error("The function must return a synchronous JSON state.");
        return JSON.parse(JSON.stringify(next));
      };
      const first = invoke(probe.state);
      const second = invoke(first);
      const equal = deep(first, second);
      rows.push({
        name: "Same request delivered twice",
        status: equal ? "pass" : "fail",
        detail: equal
          ? "State was unchanged on retry."
          : "State changed on retry.",
        first: JSON.stringify(first).slice(0, 1800),
        second: JSON.stringify(second).slice(0, 1800),
      });
    }
  } catch (e) {
    rows.push({
      name: "Load suite",
      status: statusOf(e),
      detail: String(e?.message || e).slice(0, 300),
    });
  }
  if (!rows.length)
    rows.push({
      name: "No supported cases",
      status: "unsupported",
      detail: "Run with the project's own test runner.",
    });
  return JSON.stringify(rows);
}

let wasm;
export async function runTests(
  data,
  checks,
  progress = () => {},
  probe = null,
) {
  const suites = probe ? [probe.path] : checks.report.suites;
  if (!suites.length) return [];
  if (suites.length > 40)
    throw Error("More than 40 candidate suites. Select a smaller package.");
  const compiled = new Map(),
    results = [];
  const q = await (wasm ??= newQuickJSWASMModuleFromVariant(variant));
  const start = Date.now();
  for (const path of suites) {
    if (Date.now() - start > 16000 || results.length >= 1500)
      throw Error("Test budget reached. Select a smaller package.");
    progress("Running " + path, suites.indexOf(path), suites.length);
    try {
      const entries = new Map();
      let size = 0;
      function add(file) {
        if (entries.has(file) || !data.files.has(file)) return;
        const text = data.files.get(file);
        if ((size += text.length) > 2 * 1048576 || entries.size >= 200)
          throw Error(
            "Module graph exceeds the 2 MiB or 200 module test limit.",
          );
        if (!script.test(file) && !file.endsWith(".json")) return;
        if (!compiled.has(file)) {
          let source = text;
          if (script.test(file)) {
            const transforms = ["imports"];
            if (/\.([cm]?ts|tsx)$/i.test(file)) transforms.push("typescript");
            if (/x$/i.test(file)) transforms.push("jsx");
            source = transform(text.replace(/^#![^\n]+/, ""), {
              transforms,
              filePath: file,
            }).code;
          }
          compiled.set(file, {
            refs: checks.links.get(file),
            asyncModule: checks.asyncModules.has(file),
            source,
            json: file.endsWith(".json"),
          });
        }
        const rec = compiled.get(file);
        entries.set(file, rec);
        for (const dep of Object.values(rec.refs)) add(dep);
      }
      add(path);
      const limit = Date.now() + 1200;
      const runtime = q.newRuntime();
      runtime.setMemoryLimit(32 * 1048576);
      runtime.setMaxStackSize(512 * 1024);
      runtime.setInterruptHandler(() => Date.now() > limit);
      const vm = runtime.newContext();
      try {
        const response = vm.evalCode(
          "(" +
            harness.toString() +
            ")(" +
            JSON.stringify([...entries]) +
            "," +
            JSON.stringify(path) +
            "," +
            JSON.stringify(probe) +
            ")",
        );
        if (response.error) {
          response.error.dispose();
          throw Error("Test stopped by the execution limit or a VM error.");
        }
        let raw;
        try {
          raw = vm.getString(response.value);
        } finally {
          response.value.dispose();
        }
        if (raw.length > 500000) throw Error("Test output too large.");
        const rows = JSON.parse(raw);
        if (!Array.isArray(rows) || !rows.length || rows.length > 501)
          throw Error("Invalid test response.");
        for (const r of rows) {
          if (
            !["pass", "fail", "error", "unsupported"].includes(r.status) ||
            typeof r.name !== "string" ||
            typeof r.detail !== "string"
          )
            throw Error("Invalid test response.");
          results.push({
            path,
            name: r.name.slice(0, 180),
            detail: r.detail.slice(0, 300),
            status: r.status,
            ...(probe &&
            typeof r.first === "string" &&
            typeof r.second === "string"
              ? {
                  first: r.first.slice(0, 1800),
                  second: r.second.slice(0, 1800),
                }
              : {}),
          });
        }
      } finally {
        vm.dispose();
        runtime.dispose();
      }
    } catch (e) {
      results.push({
        path,
        name: "Suite unavailable",
        status: "error",
        detail: e.message.slice(0, 300),
      });
    }
  }
  return results;
}
