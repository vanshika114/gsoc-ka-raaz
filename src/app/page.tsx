"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ScanProgress } from "@/lib/types";

const STORAGE_KEY = "issue-finder-scan";

export default function Home() {
  const router = useRouter();
  const [repoUrl, setRepoUrl] = useState("");
  const [progress, setProgress] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [scanning, setScanning] = useState(false);

  async function scanRepository(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setProgress([]);
    setScanning(true);
    try {
      const response = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoUrl }),
      });
      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? "Unable to start the repository scan.");
      }
      if (!response.body) {
        throw new Error("The server did not start a progress stream.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";
        for (const rawEvent of events) {
          const dataLine = rawEvent
            .split("\n")
            .find((line) => line.startsWith("data: "));
          if (!dataLine) continue;
          const update = JSON.parse(dataLine.slice(6)) as ScanProgress;
          if (update.type === "progress" && update.message) {
            setProgress((current) => [...current.slice(-3), update.message!]);
          } else if (update.type === "error") {
            throw new Error(update.message ?? "The scan failed.");
          } else if (update.type === "complete") {
            sessionStorage.setItem(STORAGE_KEY, JSON.stringify(update));
            router.push("/results");
            return;
          }
        }
        if (done) break;
      }
      throw new Error("The scan ended before returning results.");
    } catch (scanError) {
      setError(scanError instanceof Error ? scanError.message : "The scan failed.");
    } finally {
      setScanning(false);
    }
  }

  return (
    <main className="min-h-screen overflow-hidden bg-[#f7f8f5] text-[#172820]">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-6 py-6 sm:px-10">
        <Link href="/" className="flex items-center gap-3" aria-label="Issue Finder home">
          <span className="grid size-10 place-items-center rounded-xl bg-[#183d2e] text-white">
            <svg viewBox="0 0 24 24" fill="none" className="size-5" aria-hidden="true">
              <path d="M7 4h10v16H7zM10 8h4m-4 4h4m-4 4h2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
              <path d="m16 16 2 2 4-5" stroke="#bce66c" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="text-[17px] font-semibold tracking-tight">Issue Finder</span>
        </Link>
        <span className="hidden items-center gap-2 rounded-full border border-[#dce4dc] bg-white/70 px-3 py-1.5 text-xs font-medium text-[#52645a] sm:inline-flex">
          <span className="size-1.5 rounded-full bg-[#66a477]" />
          AI-powered code review
        </span>
      </header>

      <section className="relative mx-auto flex max-w-7xl flex-col px-6 pb-20 pt-14 sm:px-10 sm:pt-24 lg:flex-row lg:items-center lg:gap-16 lg:pb-32">
        <div className="absolute -right-36 -top-20 -z-0 size-[460px] rounded-full bg-[#e6efdc] blur-3xl" />
        <div className="relative z-10 max-w-2xl flex-1">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#dce7d8] bg-white/80 px-3.5 py-2 text-xs font-semibold tracking-wide text-[#466753]">
            <span className="text-[#82a95e]">✳</span> FIND ISSUES BEFORE THEY SHIP
          </div>
          <h1 className="max-w-2xl text-5xl font-semibold leading-[1.06] tracking-[-0.055em] sm:text-6xl lg:text-[70px]">
            A clearer view
            <br />
            of your code.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-[#66746b] sm:text-lg sm:leading-8">
            Scan a GitHub repository for potential bugs, security gaps, and
            code-quality issues — then see what’s already been reported.
          </p>

          <form onSubmit={scanRepository} className="mt-10 max-w-2xl">
            <label htmlFor="repository" className="mb-2.5 block text-sm font-semibold">
              GitHub repository
            </label>
            <div className="flex flex-col gap-2 rounded-2xl border border-[#dfe5dd] bg-white p-2 shadow-[0_14px_45px_-30px_rgba(27,56,39,0.28)] focus-within:border-[#8aa88f] focus-within:ring-4 focus-within:ring-[#8aa88f]/10 sm:flex-row">
              <div className="flex min-w-0 flex-1 items-center gap-3 px-3">
                <svg className="size-5 shrink-0 text-[#86948a]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 .9a11.1 11.1 0 0 0-3.51 21.63c.56.1.76-.24.76-.54v-2.1c-3.1.67-3.76-1.32-3.76-1.32-.5-1.29-1.24-1.63-1.24-1.63-1.01-.69.08-.68.08-.68 1.12.08 1.72 1.15 1.72 1.15 1 .1.76 2.48 3.42 1.76.1-.73.39-1.23.7-1.51-2.48-.28-5.09-1.24-5.09-5.52 0-1.22.44-2.22 1.15-3-.12-.28-.5-1.42.11-2.96 0 0 .94-.3 3.05 1.15a10.6 10.6 0 0 1 5.55 0c2.11-1.45 3.05-1.15 3.05-1.15.61 1.54.23 2.68.11 2.96.72.78 1.15 1.78 1.15 3 0 4.29-2.61 5.24-5.1 5.51.4.35.75 1.02.75 2.07v3.07c0 .3.2.65.77.54A11.1 11.1 0 0 0 12 .9Z" />
                </svg>
                <input
                  id="repository"
                  type="url"
                  required
                  value={repoUrl}
                  onChange={(event) => setRepoUrl(event.target.value)}
                  placeholder="https://github.com/owner/repository"
                  className="h-12 w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-[#a3ada5]"
                  disabled={scanning}
                />
              </div>
              <button
                type="submit"
                disabled={scanning}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#183d2e] px-6 text-sm font-semibold text-white transition hover:bg-[#24533f] disabled:cursor-wait disabled:opacity-70"
              >
                {scanning ? "Scanning" : "Scan repository"}
                {scanning ? (
                  <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                ) : (
                  <span aria-hidden="true">→</span>
                )}
              </button>
            </div>
            <p className="mt-3 text-xs leading-5 text-[#7b887e]">
              Public and private repositories are supported. Private access uses
              your server-side GitHub token.
            </p>
          </form>

          {error && (
            <div role="alert" className="mt-5 rounded-xl border border-[#f0c8bf] bg-[#fff6f3] px-4 py-3 text-sm text-[#9b3c2b]">
              {error}
            </div>
          )}
          {scanning && (
            <div aria-live="polite" className="mt-6 space-y-2 text-sm text-[#52645a]">
              {progress.map((message, index) => (
                <p key={`${message}-${index}`} className="flex items-center gap-2">
                  <span className="size-1.5 rounded-full bg-[#7caa70]" />
                  {message}
                </p>
              ))}
            </div>
          )}
        </div>

        <aside className="relative z-10 mt-16 w-full max-w-md self-center lg:mt-0 lg:max-w-[390px] lg:flex-1">
          <div className="rounded-[26px] border border-[#e1e7df] bg-white p-5 shadow-[0_28px_90px_-54px_rgba(25,57,38,0.38)] sm:p-6">
            <div className="flex items-start justify-between border-b border-[#edf0eb] pb-5">
              <div>
                <p className="text-xs font-medium text-[#829087]">REPOSITORY HEALTH</p>
                <p className="mt-2 text-lg font-semibold">One scan. More clarity.</p>
              </div>
              <span className="rounded-lg bg-[#edf5e6] px-2.5 py-1.5 text-[11px] font-semibold text-[#547644]">PREVIEW</span>
            </div>
            <div className="space-y-3 py-5">
              {[
                { label: "Potential bug", sub: "Trace issues to the source file", color: "bg-[#f6e8cd]", dot: "bg-[#c58d39]" },
                { label: "Security concern", sub: "Highlight risky code paths", color: "bg-[#f7e2dc]", dot: "bg-[#bd6953]" },
                { label: "Existing issue match", sub: "Compare against reported issues", color: "bg-[#e6edf2]", dot: "bg-[#64829a]" },
              ].map((item) => (
                <div key={item.label} className="flex items-center gap-3 rounded-xl border border-[#edf0eb] p-3.5">
                  <span className={`grid size-9 place-items-center rounded-lg ${item.color}`}>
                    <span className={`size-2 rounded-full ${item.dot}`} />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">{item.label}</span>
                    <span className="mt-0.5 block text-xs text-[#8a968d]">{item.sub}</span>
                  </span>
                  <span className="ml-auto text-[#a6b0a7]" aria-hidden="true">↗</span>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-3 rounded-xl bg-[#f6f8f4] p-3.5">
              <span className="grid size-8 place-items-center rounded-full bg-white text-[#4c7854] shadow-sm">✓</span>
              <p className="text-xs leading-5 text-[#65746a]">
                Findings are checked against open and closed repository issues.
              </p>
            </div>
          </div>
          <p className="mt-4 text-center text-xs text-[#9aa49b]">Your source code is analyzed on the server and not stored.</p>
        </aside>
      </section>

      <footer className="mx-auto flex max-w-7xl flex-col gap-2 border-t border-[#e7ebe4] px-6 py-5 text-xs text-[#8b978d] sm:flex-row sm:items-center sm:justify-between sm:px-10">
        <span>Issue Finder · Thoughtful code review, at a glance.</span>
        <span>Built for maintainers and teams.</span>
      </footer>
    </main>
  );
}
