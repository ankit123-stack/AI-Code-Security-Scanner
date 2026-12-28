export function ScanStatusBadge({ status }) {
  const styles = {
    Pending: {
      container: "border-slate-600/50 bg-slate-500/15 text-slate-300",
      dot: "bg-slate-400",
      pulse: false,
    },
    Running: {
      container: "border-cyan-500/40 bg-cyan-500/10 text-cyan-300",
      dot: "bg-cyan-400",
      pulse: true,
    },
    Completed: {
      container: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
      dot: "bg-emerald-400",
      pulse: false,
    },
    Failed: {
      container: "border-rose-500/40 bg-rose-500/10 text-rose-300",
      dot: "bg-rose-400",
      pulse: false,
    },
  };

  const style = styles[status] || styles.Pending;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${style.container}`}
    >
      <span className="relative flex h-2 w-2">
        {style.pulse && (
          <span
            className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${style.dot}`}
          />
        )}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${style.dot}`} />
      </span>
      {status || "Unknown"}
    </span>
  );
}

export function SeverityBadge({ severity }) {
  const styles = {
    Error: "border-rose-500/40 bg-rose-500/15 text-rose-300",
    Warning: "border-amber-500/40 bg-amber-500/15 text-amber-300",
    Info: "border-sky-500/40 bg-sky-500/15 text-sky-300",
  };

  const cls = styles[severity] || "border-slate-600/50 bg-slate-500/15 text-slate-300";

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${cls}`}
    >
      {severity || "Unknown"}
    </span>
  );
}

export function ErrorBanner({ title = "Something went wrong", message, errors, onRetry }) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-4 text-rose-200"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <svg
            className="mt-0.5 h-5 w-5 shrink-0 text-rose-400"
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
          <div className="space-y-1">
            <p className="text-sm font-semibold text-rose-300">{title}</p>
            {message && <p className="text-sm text-rose-200/90">{message}</p>}
            {Array.isArray(errors) && errors.length > 0 && (
              <ul className="list-disc space-y-0.5 pl-4 text-xs text-rose-200/80">
                {errors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="shrink-0 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200 transition hover:bg-rose-500/20"
          >
            Try Again
          </button>
        )}
      </div>
    </div>
  );
}

export function Spinner({ className = "h-4 w-4" }) {
  return (
    <svg
      className={`animate-spin ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
      />
    </svg>
  );
}
