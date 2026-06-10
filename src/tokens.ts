export type FetchLike = (
  input: string,
  init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal },
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

export type Counter = (text: string) => Promise<number>;

const DEFAULT_ENDPOINT = "http://127.0.0.1:8787/tokens";

export function estimateTokens(text: string): number {
  const trimmed = text.trim();
  if (trimmed === "") return 0;
  const words = trimmed.split(/\s+/).length;
  const byChars = Math.ceil(text.length / 4);
  const byWords = Math.ceil(words * 1.3);
  return Math.max(1, byChars, byWords);
}

export function remoteCounter(endpoint: string = DEFAULT_ENDPOINT, fetchFn: FetchLike = fetch as unknown as FetchLike): Counter {
  return async (text: string): Promise<number> => {
    const response = await fetchFn(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`token endpoint returned ${response.status}`);
    const payload = await response.json();
    const tokens = (payload as { tokens?: unknown }).tokens;
    if (typeof tokens !== "number" || !Number.isFinite(tokens) || tokens < 0) {
      throw new Error("token endpoint did not return a numeric tokens field");
    }
    return Math.round(tokens);
  };
}

export function withFallback(primary: Counter, fallback: Counter = async (text: string) => estimateTokens(text)): Counter {
  return async (text: string): Promise<number> => {
    try {
      return await primary(text);
    } catch {
      return await fallback(text);
    }
  };
}
