"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ErrorBanner, ScanStatusBadge, Spinner } from "@/components/StatusBadge";
import { getDashboardStats } from "@/lib/api";
import { formatDateTime, formatRelativeTime } from "@/lib/format";

const SEVERITY_META = [
  {
    key: "Error",
    label: "Error",
    description: "High-risk vulnerabilities requiring immediate remediation",
    barColor: "bg-rose-500",
    badgeClass: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    cardAccent: "border-l-rose-500",
    textColor: "text-rose-400",
  },
  {
    key: "Warning",
    label: "Warning",
    description: "Moderate issues and insecure coding patterns",
    barColor: "bg-amber-400",
    badgeClass: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    cardAccent: "border-l-amber-400",
    textColor: "text-amber-400",
  },
  {
    key: "Info",
    label: "Info",
    description: "Informational hardening suggestions and best practices",
    barColor: "bg-sky-400",
    badgeClass: "border-sky-500/30 bg-sky-500/10 text-sky-300",
    cardAccent: "border-l-sky-400",
    textColor: "text-sky-400",
  },
];

function KpiCard({ label, value, accent = "text-slate-100", hint }) {
  return (
    <div className="rounded-2xl border border-slate-800/90 bg-[#0d1424]/90 p-5 shadow-lg shadow-black/20 transition hover:border-slate-700">
      <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
        {label}
      </p>
      <p className={`mt-2 font-mono text-3xl font-bold tracking-tight ${accent}`}>
        {value}
      </p>
      {hint && <p className="mt-1.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="h-28 rounded-2xl border border-slate-800/80 bg-[#0d1424]/70"
          />
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="h-32 rounded-2xl border border-slate-800/80 bg-[#0d1424]/70"
          />
        ))}
      </div>
      <div className="h-72 rounded-2xl border border-slate-800/80 bg-[#0d1424]/70" />
    </div>
  );
}

export default function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const loadStats = useCallback(async ({ isRefresh = false } = {}) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const data = await getDashboardStats();
      setStats(data);
    } catch (err) {
      setError(err.message || "Failed to load dashboard statistics.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    getDashboardStats()
      .then((data) => {
        if (active) setStats(data);
      })
      .catch((err) => {
        if (active) {
          setError(err.message || "Failed to load dashboard statistics.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const totalVulnerabilities = stats?.total_vulnerabilities ?? 0;
  const severityCounts = stats?.vulnerabilities_by_severity || {
    Error: 0,
    Warning: 0,
    Info: 0,
  };
  const recentScans = Array.isArray(stats?.recent_scans)
    ? stats.recent_scans
    : [];

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-emerald-400">
            Security Overview
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Monitor scan throughput, vulnerability severity distribution, and recent activity.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => loadStats({ isRefresh: true })}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/90 px-3.5 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-50"
          >
            {refreshing ? (
              <Spinner className="h-4 w-4 text-emerald-400" />
            ) : (
              <svg
                className="h-4 w-4 text-slate-400"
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
          <Link
            href="/projects"
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            Manage Projects
          </Link>
        </div>
      </div>

      {error && (
        <ErrorBanner
          title="Could not load dashboard metrics"
          message={error}
          onRetry={() => loadStats()}
        />
      )}

      {loading ? (
        <DashboardSkeleton />
      ) : stats ? (
        <>
          {/* KPI Summary Cards */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <KpiCard
              label="Total Projects"
              value={stats.total_projects ?? 0}
              accent="text-slate-100"
              hint="Tracked repositories"
            />
            <KpiCard
              label="Total Scans"
              value={stats.total_scans ?? 0}
              accent="text-cyan-300"
              hint="All scan executions"
            />
            <KpiCard
              label="Successful Scans"
              value={stats.successful_scans ?? 0}
              accent="text-emerald-400"
              hint="Completed cleanly"
            />
            <KpiCard
              label="Failed Scans"
              value={stats.failed_scans ?? 0}
              accent="text-rose-400"
              hint="Requires attention"
            />
            <KpiCard
              label="Total Vulnerabilities"
              value={totalVulnerabilities}
              accent="text-amber-300"
              hint="Across all scans"
            />
          </section>

          {/* Vulnerabilities Grouped by Severity */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-100">
                Vulnerabilities by Severity
              </h2>
              <span className="font-mono text-xs text-slate-400">
                {totalVulnerabilities} total findings
              </span>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {SEVERITY_META.map((item) => {
                const count = severityCounts[item.key] ?? 0;
                const percent =
                  totalVulnerabilities > 0
                    ? Math.round((count / totalVulnerabilities) * 100)
                    : 0;

                return (
                  <div
                    key={item.key}
                    className={`rounded-2xl border border-l-4 border-slate-800/90 ${item.cardAccent} bg-[#0d1424]/90 p-5 shadow-lg shadow-black/20`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${item.badgeClass}`}
                      >
                        {item.label}
                      </span>
                      <span className="font-mono text-xs text-slate-400">
                        {percent}% of total
                      </span>
                    </div>

                    <p className={`mt-3 font-mono text-3xl font-bold ${item.textColor}`}>
                      {count}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {item.description}
                    </p>

                    <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${item.barColor}`}
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Recent Scan Activity Table */}
          <section className="overflow-hidden rounded-2xl border border-slate-800/90 bg-[#0d1424]/90 shadow-lg shadow-black/20">
            <div className="flex items-center justify-between border-b border-slate-800/80 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-100">
                  Recent Scan Activity
                </h2>
                <p className="text-xs text-slate-400">
                  Latest 5 scans across all projects
                </p>
              </div>
              <Link
                href="/projects"
                className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
              >
                View all projects →
              </Link>
            </div>

            {recentScans.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <p className="text-sm font-medium text-slate-300">
                  No scans recorded yet
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Create a project and upload a Node.js ZIP archive to run your first security scan.
                </p>
                <Link
                  href="/projects"
                  className="mt-4 inline-flex rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
                >
                  Go to Projects
                </Link>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="border-b border-slate-800/80 bg-slate-950/50 text-xs uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-6 py-3 font-medium">Scan</th>
                      <th className="px-6 py-3 font-medium">Project</th>
                      <th className="px-6 py-3 font-medium">Status</th>
                      <th className="px-6 py-3 font-medium">Findings</th>
                      <th className="px-6 py-3 font-medium">Timestamp</th>
                      <th className="px-6 py-3 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {recentScans.map((scan) => (
                      <tr
                        key={scan.id}
                        className="transition hover:bg-slate-800/30"
                      >
                        <td className="px-6 py-4 font-mono text-xs text-slate-300">
                          #{scan.id}
                        </td>
                        <td className="px-6 py-4">
                          <Link
                            href={`/projects/${scan.project_id}`}
                            className="font-medium text-slate-100 hover:text-emerald-300"
                          >
                            {scan.project_name}
                          </Link>
                        </td>
                        <td className="px-6 py-4">
                          <ScanStatusBadge status={scan.status} />
                        </td>
                        <td className="px-6 py-4 font-mono text-sm text-slate-200">
                          {scan.total_findings ?? 0}
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-xs text-slate-300">
                            {formatRelativeTime(scan.created_at)}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {formatDateTime(scan.created_at)}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <Link
                            href={`/scans/${scan.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
                          >
                            Open Scan
                            <span aria-hidden="true">→</span>
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
