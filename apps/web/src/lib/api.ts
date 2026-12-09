const API_URL = import.meta.env["VITE_API_URL"] ?? "http://localhost:5000";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function getToken(): string | null {
  return localStorage.getItem("youthbiz_token");
}

export function setToken(token: string): void {
  localStorage.setItem("youthbiz_token", token);
}

export function clearToken(): void {
  localStorage.removeItem("youthbiz_token");
}

async function request<T>(
  path: string,
  options: RequestInit & { idempotencyKey?: string } = {},
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  if (options.idempotencyKey) {
    headers["Idempotency-Key"] = options.idempotencyKey;
  }

  const method = (options.method ?? "GET").toUpperCase();
  const canRetry = method === "GET";
  let attempt = 0;

  while (true) {
    let res: Response;
    try {
      res = await fetch(`${API_URL}${path}`, {
        ...options,
        headers,
      });
    } catch (err) {
      if (canRetry && attempt < 2) {
        attempt += 1;
        await new Promise((resolve) => setTimeout(resolve, 100 * 2 ** (attempt - 1)));
        continue;
      }
      throw err;
    }

    const body = await res.json().catch(() => ({}));

    if (!res.ok) {
      if (res.status === 401 && token) {
        clearToken();
        window.dispatchEvent(new Event("youthbiz:unauthorized"));
      }
      const message =
        (body as { error?: { message?: string } })?.error?.message ??
        (body as { message?: string })?.message ??
        `Request failed (${res.status})`;
      throw new ApiError(res.status, message);
    }

    return (body as { data: T }).data;
  }
}

export const api = {
  get: <T>(path: string, init: RequestInit = {}) => request<T>(path, { method: "GET", ...init }),
  post: <T>(path: string, body?: unknown, idempotencyKey?: string) =>
    request<T>(path, { method: "POST", body: body ? JSON.stringify(body) : undefined, idempotencyKey }),
  patch: <T>(path: string, body?: unknown, idempotencyKey?: string) =>
    request<T>(path, { method: "PATCH", body: body ? JSON.stringify(body) : undefined, idempotencyKey }),
  put: <T>(path: string, body?: unknown, idempotencyKey?: string) =>
    request<T>(path, { method: "PUT", body: body ? JSON.stringify(body) : undefined, idempotencyKey }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};
