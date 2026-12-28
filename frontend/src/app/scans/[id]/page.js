"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import AiRemediationDrawer from "@/components/AiRemediationDrawer";
import {
  ErrorBanner,
  ScanStatusBadge,
  SeverityBadge,
  Spinner,
} from "@/components/StatusBadge";
import {
  getScanById,
  getScanFindings,
  updateFindingStatus,
} from "@/lib/api";
import { formatDateTime } from "@/lib/format";

const SEVERITY_OPTIONS = ["All", "Error", "Warning", "Info"];
const STATUS_OPTIONS = ["All", "Open", "Resolved", "Ignored"];
const FINDING_STATUS_VALUES = ["Open", "Resolved", "Ignored"];

const STATUS_SELECT_STYLES = {
  Open: "border-rose-500/35 bg-rose-500/10 text-rose-200 focus:border-rose-400",
  Resolved:
    "border-emerald-500/35 bg-emerald-500/10 text-emerald-200 focus:border-emerald-400",
  Ignored:
    "border-slate-600/60 bg-slate-800/80 text-slate-300 focus:border-slate-400",
};

function ScanPageSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-32 rounded-2xl border border-slate-800/80 bg-[#0d1424]/70" />
      <div className="h-16 rounded-2xl border border-slate-800/80 bg-[#0d1424]/70" />
      <div className="h-80 rounded-2xl border border-slate-800/80 bg-[#0d1424]/70" />
    </div>
  );
}

