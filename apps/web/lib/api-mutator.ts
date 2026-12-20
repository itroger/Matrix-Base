export class ApiClientError extends Error {
  readonly status: number;
  readonly info?: {
    error?: {
      code?: string;
      message?: string;
      details?: unknown;
    };
  };

  constructor(message: string, status: number, info?: ApiClientError["info"]) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.info = info;
  }
}

/**
 * Custom fetch mutator for the Orval-generated typed API client.
 * Browser callers use same-origin relative URLs handled by the Next.js proxy.
 */
export async function apiClient<T>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(url, {
    cache: "no-store",
    ...options,
  });
  if (!response.ok) {
    let info: ApiClientError["info"];
    try {
      info = (await response.json()) as ApiClientError["info"];
    } catch {
      info = undefined;
    }
    throw new ApiClientError(
      info?.error?.message ?? `Request failed (${response.status})`,
      response.status,
      info,
    );
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}
