import {
  ZipReader,
  BlobReader,
  configure,
} from "@zip.js/zip.js/index-native.js";
configure({ useWebWorkers: false, chunkSize: 65536 });
const MiB = 1048576;
export const limits = {
  archive: 32 * MiB,
  total: 16 * MiB,
  each: MiB,
  entries: 10000,
  files: 1500,
  github: 180,
};
const omit =
  /(^|\/)(?:\.git|\.idea|\.venv|venv|env|\.env[^/]*|node_modules|dist|build|vendor|\.next|\.cache|coverage|target|__pycache__|__MACOSX|\.ssh|\.aws|\.config|\.npmrc|bin|obj)(\/|$)|(?:^|\/)(?:secrets?|credentials|id_rsa|id_ed25519|service[-_]?account[^/]*)(?:\.[^/]*)?$|\.(?:keystore|p12|pem|key|lock|min\.js|map)$/i;
const source =
  /\.(?:[cm]?[jt]sx?|py|java|rs|css|html?|toml|json|ya?ml|chronos)$/i;
function clean(path) {
  if (
    typeof path !== "string" ||
    path.length > 640 ||
    /[:\\\x00-\x1f\x7f]/.test(path) ||
    path.split("/").some((x) => !x || x === ".." || x === ".")
  )
    throw Error("Invalid path in project. Export a clean source folder.");
  return path;
}
function local(item) {
  const file = item.file || item;
  const path = item.path || file.webkitRelativePath || file.name;
  return { path, size: file.size, read: () => file.arrayBuffer() };
}
async function archive(file) {
  if (file.size > limits.archive)
    throw Error("ZIP exceeds 32 MiB. Exclude dependencies and build outputs.");
  const zip = new ZipReader(new BlobReader(file));
  const entries = [];
  let seen = 0;
  try {
    for await (const entry of zip.getEntriesGenerator()) {
      if (++seen > limits.entries)
        throw Error("Too many entries. Limit is 10,000.");
      if (entry.directory) continue;
      if (
        entry.encrypted ||
        ((entry.externalFileAttributes >>> 16) & 0xf000) === 0xa000
      )
        throw Error("Remove passwords and symbolic links from the archive.");
      entries.push({
        path: entry.filename,
        size: entry.uncompressedSize,
        read: async () => {
          const pieces = [];
          let bytes = 0;
          await entry.getData(
            new WritableStream({
              write(chunk) {
                bytes += chunk.length;
                if (bytes > entry.uncompressedSize || bytes > limits.each)
                  throw Error("Invalid ZIP entry size.");
                pieces.push(chunk.slice());
              },
            }),
            { checkSignature: true, useWebWorkers: false },
          );
          if (bytes !== entry.uncompressedSize)
            throw Error("ZIP entry was truncated.");
          return new Blob(pieces).arrayBuffer();
        },
      });
    }
  } catch (e) {
    await zip.close();
    throw Error("Cannot import ZIP. " + e.message);
  }
  return { entries, close: () => zip.close() };
}
export function githubUrl(url) {
  const match =
    /^https:\/\/github\.com\/([a-zA-Z0-9-]{1,39})\/([a-zA-Z0-9._-]{1,100})\/?$/.exec(
      url.trim(),
    );
  if (
    !match ||
    /^\.{1,2}$/.test(match[2].replace(/\.git$/, "")) ||
    !match[2].replace(/\.git$/, "")
  )
    throw Error(
      "Enter a repository root such as https://github.com/owner/repo. Select a branch separately.",
    );
  return match[1] + "/" + match[2].replace(/\.git$/, "");
}
async function readUrl(url, max) {
  let r;
  try {
    r = await fetch(url, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      signal: AbortSignal.timeout(25000),
    });
  } catch {
    throw Error(
      "GitHub could not be reached. Check connectivity or import the project ZIP.",
    );
  }
  if (!r.ok)
    throw Error(
      [403, 429].includes(r.status)
        ? "GitHub access or rate limit reached. Try a ZIP."
        : r.status === 404
          ? "Repository, revision or file unavailable. Use a ZIP for private repositories."
          : "GitHub returned " + r.status + ". Try a ZIP.",
    );
  const reader = r.body.getReader(),
    chunks = [];
  let n = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > max) {
      await reader.cancel();
      throw Error(
        "GitHub response exceeds the import budget. Use a smaller folder.",
      );
    }
    chunks.push(value);
  }
  return new Blob(chunks);
}
async function github(input) {
  const name = githubUrl(input.url);
  const ref = input.ref?.trim() || "HEAD";
  if (
    ref.length > 160 ||
    ref.split("/").some((p) => !p || p === "." || p === "..")
  )
    throw Error("Invalid Git reference.");
  const api = "https://api.github.com/repos/" + name;
  const get = async (path) =>
    JSON.parse(await (await readUrl(api + path, 8 * MiB)).text());
  const commit = await get("/commits/" + encodeURIComponent(ref));
  const sha = commit.sha;
  if (!/^[0-9a-f]{40}$/.test(sha))
    throw Error("GitHub did not return a commit.");
  const tree = await get("/git/trees/" + sha + "?recursive=1");
  if (tree.truncated)
    throw Error(
      "GitHub truncated this tree. Choose a subfolder from a local copy.",
    );
  const entries = tree.tree
    .filter((x) => x.type !== "tree")
    .map((x) => ({
      path: x.path,
      size: x.size,
      unsupported: x.type !== "blob" || x.mode === "120000",
      read: async () => {
        const path = x.path.split("/").map(encodeURIComponent).join("/");
        const data = await readUrl(
          "https://raw.githubusercontent.com/" + name + "/" + sha + "/" + path,
          limits.each,
        );
        if (data.size !== x.size)
          throw Error(
            "File size differs from the Git tree. Check Git LFS or use a ZIP.",
          );
        return data.arrayBuffer();
      },
    }));
  return { entries, name, sha };
}
export async function collect(input, progress = () => {}) {
  const remote = input.type === "github";
  const payload = remote
    ? await github(input)
    : input.type === "zip"
      ? await archive(input.file)
      : { entries: Array.from(input.files, local) };
  const { entries, sha } = payload;
  try {
    if (!entries.length || entries.length > limits.entries)
      throw Error("Select a nonempty project with up to 10,000 files.");
    const folder = entries[0].path.split("/")[0];
    const root =
      !remote && entries.every((x) => x.path.startsWith(folder + "/"))
        ? folder + "/"
        : "";
    const paths = new Set(),
      selected = [],
      skipped = {},
      files = new Map();
    let total = 0;
    function skip(reason) {
      skipped[reason] = (skipped[reason] || 0) + 1;
    }
    for (const e of entries) {
      const path = clean(e.path).slice(root.length);
      if (paths.has(path)) throw Error("Duplicate path in project. " + path);
      paths.add(path);
      if (e.unsupported || omit.test(path)) {
        skip("excluded");
        continue;
      }
      if (!source.test(path)) {
        skip("other formats");
        continue;
      }
      if (!Number.isSafeInteger(e.size) || e.size < 0 || e.size > limits.each) {
        skip("over 1 MiB");
        continue;
      }
      total += e.size;
      selected.push({ ...e, path });
    }
    const cap = remote ? limits.github : limits.files;
    if (selected.length > cap || total > limits.total)
      throw Error(
        "This project has " +
          selected.length +
          " supported files. Limit is " +
          cap +
          " and 16 MiB of source. " +
          (remote
            ? "Import a ZIP or select a local subfolder."
            : "Select a smaller source folder."),
      );
    if (!selected.length)
      throw Error(
        "No supported source, config or test files found. Select an extracted source folder or a project ZIP.",
      );
    selected.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    let next = 0,
      done = 0;
    async function worker() {
      while (next < selected.length) {
        const e = selected[next++];
        let bytes;
        try {
          bytes = await e.read();
        } catch (err) {
          throw Error(e.path + " — " + err.message);
        }
        if (bytes.byteLength !== e.size)
          throw Error("Input changed while reading " + e.path);
        try {
          const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
          if (text.includes("\0")) skip("binary");
          else files.set(e.path, text);
        } catch {
          skip("invalid UTF-8");
        }
        progress("Reading files", ++done, selected.length);
      }
    }
    await Promise.all(Array.from({ length: remote ? 6 : 1 }, worker));
    if (!files.size) throw Error("No readable source files found.");
    return {
      name:
        payload.name || root.slice(0, -1) || input.file?.name || "Local files",
      sha,
      files: new Map([...files].sort(([a], [b]) => (a < b ? -1 : 1))),
      paths,
      total,
      skipped,
      count: entries.length,
    };
  } finally {
    await payload.close?.();
  }
}
