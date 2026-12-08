export const REQUEST_TIMEOUT_MS = 10000;

export function resolveApiBaseUrl(overrideUrl?: string): string {
  const candidate =
    overrideUrl?.trim() ||
    process.env.EXPO_PUBLIC_API_BASE_URL?.trim() ||
    process.env.API_BASE_URL?.trim() ||
    "";

  return candidate.replace(/\/+$/, "");
}