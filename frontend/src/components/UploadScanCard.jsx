"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { getScanById, uploadProjectScan } from "@/lib/api";
import { formatBytes } from "@/lib/format";
import { ErrorBanner, ScanStatusBadge, Spinner } from "./StatusBadge";

const MAX_ZIP_BYTES = 20 * 1024 * 1024; // 20 MB
const POLL_INTERVAL_MS = 2500;

export default function UploadScanCard({ projectId, onScanComplete }) {
  const inputRef = useRef(null);
  const pollTimerRef = useRef(null);
  const elapsedTimerRef = useRef(null);
  const onScanCompleteRef = useRef(onScanComplete);

  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const [activeScan, setActiveScan] = useState(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    onScanCompleteRef.current = onScanComplete;
  }, [onScanComplete]);

  const stopPolling = () => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (elapsedTimerRef.current) {
      clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopPolling();
  }, []);

  const isPolling =
    activeScan &&
    (activeScan.status === "Pending" || activeScan.status === "Running");

  useEffect(() => {
    stopPolling();

    if (!activeScan?.id || !isPolling) {
      return undefined;
    }

    elapsedTimerRef.current = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    let consecutiveErrors = 0;

    const pollOnce = async () => {
      try {
        const updated = await getScanById(activeScan.id);
        consecutiveErrors = 0;
        setError(null);
        setActiveScan(updated);

        if (updated.status === "Completed" || updated.status === "Failed") {
          stopPolling();
          if (onScanCompleteRef.current) {
            onScanCompleteRef.current(updated);
          }
        }
      } catch (err) {
        consecutiveErrors += 1;
        if (consecutiveErrors >= 3) {
          setError(err.message || "Failed to poll scan status.");
          stopPolling();
        }
      }
    };

    pollTimerRef.current = setInterval(pollOnce, POLL_INTERVAL_MS);

    return () => stopPolling();
  }, [activeScan?.id, isPolling]);

  const validateAndSelectFile = (file) => {
    setError(null);
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".zip")) {
      setSelectedFile(null);
      setError("Please select a valid .zip archive containing your Node.js project.");
      return;
    }

    if (file.size > MAX_ZIP_BYTES) {
      setSelectedFile(null);
      setError("File exceeds the 20 MB maximum upload limit.");
      return;
    }

    if (file.size === 0) {
      setSelectedFile(null);
      setError("Selected ZIP file is empty.");
      return;
    }

    setSelectedFile(file);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
    const file = event.dataTransfer?.files?.[0];
    validateAndSelectFile(file);
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(true);
  };

  const handleDragLeave = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
  };

  const handleUpload = async (event) => {
    event.preventDefault();
    if (!selectedFile || uploading || isPolling) return;

    setUploading(true);
    setError(null);
    setElapsedSeconds(0);

    try {
      const created = await uploadProjectScan(projectId, selectedFile);
      setActiveScan(created);
      setSelectedFile(null);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
      if (onScanCompleteRef.current) {
        onScanCompleteRef.current(created);
      }
    } catch (err) {
      setError(err.message || "Upload failed. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  const progressWidth = !activeScan
    ? "0%"
    : activeScan.status === "Pending"
      ? "28%"
      : activeScan.status === "Running"
        ? "68%"
        : "100%";

  return (
    <section className="rounded-2xl border border-slate-800/90 bg-[#0d1424]/90 p-6 shadow-lg shadow-black/20">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            Upload Node.js Project (.zip)
          </h2>
          <p className="mt-0.5 text-sm text-slate-400">
            Upload a ZIP archive (max 20 MB) to run an asynchronous Semgrep security scan.
          </p>
        </div>
        <span className="rounded-md border border-slate-700/80 bg-slate-900/80 px-2.5 py-1 font-mono text-[11px] text-slate-400">
          field: &quot;file&quot;
        </span>
      </div>

      <form onSubmit={handleUpload} className="space-y-4">
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition ${
            dragActive
              ? "border-emerald-400 bg-emerald-500/10"
              : selectedFile
                ? "border-emerald-500/50 bg-emerald-500/5"
                : "border-slate-700/90 bg-slate-950/40 hover:border-slate-600 hover:bg-slate-900/50"
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".zip,application/zip,application/x-zip-compressed"
            className="hidden"
            onChange={(e) => validateAndSelectFile(e.target.files?.[0])}
            disabled={uploading || isPolling}
          />

          <div
            className={`mb-3 flex h-12 w-12 items-center justify-center rounded-xl border ${
              selectedFile
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : "border-slate-700 bg-slate-900 text-slate-400"
            }`}
          >
            <svg
              className="h-6 w-6"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
          </div>

          {selectedFile ? (
            <div className="space-y-1">
              <p className="text-sm font-medium text-emerald-300">
                {selectedFile.name}
              </p>
              <p className="font-mono text-xs text-slate-400">
                {formatBytes(selectedFile.size)} · Click to choose another file
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-200">
                Drag and drop your <span className="font-mono text-emerald-400">.zip</span>{" "}
                file here, or <span className="text-emerald-400 underline underline-offset-4">browse</span>
              </p>
              <p className="text-xs text-slate-500">
                Maximum archive size: 20 MB · Zip-Slip &amp; symlink protected
              </p>
            </div>
          )}
        </div>

        {error && <ErrorBanner title="Upload / Scan Error" message={error} />}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            Status automatically polls every 2.5 seconds after upload.
          </p>
          <div className="flex items-center gap-2">
            {selectedFile && !uploading && !isPolling && (
              <button
                type="button"
                onClick={() => {
                  setSelectedFile(null);
                  if (inputRef.current) inputRef.current.value = "";
                }}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-800"
              >
                Clear
              </button>
            )}
            <button
              type="submit"
              disabled={!selectedFile || uploading || isPolling}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
            >
              {uploading ? (
                <>
                  <Spinner className="h-4 w-4" />
                  Uploading...
                </>
              ) : isPolling ? (
                <>
                  <Spinner className="h-4 w-4" />
                  Scanning...
                </>
              ) : (
                "Start Security Scan"
              )}
            </button>
          </div>
        </div>
      </form>

      {activeScan && (
        <div
          className={`mt-5 rounded-xl border p-4 ${
            activeScan.status === "Completed"
              ? "border-emerald-500/30 bg-emerald-950/20"
              : activeScan.status === "Failed"
                ? "border-rose-500/30 bg-rose-950/25"
                : "border-cyan-500/30 bg-cyan-950/20"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="font-mono text-sm font-semibold text-slate-100">
                Scan #{activeScan.id}
              </span>
              <ScanStatusBadge status={activeScan.status} />
            </div>
            <span className="font-mono text-xs text-slate-400">
              {isPolling
                ? `Polling · ${elapsedSeconds}s elapsed`
                : activeScan.status === "Completed"
                  ? `${activeScan.total_findings ?? 0} findings detected`
                  : "Scan terminated"}
            </span>
          </div>

          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-800/80">
            <div
              style={{ width: progressWidth }}
              className={`h-full rounded-full transition-all duration-500 ${
                activeScan.status === "Completed"
                  ? "bg-emerald-400"
                  : activeScan.status === "Failed"
                    ? "bg-rose-400"
                    : "animate-pulse bg-cyan-400"
              }`}
            />
          </div>

          {activeScan.status === "Pending" && (
            <p className="mt-2.5 text-xs text-slate-300">
              Queued in background worker. Preparing secure extraction...
            </p>
          )}

          {activeScan.status === "Running" && (
            <p className="mt-2.5 text-xs text-cyan-200/90">
              Running Semgrep security rulesets against your uploaded source code...
            </p>
          )}

          {activeScan.status === "Completed" && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-emerald-200">
                Scan finished successfully! Review findings and generate AI fix recommendations.
              </p>
              <Link
                href={`/scans/${activeScan.id}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
              >
                View Findings
                <svg
                  className="h-3.5 w-3.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              </Link>
            </div>
          )}

          {activeScan.status === "Failed" && (
            <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
              <span className="font-semibold text-rose-300">Error: </span>
              {activeScan.error_message || "Scan failed due to an unexpected error."}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
