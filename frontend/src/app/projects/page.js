"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ErrorBanner, Spinner } from "@/components/StatusBadge";
import { createProject, getProjects } from "@/lib/api";
import { formatShortDate } from "@/lib/format";

export default function ProjectsPage() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [formFieldErrors, setFormFieldErrors] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);

  const [searchQuery, setSearchQuery] = useState("");

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await getProjects();
      setProjects(Array.isArray(data) ? data : []);
    } catch (err) {
      setLoadError(err.message || "Failed to load projects.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    getProjects()
      .then((data) => {
        if (active) setProjects(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (active) setLoadError(err.message || "Failed to load projects.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleCreate = async (event) => {
    event.preventDefault();
    setFormError(null);
    setFormFieldErrors(null);
    setSuccessMessage(null);

    const trimmedName = name.trim();
    const trimmedDescription = description.trim();
    const localErrors = [];

    if (!trimmedName) {
      localErrors.push("Project name is required.");
    } else if (trimmedName.length > 255) {
      localErrors.push("Project name must not exceed 255 characters.");
    }

    if (!trimmedDescription) {
      localErrors.push("Project description is required.");
    } else if (trimmedDescription.length > 2000) {
      localErrors.push("Project description must not exceed 2000 characters.");
    }

    if (localErrors.length > 0) {
      setFormError("Please fix the validation errors below.");
      setFormFieldErrors(localErrors);
      return;
    }

    setSubmitting(true);
    try {
      const created = await createProject({
        name: trimmedName,
        description: trimmedDescription,
      });
      setProjects((prev) => [{ ...created, total_scans: 0 }, ...prev]);
      setName("");
      setDescription("");
      setSuccessMessage(`Project "${created.name}" created successfully.`);
    } catch (err) {
      setFormError(err.message || "Failed to create project.");
      setFormFieldErrors(err.errors || null);
    } finally {
      setSubmitting(false);
    }
  };

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.description || "").toLowerCase().includes(q)
    );
  }, [projects, searchQuery]);

  return (
    <div className="space-y-8">
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-emerald-400">
          Workspace
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
          Projects
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Create a project container and upload Node.js source archives for automated security scanning.
        </p>
      </div>

      {/* Create Project Form */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#0d1424]/90 p-6 shadow-lg shadow-black/20">
        <h2 className="text-base font-semibold text-slate-100">
          Create New Project
        </h2>
        <p className="mt-0.5 text-xs text-slate-400">
          Both name and description are required.
        </p>

        <form onSubmit={handleCreate} className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="project-name"
              className="block text-xs font-medium text-slate-300"
            >
              Project Name
            </label>
            <input
              id="project-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Payments API"
              maxLength={255}
              disabled={submitting}
              className="w-full rounded-lg border border-slate-700/90 bg-slate-950/70 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/40 disabled:opacity-50"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="project-description"
              className="block text-xs font-medium text-slate-300"
            >
              Description
            </label>
            <input
              id="project-description"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Express microservice handling checkout and webhooks"
              maxLength={2000}
              disabled={submitting}
              className="w-full rounded-lg border border-slate-700/90 bg-slate-950/70 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/40 disabled:opacity-50"
            />
          </div>

          <div className="flex flex-col gap-3 md:col-span-2">
            {formError && (
              <ErrorBanner
                title="Unable to create project"
                message={formError}
                errors={formFieldErrors}
              />
            )}

            {successMessage && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/25 px-4 py-3 text-sm text-emerald-200">
                {successMessage}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
              >
                {submitting ? (
                  <>
                    <Spinner className="h-4 w-4" />
                    Creating...
                  </>
                ) : (
                  <>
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
                    Create Project
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Projects List */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold text-slate-100">
            All Projects{" "}
            <span className="ml-1.5 rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 font-mono text-xs text-slate-400">
              {filteredProjects.length}
            </span>
          </h2>

          <div className="relative w-full sm:w-72">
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
              placeholder="Filter projects..."
              className="w-full rounded-lg border border-slate-800 bg-[#0d1424] py-2 pl-9 pr-3 text-sm text-slate-200 placeholder-slate-500 outline-none focus:border-emerald-500/60"
            />
          </div>
        </div>

        {loadError && (
          <ErrorBanner
            title="Failed to fetch projects"
            message={loadError}
            onRetry={loadProjects}
          />
        )}

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 animate-pulse">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-44 rounded-2xl border border-slate-800/80 bg-[#0d1424]/70"
              />
            ))}
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0d1424]/60 px-6 py-16 text-center">
            <p className="text-sm font-medium text-slate-300">
              {projects.length === 0
                ? "No projects yet"
                : "No projects match your search"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {projects.length === 0
                ? "Use the form above to create your first project."
                : "Try clearing the filter to see all projects."}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredProjects.map((project) => (
              <Link
                key={project.id}
                href={`/projects/${project.id}`}
                className="group flex flex-col justify-between rounded-2xl border border-slate-800/90 bg-[#0d1424]/90 p-5 shadow-lg shadow-black/20 transition hover:border-emerald-500/40 hover:bg-[#10192d]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-base font-semibold text-slate-100 transition group-hover:text-emerald-300">
                      {project.name}
                    </h3>
                    <span className="shrink-0 rounded-full border border-slate-700/80 bg-slate-900 px-2.5 py-0.5 font-mono text-[11px] text-cyan-300">
                      {project.total_scans ?? 0}{" "}
                      {(project.total_scans ?? 0) === 1 ? "scan" : "scans"}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-3 text-sm text-slate-400">
                    {project.description || "No description provided."}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-800/80 pt-3.5 text-xs">
                  <span className="font-mono text-slate-500">
                    Created {formatShortDate(project.created_at)}
                  </span>
                  <span className="font-medium text-emerald-400 transition group-hover:translate-x-0.5">
                    Open →
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
