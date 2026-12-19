import { ProviderError } from "../config";

/** fetch with timeout and limited retries on 429 / 5xx / network errors. */
export async function httpJson<T = any>(
  provider: string,
  url: string,
  init: RequestInit & { timeoutMs?: number; retries?: number } = {},
): Promise<T> {
  const res = await httpRaw(provider, url, init);
  const text = await res.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ProviderError(provider, res.status, `JSON emas: ${text.slice(0, 200)}`);
  }
}

export async function httpRaw(
  provider: string,
  url: string,
  init: RequestInit & { timeoutMs?: number; retries?: number } = {},
): Promise<Response> {
  const retries = init.retries ?? 2;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), init.timeoutMs ?? 120_000);
    try {
      const res = await fetch(url, { ...init, signal: ctrl.signal });
      if (res.ok) return res;
      const body = await res.text();
      const err = new ProviderError(provider, res.status, body);
      if ((res.status === 429 || res.status >= 500) && attempt < retries) {
        lastErr = err;
        await sleep(1500 * 2 ** attempt);
        continue;
      }
      throw err;
    } catch (e) {
      if (e instanceof ProviderError) throw e;
      lastErr = e;
      if (attempt < retries) {
        await sleep(1500 * 2 ** attempt);
        continue;
      }
      throw new ProviderError(provider, 0, `tarmoq xatosi: ${(e as Error).message}`);
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Extract the first JSON object/array from a model's text answer. */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1]! : text;
  const start = candidate.search(/[{[]/);
  if (start < 0) throw new Error("javobda JSON topilmadi");
  const open = candidate[start];
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < candidate.length; i++) {
    const ch = candidate[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === open) depth++;
    else if (ch === close && --depth === 0) return JSON.parse(candidate.slice(start, i + 1));
  }
  throw new Error("JSON to'liq emas");
}
