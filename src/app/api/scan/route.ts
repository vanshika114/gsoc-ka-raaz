import { NextRequest } from "next/server";
import { chunkFilesByDirectory } from "@/lib/chunker";
import { deduplicateFindings } from "@/lib/dedupe";
import { fetchExistingIssues, fetchRepositoryFiles } from "@/lib/github";
import { scanChunk } from "@/lib/gemini";
import type { Finding, ScanProgress } from "@/lib/types";

export const maxDuration = 300;

function parseRepositoryUrl(value: unknown): { owner: string; repo: string } {
  if (typeof value !== "string") {
    throw new Error("Enter a GitHub repository URL.");
  }
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error("Enter a valid GitHub repository URL, such as https://github.com/owner/repo.");
  }
  if (url.protocol !== "https:" || url.hostname.toLowerCase() !== "github.com") {
    throw new Error("Repository URL must use https://github.com/owner/repo.");
  }
  const segments = url.pathname.split("/").filter(Boolean);
  if (segments.length !== 2) {
    throw new Error("Enter a repository URL in the format https://github.com/owner/repo.");
  }
  const owner = decodeURIComponent(segments[0]);
  const repo = decodeURIComponent(segments[1]).replace(/\.git$/i, "");
  if (!/^[\w.-]+$/.test(owner) || !/^[\w.-]+$/.test(repo)) {
    throw new Error("The repository URL contains an invalid owner or repository name.");
  }
  return { owner, repo };
}

function event(controller: ReadableStreamDefaultController<Uint8Array>, data: ScanProgress) {
  controller.enqueue(
    new TextEncoder().encode(`data: ${JSON.stringify(data)}\n\n`),
  );
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const repoUrl = (body as { repoUrl?: unknown } | null)?.repoUrl;
  let repository: { owner: string; repo: string };
  try {
    repository = parseRepositoryUrl(repoUrl);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Invalid repository URL." },
      { status: 400 },
    );
  }

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      void (async () => {
        try {
          const reportGeminiRetry = (seconds: number) => {
            const delay = Number.isInteger(seconds) ? seconds : seconds.toFixed(1);
            event(controller, {
              type: "progress",
              message: `Rate limited, retrying in ${delay}s...`,
            });
          };
          event(controller, { type: "progress", message: "Fetching repository files…" });
          const files = await fetchRepositoryFiles(repository.owner, repository.repo);
          if (files.length === 0) {
            throw new Error("No scannable text files found. The repository may contain only excluded or binary files.");
          }

          event(controller, { type: "progress", message: "Fetching existing issues…" });
          const issues = await fetchExistingIssues(repository.owner, repository.repo);
          const chunks = chunkFilesByDirectory(files);
          const findings: Finding[] = [];
          for (let index = 0; index < chunks.length; index += 1) {
            event(controller, {
              type: "progress",
              message: `Scanning chunk ${index + 1}/${chunks.length} · ${chunks[index].directory}`,
            });
            findings.push(...(await scanChunk(chunks[index], reportGeminiRetry)));
          }

          event(controller, { type: "progress", message: "Deduplicating findings…" });
          const dedupeResult = await deduplicateFindings(
            findings,
            issues,
            reportGeminiRetry,
          );
          event(controller, {
            type: "complete",
            findings: dedupeResult.findings,
            repo: `${repository.owner}/${repository.repo}`,
            scannedFiles: files.length,
            warnings: dedupeResult.warnings,
          });
        } catch (error) {
          event(controller, {
            type: "error",
            message: error instanceof Error ? error.message : "The scan failed unexpectedly.",
          });
        } finally {
          controller.close();
        }
      })();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
