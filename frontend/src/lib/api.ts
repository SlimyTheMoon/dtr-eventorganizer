import { useCallback, useEffect, useRef, useState } from "react";
import { create } from "zustand";

export type Me = {
  user: { id: string; name: string; avatar: string | null } | null;
  perms: string[];
  csrf: string | null;
  permissions: Record<string, string>;
};

type SessionStore = {
  me: Me | null;
  setMe: (me: Me) => void;
  can: (perm: string) => boolean;
};

export const useSession = create<SessionStore>((set, get) => ({
  me: null,
  setMe: (me) => set({ me }),
  can: (perm) => !!get().me?.perms.includes(perm),
}));

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const csrf = useSession.getState().me?.csrf;
  if (method !== "GET" && csrf) headers["X-CSRF-Token"] = csrf;
  const res = await fetch(path, {
    method,
    headers,
    credentials: "same-origin",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401 && path !== "/api/me") {
    // Session ended (expired or roles removed): back to the login screen.
    useSession.setState((s) => ({ me: s.me ? { ...s.me, user: null, perms: [], csrf: null } : s.me }));
  }
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      const data = await res.json();
      if (typeof data.detail === "string") detail = data.detail;
      else if (Array.isArray(data.detail)) detail = data.detail.map((d: { msg: string }) => d.msg).join(", ");
    } catch {
      /* not JSON */
    }
    throw new ApiError(res.status, detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  get: <T,>(path: string) => request<T>("GET", path),
  post: <T,>(path: string, body: unknown = {}) => request<T>("POST", path, body),
};

/** Load JSON for a page. Keeps the previous data while reloading, so switching months doesn't flash. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);

  const load = useCallback(async () => {
    if (!path) return;
    const mine = ++seq.current;
    setLoading(true);
    try {
      const d = await api.get<T>(path);
      if (mine === seq.current) {
        setData(d);
        setError(null);
      }
    } catch (e) {
      if (mine === seq.current) setError(e as ApiError);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    load();
  }, [load]);

  return { data, setData, error, loading, reload: load };
}
