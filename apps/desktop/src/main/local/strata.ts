/**
 * Strata (ADR 0011, F8): a local server with an OpenAI API on 127.0.0.1:8080. `/health` names the
 * service, so it is told apart from llama.cpp on the same port, and gives the model, its context,
 * picture input and whether an API key is needed (read from Strata's serve/server.py, 2026-11-06).
 *
 * The desktop app runs its models on ports of its own (from 18500) behind a random key, but passes the same API on at the
 * app's port, without a key unless the user set one (app/host/server/index.mjs and native-gateway.mjs 0.2.49, read 2027-01-02).
 */

export const STRATA_URL = 'http://127.0.0.1:8080';
/** shortcut: the app's standard port; with another one set there, or this one taken when it starts, its models are not found. Let the user give an address when that turns up. */
export const STRATA_APP_URL = 'http://127.0.0.1:47831';
/** Strata reads `reasoning_effort` on the OpenAI API. */
export const STRATA_EFFORTS = ['low', 'medium', 'high'];

export interface StrataFound {
  url: string;
  model: string;
  /** Tokens of context; null while it loads (Strata reports 0 then). */
  context: number | null;
  vision: boolean;
  /** The server wants an API key, which PartBuddy cannot send yet. */
  keyNeeded: boolean;
  loaded: boolean;
  /** Answering another request when PartBuddy last looked (`/status`). */
  busy: boolean;
}

/** What `/health` says, or null when the answer is not Strata's. */
export function strataFromHealth(body: unknown, url = STRATA_URL): StrataFound | null {
  const health = (body ?? {}) as Record<string, unknown>;
  if (health.service !== 'strata' || typeof health.model !== 'string' || health.model.length === 0) return null;
  const context = typeof health.max_context === 'number' && health.max_context > 0 ? health.max_context : null;
  return {
    url,
    model: health.model.slice(0, 120),
    context,
    vision: health.images === true,
    keyNeeded: health.api_key === true,
    loaded: health.loaded !== false,
    busy: false,
  };
}

/** Strata and its model, or null when nothing answers there or it is another server. */
export async function findStrata(fetchFn: typeof fetch = fetch, base = STRATA_URL, timeoutMs = 1500): Promise<StrataFound | null> {
  try {
    const response = await fetchFn(`${base}/health`, { signal: AbortSignal.timeout(timeoutMs) });
    const found = response.ok ? strataFromHealth(await response.json(), base) : null;
    if (!found || found.keyNeeded) return found;
    const status = await fetchFn(`${base}/status`, { signal: AbortSignal.timeout(timeoutMs) }).catch(() => null);
    const body = status?.ok ? ((await status.json()) as { busy?: unknown }) : null;
    return { ...found, busy: body?.busy === true };
  } catch {
    return null;
  }
}

/** The models of the desktop app's `/v1/models`: its native rows, which carry a `status`, each under its own name only. */
export function strataFromModels(body: unknown, url = STRATA_APP_URL): StrataFound[] {
  const data = (body as { data?: unknown } | null)?.data;
  return (Array.isArray(data) ? data.slice(0, 50) : []).flatMap((entry: unknown) => {
    const row = (entry ?? {}) as { id?: unknown; alias_of?: unknown; status?: { value?: unknown }; architecture?: { input_modalities?: unknown }; context_length?: unknown };
    if (typeof row.id !== 'string' || !row.id || row.id.length > 200 || row.alias_of !== undefined || typeof row.status?.value !== 'string') return [];
    const inputs = row.architecture?.input_modalities;
    return [
      {
        url,
        model: row.id,
        context: typeof row.context_length === 'number' && row.context_length > 0 ? row.context_length : null,
        vision: Array.isArray(inputs) && inputs.includes('image'),
        keyNeeded: false,
        loaded: row.status.value === 'loaded',
        busy: false,
      },
    ];
  });
}

/** The desktop app and its models, or null when it does not answer; `keyNeeded` when the user set an API key there. */
export async function findStrataApp(fetchFn: typeof fetch = fetch, base = STRATA_APP_URL, timeoutMs = 1500): Promise<{ models: StrataFound[]; keyNeeded: boolean } | null> {
  try {
    const health = await fetchFn(`${base}/api/health`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!health.ok || typeof ((await health.json()) as { uptimeSec?: unknown } | null)?.uptimeSec !== 'number') return null;
    const list = await fetchFn(`${base}/v1/models`, { signal: AbortSignal.timeout(timeoutMs) });
    return { models: list.ok ? strataFromModels(await list.json(), base) : [], keyNeeded: list.status === 401 };
  } catch {
    return null;
  }
}
