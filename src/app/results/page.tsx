"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import type { Finding, ScanProgress, Severity } from "@/lib/types";

const STORAGE_KEY = "issue-finder-scan";

interface ScanResult {
  findings: Finding[];
  repo: string;
  scannedFiles: number;
  warnings?: string[];
}

const severityStyles: Record<Severity, string> = {
  critical: "bg-[#fbe6e3] text-[#a7372b]",
  high: "bg-[#fcebdc] text-[#99521c]",
  medium: "bg-[#fff3d8] text-[#8b691f]",
  low: "bg-[#eaf0f8] text-[#4c6789]",
  info: "bg-[#edf0ef] text-[#5e6d65]",
};

let cachedStorageValue: string | null | undefined;
let cachedScanResult: ScanResult | null = null;

function subscribeToStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getStoredResult(): ScanResult | null {
  const stored = sessionStorage.getItem(STORAGE_KEY);
  if (stored === cachedStorageValue) return cachedScanResult;
  cachedStorageValue = stored;
  try {
    const parsed: unknown = stored ? JSON.parse(stored) : null;
    cachedScanResult = isScanResult(parsed) ? parsed : null;
  } catch {
    cachedScanResult = null;
  }
  return cachedScanResult;
}

function getServerResult(): null {
  return null;
}

function isScanResult(value: unknown): value is ScanProgress & ScanResult {
  if (typeof value !== "object" || value === null) return false;
  const result = value as Partial<ScanResult>;
  return (
    Array.isArray(result.findings) &&
    typeof result.repo === "string" &&
    typeof result.scannedFiles === "number"
  );
}

