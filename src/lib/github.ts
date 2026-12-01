import type { ExistingIssue, RepositoryFile } from "@/lib/types";

const API_ROOT = "https://api.github.com";
const MAX_FILE_BYTES = 100 * 1024;
const IGNORED_DIRECTORIES = new Set([
  "node_modules",
  "dist",
  "build",
  ".next",
]);
const IGNORED_FILES = new Set([
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "bun.lockb",
  "bun.lock",
  "composer.lock",
  "cargo.lock",
  "poetry.lock",
  "pipfile.lock",
  "gemfile.lock",
  "mix.lock",
  "go.sum",
]);
const BINARY_EXTENSIONS = new Set([
  ".7z", ".aac", ".apng", ".avif", ".bmp", ".class", ".dll", ".dylib",
  ".eot", ".exe", ".flac", ".gif", ".gz", ".heic", ".ico", ".jpeg",
  ".jpg", ".m4a", ".mkv", ".mov", ".mp3", ".mp4", ".mpeg", ".mpg",
  ".otf", ".pdf", ".png", ".psd", ".so", ".svg", ".tar", ".tif",
  ".tiff", ".ttf", ".wasm", ".webm", ".webp", ".woff", ".woff2", ".zip",
]);

interface GitHubTreeEntry {
  path: string;
  type: string;
  sha: string;
  size?: number;
}

interface GitHubTreeResponse {
  tree: GitHubTreeEntry[];
  truncated: boolean;
}

interface GitHubRepository {
  default_branch: string;
}

interface GitHubReference {
  object: { sha: string };
}

interface GitHubBlobResponse {
  encoding: string;
  content: string;
}

function githubHeaders(): HeadersInit {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    throw new Error("GITHUB_TOKEN is missing. Add it to .env.local and restart the app.");
  }
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

async function githubJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers: githubHeaders(), cache: "no-store" });
  if (!response.ok) {
    if (response.status === 404) {
      throw new Error("Repository not found or inaccessible. Check the URL and confirm your GitHub token can access it.");
    }
    const errorPayload = (await response.json().catch(() => ({}))) as {
      message?: string;
    };
    if (
      response.status === 429 ||
      response.headers.get("x-ratelimit-remaining") === "0" ||
      errorPayload.message?.toLowerCase().includes("rate limit")
    ) {
      const reset = response.headers.get("x-ratelimit-reset");
      const resetTime = reset
        ? new Date(Number(reset) * 1000).toLocaleTimeString()
        : "later";
      throw new Error(`GitHub API rate limit reached. Try again ${resetTime}.`);
    }
    if (response.status === 403) {
      throw new Error("GitHub denied access. Check that your token has permission to read this repository.");
    }
    throw new Error(`GitHub API request failed (${response.status} ${response.statusText}).`);
  }
  return (await response.json()) as T;
}

function shouldSkipFile(entry: GitHubTreeEntry): boolean {
  const lowerPath = entry.path.toLowerCase();
  const segments = lowerPath.split("/");
  const fileName = segments[segments.length - 1];
  const extension = fileName.includes(".")
    ? fileName.slice(fileName.lastIndexOf("."))
    : "";
  return (
    (entry.size ?? 0) > MAX_FILE_BYTES ||
    segments.some((segment) => IGNORED_DIRECTORIES.has(segment)) ||
    IGNORED_FILES.has(fileName) ||
    BINARY_EXTENSIONS.has(extension)
  );
}

export async function fetchRepositoryFiles(
  owner: string,
  repo: string,
): Promise<RepositoryFile[]> {
  const root = `${API_ROOT}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const repository = await githubJson<GitHubRepository>(root);
  const reference = await githubJson<GitHubReference>(
    `${root}/git/ref/heads/${repository.default_branch
      .split("/")
      .map(encodeURIComponent)
      .join("/")}`,
  );
  const tree = await githubJson<GitHubTreeResponse>(
    `${root}/git/trees/${reference.object.sha}?recursive=1`,
  );
  if (tree.truncated) {
    throw new Error("GitHub returned a truncated repository tree. This repository is too large to scan in one pass.");
  }

  const entries = tree.tree.filter(
    (entry) =>
      entry.type === "blob" &&
      entry.size !== undefined &&
      !shouldSkipFile(entry),
  );
  const files: RepositoryFile[] = [];
  let nextIndex = 0;
  const workers = Array.from({ length: Math.min(5, entries.length) }, async () => {
    while (nextIndex < entries.length) {
      const entry = entries[nextIndex++];
      const response = await githubJson<GitHubBlobResponse>(
        `${root}/git/blobs/${entry.sha}`,
      );
      if (response.encoding !== "base64") {
        continue;
      }
      const bytes = Buffer.from(response.content, "base64");
      if (bytes.length > MAX_FILE_BYTES || bytes.includes(0)) {
        continue;
      }
      try {
        const content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        files.push({ path: entry.path, content });
      } catch {
        // Invalid UTF-8 is treated as binary content and omitted.
      }
    }
  });
  await Promise.all(workers);
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

export async function fetchExistingIssues(
  owner: string,
  repo: string,
): Promise<ExistingIssue[]> {
  const issues: ExistingIssue[] = [];
  for (let page = 1; ; page += 1) {
    const batch = await githubJson<
      Array<ExistingIssue & { pull_request?: { url: string } }>
    >(
      `${API_ROOT}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues?state=all&per_page=100&page=${page}`,
    );
    issues.push(
      ...batch
        .filter((issue) => !issue.pull_request)
        .map(({ number, title, body, html_url }) => ({
          number,
          title,
          body: body ?? "",
          html_url,
        })),
    );
    if (batch.length < 100) {
      return issues;
    }
  }
}