function ScanFindingsContent() {
  const params = useParams();
  const scanId = params?.id;

  const [scan, setScan] = useState(null);
  const [findings, setFindings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const [severityFilter, setSeverityFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");

  const [updatingIds, setUpdatingIds] = useState(() => new Set());
  const [selectedFinding, setSelectedFinding] = useState(null);

  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message, variant = "success") => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ message, variant });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Initial load of scan metadata and findings.
  useEffect(() => {
    if (!scanId) return undefined;
    let active = true;

    Promise.all([getScanById(scanId), getScanFindings(scanId)])
      .then(([scanData, findingsData]) => {
        if (!active) return;
        setScan(scanData);
        setFindings(Array.isArray(findingsData) ? findingsData : []);
      })
      .catch((err) => {
        if (active) {
          setError(err?.message || "Failed to load scan findings.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [scanId]);

  // Keep polling gently if the user lands on a Pending/Running scan directly.
  const isScanActive =
    scan?.status === "Pending" || scan?.status === "Running";

  useEffect(() => {
    if (!scanId || !isScanActive) return undefined;

    const interval = setInterval(async () => {
      try {
        const [scanData, findingsData] = await Promise.all([
          getScanById(scanId),
          getScanFindings(scanId),
        ]);
        setScan(scanData);
        setFindings(Array.isArray(findingsData) ? findingsData : []);
      } catch {
        // Ignore transient poll errors; user can manually refresh.
      }
    }, 2500);

    return () => clearInterval(interval);
  }, [scanId, isScanActive]);

  const handleRefresh = useCallback(async () => {
    if (!scanId) return;
    setRefreshing(true);
    setError(null);
    try {
      const [scanData, findingsData] = await Promise.all([
        getScanById(scanId),
        getScanFindings(scanId),
      ]);
      setScan(scanData);
      setFindings(Array.isArray(findingsData) ? findingsData : []);
    } catch (err) {
      setError(err?.message || "Failed to refresh scan data.");
    } finally {
      setRefreshing(false);
    }
  }, [scanId]);

  const handleStatusChange = async (finding, nextStatus) => {
    const previousStatus = finding.status;
    if (nextStatus === previousStatus) return;

    // Optimistic UI update
    setFindings((prev) =>
      prev.map((item) =>
        item.id === finding.id ? { ...item, status: nextStatus } : item
      )
    );
    setSelectedFinding((prev) =>
      prev?.id === finding.id ? { ...prev, status: nextStatus } : prev
    );
    setUpdatingIds((prev) => {
      const copy = new Set(prev);
      copy.add(finding.id);
      return copy;
    });

    try {
      const updated = await updateFindingStatus(finding.id, nextStatus);
      setFindings((prev) =>
        prev.map((item) =>
          item.id === finding.id
            ? { ...item, status: updated?.status || nextStatus }
            : item
        )
      );
      showToast(`Finding #${finding.id} marked as ${nextStatus}.`, "success");
    } catch (err) {
      // Rollback on failure
      setFindings((prev) =>
        prev.map((item) =>
          item.id === finding.id ? { ...item, status: previousStatus } : item
        )
      );
      setSelectedFinding((prev) =>
        prev?.id === finding.id ? { ...prev, status: previousStatus } : prev
      );
      showToast(
        err?.message || "Failed to update finding status. Reverted.",
        "error"
      );
    } finally {
      setUpdatingIds((prev) => {
        const copy = new Set(prev);
        copy.delete(finding.id);
        return copy;
      });
    }
  };

  const handleInsightLoaded = useCallback((findingId, insight) => {
    setFindings((prev) =>
      prev.map((item) =>
        item.id === findingId ? { ...item, ai_insight: insight } : item
      )
    );
    setSelectedFinding((prev) =>
      prev?.id === findingId ? { ...prev, ai_insight: insight } : prev
    );
  }, []);

  const counts = useMemo(() => {
    const summary = {
      Error: 0,
      Warning: 0,
      Info: 0,
      Open: 0,
      Resolved: 0,
      Ignored: 0,
    };
    for (const f of findings) {
      if (Object.hasOwn(summary, f.severity)) summary[f.severity] += 1;
      if (Object.hasOwn(summary, f.status)) summary[f.status] += 1;
    }
    return summary;
  }, [findings]);

  const filteredFindings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return findings.filter((f) => {
      if (severityFilter !== "All" && f.severity !== severityFilter) {
        return false;
      }
      if (statusFilter !== "All" && f.status !== statusFilter) {
        return false;
      }
      if (q) {
        const hay = `${f.file_path || ""} ${f.title || ""} ${f.rule_id || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [findings, severityFilter, statusFilter, searchQuery]);

  const hasActiveFilters =
    severityFilter !== "All" ||
    statusFilter !== "All" ||
    searchQuery.trim().length > 0;

  return (
    <div className="space-y-6">
      {/* Floating Toast Feedback */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-2xl shadow-black/50 backdrop-blur-md ${
            toast.variant === "error"
              ? "border-rose-500/40 bg-rose-950/90 text-rose-200"
              : "border-emerald-500/40 bg-emerald-950/90 text-emerald-200"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              toast.variant === "error" ? "bg-rose-400" : "bg-emerald-400"
            }`}
          />
          {toast.message}
        </div>
      )}

      {/* Breadcrumbs */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
        <Link href="/" className="hover:text-emerald-300">
          Dashboard
        </Link>
        <span>/</span>
        {scan?.project_id ? (
          <>
            <Link href="/projects" className="hover:text-emerald-300">
              Projects
            </Link>
            <span>/</span>
            <Link
              href={`/projects/${scan.project_id}`}
              className="hover:text-emerald-300"
            >
              {scan.project_name || `Project #${scan.project_id}`}
            </Link>
            <span>/</span>
          </>
        ) : null}
        <span className="font-mono text-slate-300">Scan #{scanId}</span>
      </div>

      {error && (
        <ErrorBanner
          title="Could not load scan findings"
          message={error}
          onRetry={handleRefresh}
        />
      )}

      {loading ? (
        <ScanPageSkeleton />
      ) : scan ? (
        <>
          {/* Scan Header Card */}
          <section className="rounded-2xl border border-slate-800/90 bg-[#0d1424]/90 p-6 shadow-lg shadow-black/20">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="font-mono text-2xl font-bold tracking-tight text-slate-100">
                    Scan #{scan.id}
                  </h1>
                  <ScanStatusBadge status={scan.status} />
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                  {scan.project_name && (
                    <span>
                      Project:{" "}
                      <Link
                        href={`/projects/${scan.project_id}`}
                        className="font-medium text-emerald-400 hover:text-emerald-300"
                      >
                        {scan.project_name}
                      </Link>
                    </span>
                  )}
                  <span className="font-mono">
                    Started: {formatDateTime(scan.created_at)}
                  </span>
                  {scan.completed_at && (
                    <span className="font-mono">
                      Completed: {formatDateTime(scan.completed_at)}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-4 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-2.5 text-center">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-500">
                      Total
                    </p>
                    <p className="font-mono text-lg font-bold text-slate-100">
                      {findings.length}
                    </p>
                  </div>
                  <div className="h-7 w-px bg-slate-800" />
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-rose-400">
                      Error
                    </p>
                    <p className="font-mono text-lg font-bold text-rose-300">
                      {counts.Error}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-amber-400">
                      Warning
                    </p>
                    <p className="font-mono text-lg font-bold text-amber-300">
                      {counts.Warning}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-sky-400">
                      Info
                    </p>
                    <p className="font-mono text-lg font-bold text-sky-300">
                      {counts.Info}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={refreshing}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-50"
                >
                  {refreshing ? (
                    <Spinner className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <svg
                      className="h-3.5 w-3.5 text-slate-400"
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
                  )}
                  Refresh
                </button>
              </div>
            </div>

            {scan.status === "Failed" && scan.error_message && (
              <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-950/30 px-4 py-3 text-sm text-rose-200">
                <span className="font-semibold text-rose-300">
                  Scan failed:{" "}
                </span>
                {scan.error_message}
              </div>
            )}

            {isScanActive && (
              <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-cyan-500/30 bg-cyan-950/20 px-4 py-3 text-xs text-cyan-200">
                <Spinner className="h-4 w-4 text-cyan-400" />
                This scan is currently {scan.status}. Auto-refreshing every 2.5 seconds...
              </div>
            )}
          </section>

          {/* Filter Bar */}
          <section className="flex flex-col gap-3 rounded-2xl border border-slate-800/90 bg-[#0d1424]/90 p-4 shadow-lg shadow-black/20 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              {/* Severity segmented pills */}
              <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/60 p-1">
                {SEVERITY_OPTIONS.map((sev) => {
                  const active = severityFilter === sev;
                  return (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setSeverityFilter(sev)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                        active
                          ? sev === "Error"
                            ? "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40"
                            : sev === "Warning"
                              ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40"
                              : sev === "Info"
                                ? "bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/40"
                                : "bg-slate-700 text-slate-100"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {sev}
                      {sev !== "All" && (
                        <span className="ml-1.5 font-mono text-[10px] opacity-75">
                          {counts[sev]}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Status dropdown */}
              <div className="flex items-center gap-2">
                <label
                  htmlFor="status-filter"
                  className="text-xs font-medium text-slate-400"
                >
                  Status:
                </label>
                <select
                  id="status-filter"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-lg border border-slate-700/90 bg-slate-950/70 px-3 py-1.5 text-xs font-medium text-slate-200 outline-none focus:border-emerald-500/60"
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt === "All" ? "All Statuses" : `${opt} (${counts[opt]})`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-1 items-center gap-2 lg:max-w-sm">
              <div className="relative flex-1">
                <svg
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search file path, title, or rule ID..."
                  className="w-full rounded-lg border border-slate-700/90 bg-slate-950/70 py-2 pl-9 pr-3 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-emerald-500/60"
                />
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSeverityFilter("All");
                    setStatusFilter("All");
                    setSearchQuery("");
                  }}
                  className="shrink-0 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-300 transition hover:bg-slate-800"
                >
                  Reset
                </button>
              )}
            </div>
          </section>

          {/* Findings Table */}
          <section className="overflow-hidden rounded-2xl border border-slate-800/90 bg-[#0d1424]/90 shadow-lg shadow-black/20">
            <div className="flex items-center justify-between border-b border-slate-800/80 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-100">
                Security Findings
              </h2>
              <span className="font-mono text-xs text-slate-400">
                Showing {filteredFindings.length} of {findings.length}
              </span>
            </div>

            {filteredFindings.length === 0 ? (
              <div className="px-6 py-16 text-center">
                {findings.length === 0 ? (
                  <>
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
                      <svg
                        className="h-6 w-6"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                        <path d="m9 12 2 2 4-4" />
                      </svg>
                    </div>
                    <p className="text-sm font-medium text-emerald-300">
                      {scan.status === "Completed"
                        ? "No vulnerabilities detected"
                        : "No findings available yet"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {scan.status === "Completed"
                        ? "Semgrep did not report any issues for the uploaded archive."
                        : "Findings will appear here once the scan finishes."}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-medium text-slate-300">
                      No findings match your filters
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Adjust severity, status, or search query to see more results.
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] text-left text-sm">
                  <thead className="border-b border-slate-800/80 bg-slate-950/50 text-xs uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-5 py-3 font-medium">Severity</th>
                      <th className="px-5 py-3 font-medium">Vulnerability &amp; Rule ID</th>
                      <th className="px-5 py-3 font-medium">Location</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 text-right font-medium">AI Remediation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {filteredFindings.map((finding) => {
                      const isUpdating = updatingIds.has(finding.id);
                      const hasCachedAi = Boolean(finding.ai_insight);

                      return (
                        <tr
                          key={finding.id}
                          className="transition hover:bg-slate-800/30"
                        >
                          <td className="px-5 py-4 align-top">
                            <SeverityBadge severity={finding.severity} />
                          </td>

                          <td className="max-w-md px-5 py-4 align-top">
                            <p className="font-medium text-slate-100">
                              {finding.title}
                            </p>
                            <p
                              className="mt-1 truncate font-mono text-[11px] text-slate-400"
                              title={finding.rule_id}
                            >
                              {finding.rule_id}
                            </p>
                          </td>

                          <td className="max-w-xs px-5 py-4 align-top">
                            <span
                              className="block truncate font-mono text-xs text-cyan-300/90"
                              title={`${finding.file_path}${finding.line_number ? `:${finding.line_number}` : ""}`}
                            >
                              {finding.file_path}
                              {finding.line_number ? `:${finding.line_number}` : ""}
                            </span>
                          </td>

                          <td className="px-5 py-4 align-top">
                            <div className="inline-flex items-center gap-2">
                              <select
                                aria-label={`Status for finding ${finding.id}`}
                                value={finding.status}
                                disabled={isUpdating}
                                onChange={(e) =>
                                  handleStatusChange(finding, e.target.value)
                                }
                                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium outline-none transition disabled:opacity-60 ${
                                  STATUS_SELECT_STYLES[finding.status] ||
                                  STATUS_SELECT_STYLES.Open
                                }`}
                              >
                                {FINDING_STATUS_VALUES.map((val) => (
                                  <option
                                    key={val}
                                    value={val}
                                    className="bg-slate-900 text-slate-100"
                                  >
                                    {val}
                                  </option>
                                ))}
                              </select>
                              {isUpdating && (
                                <Spinner className="h-3.5 w-3.5 text-emerald-400" />
                              )}
                            </div>
                          </td>

                          <td className="px-5 py-4 text-right align-top">
                            <button
                              type="button"
                              onClick={() => setSelectedFinding(finding)}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                                hasCachedAi
                                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                                  : "border-violet-500/40 bg-violet-500/10 text-violet-200 hover:bg-violet-500/20"
                              }`}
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
                                <path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3z" />
                              </svg>
                              AI Explain &amp; Fix
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}

      {/* AI Explanation & Before/After Code Diff Slide-over Drawer */}
      {selectedFinding && (
        <AiRemediationDrawer
          key={selectedFinding.id}
          finding={selectedFinding}
          onClose={() => setSelectedFinding(null)}
          onInsightLoaded={handleInsightLoaded}
        />
      )}
    </div>
  );
}

export default function ScanDetailsPage() {
  return (
    <Suspense fallback={<ScanPageSkeleton />}>
      <ScanFindingsContent />
    </Suspense>
  );
}