export default function ResultsPage() {
  const result = useSyncExternalStore(
    subscribeToStorage,
    getStoredResult,
    getServerResult,
  );
  const [showDuplicates, setShowDuplicates] = useState(false);

  const visibleFindings = useMemo(
    () =>
      (result?.findings ?? []).filter(
        (finding) => showDuplicates || finding.status !== "duplicate",
      ),
    [result, showDuplicates],
  );

  if (!result) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f7f8f5] px-6 text-[#172820]">
        <div className="max-w-md text-center">
          <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#e8efe5] text-xl text-[#45634d]">⌁</div>
          <h1 className="mt-5 text-2xl font-semibold tracking-tight">No scan results yet</h1>
          <p className="mt-2 text-sm leading-6 text-[#718078]">Run a repository scan to see potential issues and existing matches here.</p>
          <Link href="/" className="mt-6 inline-flex rounded-xl bg-[#183d2e] px-5 py-3 text-sm font-semibold text-white hover:bg-[#24533f]">Go to scanner</Link>
        </div>
      </main>
    );
  }

  const duplicateCount = result.findings.filter(
    (finding) => finding.status === "duplicate",
  ).length;
  const newCount = result.findings.filter(
    (finding) => finding.status === "new",
  ).length;
  const uncheckedCount = result.findings.filter(
    (finding) => finding.status === "unchecked",
  ).length;

  return (
    <main className="min-h-screen bg-[#f7f8f5] text-[#172820]">
      <header className="border-b border-[#e7ebe4] bg-white/70">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5 sm:px-10">
          <Link href="/" className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-[#183d2e] text-white">⌁</span>
            <span className="text-[16px] font-semibold tracking-tight">Issue Finder</span>
          </Link>
          <Link href="/" className="text-sm font-semibold text-[#526b59] hover:text-[#183d2e]">New scan <span aria-hidden="true">→</span></Link>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-6 py-10 sm:px-10 sm:py-14">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#829087]">Scan results</p>
            <h1 className="mt-2 break-all text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">{result.repo}</h1>
            <p className="mt-3 text-sm text-[#718078]">Reviewed {result.scannedFiles} source files against existing GitHub issues.</p>
          </div>
          <a
            href={`https://github.com/${result.repo}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex w-fit items-center gap-2 rounded-xl border border-[#dce4dc] bg-white px-4 py-2.5 text-sm font-semibold text-[#405a48] hover:border-[#9cad9d]"
          >
            View repository <span aria-hidden="true">↗</span>
          </a>
        </div>

        <div className="mt-8 grid gap-3 sm:grid-cols-4">
          {[
            { label: "Findings", value: result.findings.length, color: "text-[#183d2e]" },
            { label: "New issues", value: newCount, color: "text-[#9a6a23]" },
            { label: "Duplicates", value: duplicateCount, color: "text-[#64829a]" },
            { label: "Unchecked", value: uncheckedCount, color: "text-[#9b5b28]" },
          ].map((item) => (
            <div key={item.label} className="rounded-2xl border border-[#e2e8e0] bg-white p-5">
              <p className="text-sm text-[#7b887e]">{item.label}</p>
              <p className={`mt-2 text-3xl font-semibold tracking-tight ${item.color}`}>{item.value}</p>
            </div>
          ))}
        </div>

        {result.warnings && result.warnings.length > 0 && (
          <div role="status" className="mt-5 rounded-xl border border-[#f1d8a8] bg-[#fff9e9] px-4 py-3 text-sm text-[#795b25]">
            <p className="font-semibold">Some findings could not be checked against existing issues.</p>
            <ul className="mt-1 list-inside list-disc text-xs leading-5">
              {result.warnings.map((warning) => <li key={warning}>{warning}</li>)}
            </ul>
          </div>
        )}

        <section className="mt-8 overflow-hidden rounded-2xl border border-[#e2e8e0] bg-white">
          <div className="flex flex-col gap-4 border-b border-[#edf0eb] px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h2 className="font-semibold">Potential issues</h2>
              <p className="mt-1 text-xs text-[#87938a]">{visibleFindings.length} shown · duplicates hidden by default</p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-[#596a60]">
              <input
                type="checkbox"
                checked={showDuplicates}
                onChange={(event) => setShowDuplicates(event.target.checked)}
                className="size-4 accent-[#315d42]"
              />
              Show duplicates
            </label>
          </div>
          {visibleFindings.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <span className="mx-auto grid size-11 place-items-center rounded-full bg-[#edf5e6] text-lg text-[#547644]">✓</span>
              <h3 className="mt-4 font-semibold">No findings to show</h3>
              <p className="mt-1 text-sm text-[#829087]">
                {result.findings.length > 0
                  ? "All findings matched existing issues. Turn on “Show duplicates” to review them."
                  : "The scan did not identify actionable issues in the supported source files."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <thead>
                  <tr className="bg-[#fafbf9] text-[11px] font-semibold uppercase tracking-[0.1em] text-[#8a968d]">
                    <th className="px-6 py-3.5">Finding</th>
                    <th className="px-4 py-3.5">Severity</th>
                    <th className="px-4 py-3.5">File</th>
                    <th className="px-4 py-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf0eb]">
                  {visibleFindings.map((finding, index) => (
                    <tr key={`${finding.file}-${finding.lines}-${index}`} className="align-top hover:bg-[#fcfdfb]">
                      <td className="max-w-[450px] px-6 py-5">
                        <details className="group">
                          <summary className="cursor-pointer list-none">
                            <span className="flex items-center gap-2 font-semibold text-[#263a2e]">
                              <span className="text-[#98a49a] transition group-open:rotate-90" aria-hidden="true">›</span>
                              {finding.title}
                            </span>
                            <span className="ml-5 mt-1.5 block text-xs text-[#89958c]">Lines {finding.lines}</span>
                          </summary>
                          <div className="ml-5 mt-3 space-y-3 text-sm leading-6 text-[#637168]">
                            <p>{finding.description}</p>
                            <p><strong className="text-[#405a48]">Suggested fix:</strong> {finding.suggested_fix}</p>
                          </div>
                        </details>
                      </td>
                      <td className="whitespace-nowrap px-4 py-5">
                        <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ${severityStyles[finding.severity] ?? severityStyles.info}`}>{finding.severity}</span>
                      </td>
                      <td className="max-w-[250px] px-4 py-5">
                        <code className="break-all font-mono text-xs text-[#586b5e]">{finding.file}</code>
                      </td>
                      <td className="whitespace-nowrap px-4 py-5">
                        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${finding.status === "duplicate" ? "text-[#64829a]" : finding.status === "related" ? "text-[#967226]" : finding.status === "unchecked" ? "text-[#9b5b28]" : "text-[#54805e]"}`}>
                          <span className={`size-1.5 rounded-full ${finding.status === "duplicate" ? "bg-[#7e9bad]" : finding.status === "related" ? "bg-[#c6a14c]" : finding.status === "unchecked" ? "bg-[#c6813a]" : "bg-[#70a47a]"}`} />
                          {finding.status ?? "new"}
                        </span>
                        {finding.issue_number && (
                          <a
                            href={`https://github.com/${result.repo}/issues/${finding.issue_number}`}
                            target="_blank"
                            rel="noreferrer"
                            className="ml-2 text-xs text-[#718078] underline decoration-[#cad3ca] underline-offset-2"
                          >
                            #{finding.issue_number}
                          </a>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <p className="mt-5 text-center text-xs text-[#98a39a]">AI-generated findings should be reviewed before making code changes.</p>
      </div>
    </main>
  );
}
