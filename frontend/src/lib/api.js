const DEFAULT_LOCAL_API_URL = "http://localhost:5000/api";
const DEFAULT_PROD_API_URL = "https://ai-code-security-scanner-3.onrender.com/api";

function resolveApiBaseUrl() {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/+$/, "");
  }
  if (
    typeof window !== "undefined" &&
    window.location.hostname === "ai-code-security-scanner-5.onrender.com"
  ) {
    return DEFAULT_PROD_API_URL;
  }
  return DEFAULT_LOCAL_API_URL;
}

export class ApiError extends Error {
  constructor(message, { status = 0, errors = null, payload = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
    this.payload = payload;
  }
}

async function request(path, options = {}) {
  const apiBaseUrl = resolveApiBaseUrl();
  const url = `${apiBaseUrl}${path.startsWith("/") ? path : `/${path}`}`;
  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(options.headers || {}),
  };

  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      `Unable to reach the backend API (${apiBaseUrl}). Please verify the backend service is running.`,
      { status: 0 }
    );
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok || (payload && payload.success === false)) {
    const message =
      payload?.message || `Request failed with status ${response.status}`;
    throw new ApiError(message, {
      status: response.status,
      errors: Array.isArray(payload?.errors) ? payload.errors : null,
      payload,
    });
  }

  if (payload && Object.hasOwn(payload, "data")) {
    return payload.data;
  }

  return payload;
}

export async function getDashboardStats() {
  return request("/dashboard/stats");
}

export async function getProjects() {
  return request("/projects");
}

export async function createProject({ name, description }) {
  return request("/projects", {
    method: "POST",
    body: JSON.stringify({ name, description }),
  });
}

export async function getProjectById(projectId) {
  return request(`/projects/${encodeURIComponent(projectId)}`);
}

export async function uploadProjectScan(projectId, file) {
  const formData = new FormData();
  // Exact field name expected by backend Multer middleware (.single("file"))
  formData.append("file", file);

  const data = await request(`/projects/${encodeURIComponent(projectId)}/scans`, {
    method: "POST",
    body: formData,
  });

  return {
    ...data,
    scan_id: data?.id,
  };
}

export async function getScanById(scanId) {
  return request(`/scans/${encodeURIComponent(scanId)}`);
}

export async function getScanFindings(scanId, { severity, status } = {}) {
  const params = new URLSearchParams();
  if (severity) params.set("severity", severity);
  if (status) params.set("status", status);
  const query = params.toString();
  return request(`/scans/${encodeURIComponent(scanId)}/findings${query ? `?${query}` : ""}`);
}

export async function updateFindingStatus(findingId, status) {
  return request(`/findings/${encodeURIComponent(findingId)}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export async function getFindingAiInsight(findingId) {
  return request(`/findings/${encodeURIComponent(findingId)}/ai-insight`);
}

export async function generateFindingAiInsight(findingId, { force = false } = {}) {
  const query = force ? "?force=true" : "";
  return request(`/findings/${encodeURIComponent(findingId)}/ai-insight${query}`, {
    method: "POST",
    body: force ? JSON.stringify({ force: true }) : undefined,
  });
}
