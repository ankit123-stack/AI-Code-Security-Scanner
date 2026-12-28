"use client";

import { useCallback, useEffect, useState } from "react";
import {
  generateFindingAiInsight,
  getFindingAiInsight,
} from "@/lib/api";
import { SeverityBadge, Spinner } from "./StatusBadge";

function DiffCodeBlock({ code, variant, title, headerAction }) {
  const isBefore = variant === "before";
  const lines = String(code || "").split(/\r?\n/);

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-xl border ${
        isBefore
          ? "border-rose-500/30 bg-rose-950/15"
          : "border-emerald-500/30 bg-emerald-950/15"
      }`}
    >
      <div
        className={`flex items-center justify-between gap-2 border-b px-3.5 py-2 ${
          isBefore
            ? "border-rose-500/25 bg-rose-950/40 text-rose-300"
            : "border-emerald-500/25 bg-emerald-950/40 text-emerald-300"
        }`}
      >
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span
            className={`inline-block h-2 w-2 rounded-full ${
              isBefore ? "bg-rose-400" : "bg-emerald-400"
            }`}
          />
          {title}
        </div>
        {headerAction}
      </div>

      <div className="max-h-80 overflow-auto font-mono text-xs leading-relaxed">
        {lines.map((line, index) => (
          <div
            key={index}
            className={`flex px-3 py-0.5 ${
              isBefore
                ? "bg-rose-500/[0.06] text-rose-100/95 hover:bg-rose-500/[0.12]"
                : "bg-emerald-500/[0.06] text-emerald-100/95 hover:bg-emerald-500/[0.12]"
            }`}
          >
            <span
              aria-hidden="true"
              className={`mr-3 select-none font-semibold ${
                isBefore ? "text-rose-400/80" : "text-emerald-400/80"
              }`}
            >
              {isBefore ? "-" : "+"}
            </span>
            <pre className="whitespace-pre">{line || " "}</pre>
          </div>
        ))}
      </div>
    </div>
  );
}

function DrawerSkeleton() {
  return (
    <div className="space-y-5 animate-pulse">
      <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-900/50 p-4">
        <div className="h-4 w-44 rounded bg-slate-800" />
        <div className="h-3.5 w-full rounded bg-slate-800/80" />
        <div className="h-3.5 w-11/12 rounded bg-slate-800/80" />
        <div className="h-3.5 w-3/4 rounded bg-slate-800/80" />
      </div>
      <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-900/50 p-4">
        <div className="h-4 w-32 rounded bg-slate-800" />
        <div className="h-3.5 w-5/6 rounded bg-slate-800/80" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-48 rounded-xl border border-slate-800 bg-slate-900/50" />
        <div className="h-48 rounded-xl border border-slate-800 bg-slate-900/50" />
      </div>
      <p className="text-center text-xs text-cyan-300/90">
        Analyzing vulnerable code and generating remediation guidance...
      </p>
    </div>
  );
}

export default function AiRemediationDrawer({
  finding,
  onClose,
  onInsightLoaded,
}) {
  const [insight, setInsight] = useState(finding?.ai_insight || null);
  const [loading, setLoading] = useState(Boolean(finding?.id && !finding?.ai_insight));
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [diffLayout, setDiffLayout] = useState("side-by-side");

  const findingId = finding?.id;
  const cachedOnFinding = finding?.ai_insight || null;

  const fetchOrGenerate = useCallback(
    async ({ force = false, checkGetFirst = true } = {}) => {
      if (!findingId) return;

      if (force) setRegenerating(true);
      else setLoading(true);
      setError(null);

      try {
        let result = null;

        if (!force && checkGetFirst) {
          try {
            result = await getFindingAiInsight(findingId);
          } catch (getErr) {
            // Only fall through to POST when the insight hasn't been generated yet (404).
            if (getErr?.status !== 404) {
              throw getErr;
            }
          }
        }

        if (!result) {
          result = await generateFindingAiInsight(findingId, { force });
        }

        setInsight(result);
        if (onInsightLoaded) {
          onInsightLoaded(findingId, result);
        }
      } catch (err) {
        setError(
          err?.message || "Failed to generate AI insight. Please try again."
        );
      } finally {
        setLoading(false);
        setRegenerating(false);
      }
    },
    [findingId, onInsightLoaded]
  );

  // Fetch cached insight or auto-generate when opening a finding without a cached LEFT JOIN insight.
  useEffect(() => {
    if (!findingId || cachedOnFinding) return undefined;
    let active = true;

    getFindingAiInsight(findingId)
      .catch((getErr) => {
        if (getErr?.status === 404) {
          return generateFindingAiInsight(findingId, { force: false });
        }
        throw getErr;
      })
      .then((result) => {
        if (!active) return;
        setInsight(result);
        if (onInsightLoaded) {
          onInsightLoaded(findingId, result);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err?.message || "Failed to generate AI insight. Please try again."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [findingId, cachedOnFinding, onInsightLoaded]);

  // Close on Escape key & prevent background scroll.
  useEffect(() => {
    if (!finding) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [finding, onClose]);

  const handleCopyFixedCode = async () => {
    if (!insight?.fixed_code) return;
    try {
      await navigator.clipboard.writeText(insight.fixed_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement("textarea");
      textarea.value = insight.fixed_code;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (!finding) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-drawer-title"
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm transition-opacity"
      />

      {/* Drawer Panel */}
      <aside className="relative z-10 flex h-full w-full max-w-3xl flex-col border-l border-slate-800 bg-[#090e1a] shadow-2xl shadow-black/60">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800/90 bg-[#0d1424]/90 px-6 py-5">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <SeverityBadge severity={finding.severity} />
              <span className="inline-flex items-center gap-1 rounded-md border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[11px] font-medium text-violet-300">
                <svg
                  className="h-3 w-3"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3z" />
                </svg>
                AI Explain &amp; Fix
              </span>
              <span className="truncate font-mono text-[11px] text-slate-400">
                {finding.rule_id}
              </span>
            </div>

            <h2
              id="ai-drawer-title"
              className="text-lg font-semibold leading-snug text-slate-100"
            >
              {finding.title}
            </h2>

            <p className="font-mono text-xs text-cyan-300/90">
              {finding.file_path}
              {finding.line_number ? `:${finding.line_number}` : ""}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="shrink-0 rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-400 transition hover:border-slate-600 hover:text-slate-100"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Mandatory AI Disclaimer Banner */}
          <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-950/25 px-4 py-3 text-xs text-amber-200">
            <svg
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
            <p className="leading-relaxed font-medium">
              AI-generated explanation and fix — review carefully before applying to production code.
            </p>
          </div>

          {finding.description && (
            <div className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Semgrep Finding Summary
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                {finding.description}
              </p>
            </div>
          )}

          {loading ? (
            <DrawerSkeleton />
          ) : error ? (
            <div className="rounded-xl border border-rose-500/30 bg-rose-950/25 p-5 text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-rose-500/40 bg-rose-500/15 text-rose-400">
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
              </div>
              <p className="text-sm font-semibold text-rose-200">
                AI unavailable — Retry
              </p>
              <p className="mt-1 text-xs text-rose-200/80">{error}</p>
              <button
                type="button"
                onClick={() => fetchOrGenerate({ force: false, checkGetFirst: false })}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-rose-500/20 px-4 py-2 text-xs font-semibold text-rose-100 ring-1 ring-rose-500/40 transition hover:bg-rose-500/30"
              >
                <svg
                  className="h-3.5 w-3.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                  <path d="M3 3v5h5" />
                  <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                  <path d="M16 16h5v5" />
                </svg>
                AI unavailable — Retry
              </button>
            </div>
          ) : insight ? (
            <div className="space-y-5">
              {/* Plain-Language Explanation */}
              <section className="rounded-xl border border-slate-800 bg-[#0d1424]/90 p-5">
                <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">
                  Explanation &amp; Exploit Scenario
                </h3>
                <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-slate-200">
                  {insight.explanation}
                </p>
              </section>

              {/* Potential Impact */}
              {insight.impact && (
                <section className="rounded-xl border border-rose-500/30 border-l-4 border-l-rose-500 bg-rose-950/20 p-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-rose-300">
                    Potential Impact
                  </h3>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-rose-100/95">
                    {insight.impact}
                  </p>
                </section>
              )}

              {/* Before / After Code Diff */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Before / After Code Diff
                  </h3>

                  <div className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setDiffLayout("side-by-side")}
                      className={`rounded-md px-2.5 py-1 font-medium transition ${
                        diffLayout === "side-by-side"
                          ? "bg-slate-700 text-slate-100"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      Side by Side
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiffLayout("stacked")}
                      className={`rounded-md px-2.5 py-1 font-medium transition ${
                        diffLayout === "stacked"
                          ? "bg-slate-700 text-slate-100"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      Stacked
                    </button>
                  </div>
                </div>

                <div
                  className={`grid gap-4 ${
                    diffLayout === "side-by-side" ? "lg:grid-cols-2" : "grid-cols-1"
                  }`}
                >
                  <DiffCodeBlock
                    variant="before"
                    title="Before (Vulnerable)"
                    code={
                      finding.code_snippet || "No source snippet recorded for this finding."
                    }
                  />

                  <DiffCodeBlock
                    variant="after"
                    title="After (Recommended Fix)"
                    code={
                      insight.fixed_code || "No automated code replacement returned."
                    }
                    headerAction={
                      insight.fixed_code ? (
                        <button
                          type="button"
                          onClick={handleCopyFixedCode}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-200 transition hover:bg-emerald-500/25"
                        >
                          {copied ? (
                            <>
                              <svg
                                className="h-3 w-3"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                              Copied!
                            </>
                          ) : (
                            <>
                              <svg
                                className="h-3 w-3"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                              </svg>
                              Copy Fixed Code
                            </>
                          )}
                        </button>
                      ) : null
                    }
                  />
                </div>
              </section>

              {/* Fix Rationale */}
              {insight.fix_rationale && (
                <section className="rounded-xl border border-emerald-500/25 bg-[#0d1424]/90 p-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                    Fix Rationale
                  </h3>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-300">
                    {insight.fix_rationale}
                  </p>
                </section>
              )}
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-800/90 bg-[#0d1424]/90 px-6 py-3.5">
          <span className="text-[11px] text-slate-500">
            Press <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">Esc</kbd> to close
          </span>

          <div className="flex items-center gap-2">
            {insight && (
              <button
                type="button"
                onClick={() => fetchOrGenerate({ force: true, checkGetFirst: false })}
                disabled={loading || regenerating}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-50"
              >
                {regenerating && <Spinner className="h-3.5 w-3.5 text-violet-400" />}
                Regenerate
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-slate-800 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
            >
              Close
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
