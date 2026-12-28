"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { ErrorBanner, ScanStatusBadge, Spinner } from "@/components/StatusBadge";
import UploadScanCard from "@/components/UploadScanCard";
import { getProjectById } from "@/lib/api";
import { formatDateTime, formatShortDate } from "@/lib/format";

function ProjectDetailsSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-32 rounded-2xl border border-slate-800/80 bg-[#0d1424]/70" />
      <div className="h-64 rounded-2xl border border-slate-800/80 bg-[#0d1424]/70" />
      <div className="h-72 rounded-2xl border border-slate-800/80 bg-[#0d1424]/70" />
    </div>
  );
}

function ProjectDetailsContent() {
  const params = useParams();
  const projectId = params?.id;

  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const loadProject = useCallback(
    async ({ silent = false } = {}) => {
      if (!projectId) return;
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const data = await getProjectById(projectId);
        setProject(data);
      } catch (err) {
        setError(err.message || "Failed to load project details.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [projectId]
  );

  useEffect(() => {
    if (!projectId) return undefined;
    let active = true;

    getProjectById(projectId)
      .then((data) => {
        if (active) setProject(data);
      })
      .catch((err) => {
        if (active) {
          setError(err.message || "Failed to load project details.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [projectId]);

  const handleScanUpdate = useCallback(() => {
    loadProject({ silent: true });
  }, [loadProject]);

  const scans = Array.isArray(project?.scans) ? project.scans : [];

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <Link href="/projects" className="hover:text-emerald-300">
          Projects
        </Link>
        <span>/</span>
        <span className="font-mono text-slate-300">
          {project ? project.name : `#${projectId}`}
        </span>
      </div>

      {error && (
        <ErrorBanner
          title="Could not load project"
          message={error}
          onRetry={() => loadProject()}
        />
      )}

      {loading ? (
        <ProjectDetailsSkeleton />
      ) : project ? (
        <>
          {/* Project Header Card */}
          <section className="rounded-2xl border border-slate-800/90 bg-[#0d1424]/90 p-6 shadow-lg shadow-black/20">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl font-bold tracking-tight text-slate-100">
                    {project.name}
                  </h1>
                  <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-xs text-slate-400">
                    ID #{project.id}
                  </span>
                </div>
                <p className="max-w-3xl text-sm text-slate-400">
                  {project.description || "No description provided."}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-4 text-right">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-slate-500">
                    Total Scans
                  </p>
                  <p className="font-mono text-xl font-bold text-cyan-300">
                    {project.total_scans ?? scans.length}
                  </p>
                </div>
                <div className="h-8 w-px bg-slate-800" />
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-slate-500">
                    Created
                  </p>
                  <p className="font-mono text-xs text-slate-300">
                    {formatShortDate(project.created_at)}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* ZIP Upload & Live Polling */}
          <UploadScanCard
            projectId={project.id}
            onScanComplete={handleScanUpdate}
          />

          {/* Scan History Table */}
          <section className="overflow-hidden rounded-2xl border border-slate-800/90 bg-[#0d1424]/90 shadow-lg shadow-black/20">
            <div className="flex items-center justify-between border-b border-slate-800/80 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-100">
                  Scan History
                </h2>
                <p className="text-xs text-slate-400">
                  Previous security scans ordered newest first
                </p>
              </div>

              <button
                type="button"
                onClick={() => loadProject({ silent: true })}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
              >
                {refreshing && <Spinner className="h-3.5 w-3.5 text-emerald-400" />}
                Refresh
              </button>
            </div>

            {scans.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <p className="text-sm font-medium text-slate-300">
                  No scans run for this project yet
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Upload a .zip archive above to trigger your first scan.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="border-b border-slate-800/80 bg-slate-950/50 text-xs uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-6 py-3 font-medium">Scan ID</th>
                      <th className="px-6 py-3 font-medium">Status</th>
                      <th className="px-6 py-3 font-medium">Findings</th>
                      <th className="px-6 py-3 font-medium">Started</th>
                      <th className="px-6 py-3 font-medium">Completed</th>
                      <th className="px-6 py-3 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {scans.map((scan) => (
                      <tr
                        key={scan.id}
                        className="transition hover:bg-slate-800/30"
                      >
                        <td className="px-6 py-4 font-mono text-xs text-slate-200">
                          #{scan.id}
                        </td>
                        <td className="px-6 py-4">
                          <div className="space-y-1">
                            <ScanStatusBadge status={scan.status} />
                            {scan.status === "Failed" && scan.error_message && (
                              <p
                                className="max-w-xs truncate text-xs text-rose-300/90"
                                title={scan.error_message}
                              >
                                {scan.error_message}
                              </p>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 font-mono text-sm text-slate-200">
                          {scan.total_findings ?? 0}
                        </td>
                        <td className="px-6 py-4 font-mono text-xs text-slate-400">
                          {formatDateTime(scan.created_at)}
                        </td>
                        <td className="px-6 py-4 font-mono text-xs text-slate-400">
                          {formatDateTime(scan.completed_at)}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <Link
                            href={`/scans/${scan.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
                          >
                            View Findings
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

export default function ProjectDetailsPage() {
  return (
    <Suspense fallback={<ProjectDetailsSkeleton />}>
      <ProjectDetailsContent />
    </Suspense>
  );
}
