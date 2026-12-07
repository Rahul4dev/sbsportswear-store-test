const configuredBase = process.env.REACT_APP_API_URL || "";
const isLocalDevServer = typeof window !== "undefined"
  && ["localhost", "127.0.0.1"].includes(window.location.hostname)
  && window.location.port === "3000";
const API_BASE = (configuredBase || (isLocalDevServer ? "http://localhost:5000" : "")).replace(/\/$/, "");

export async function apiRequest(path, options = {}) {
  const token = localStorage.getItem("sportswear_token");
  const headers = { ...(options.body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers };
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, { ...options, headers, body: options.body && typeof options.body !== "string" ? JSON.stringify(options.body) : options.body });
  } catch {
    throw new Error("Cannot reach the store server. Start the API server and try again.");
  }
  const contentType = response.headers.get("content-type") || "";
  const result = contentType.includes("application/json") ? await response.json() : {};
  if (!response.ok) {
    const message = result.error || (contentType.includes("text/html")
      ? `The API endpoint ${path} returned a web page instead of JSON (HTTP ${response.status}). Check that the API server is running and that REACT_APP_API_URL points to it.`
      : `The API request ${path} failed (HTTP ${response.status}).`);
    throw new Error(message);
  }
  return result;
}
