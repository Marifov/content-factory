/**
 * Storage layer.
 *  - LocalStore: one JSON file per record under CF_DATA_DIR/db — works with no
 *    accounts, safe for several processes (web + worker + bot) on one host.
 *  - SupabaseStore: same interface on a Supabase table (enable with SUPABASE_URL
 *    + SUPABASE_SERVICE_ROLE_KEY, run supabase/migrations/0001_init.sql first).
 */
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { join, resolve } from "node:path";
import type { CollectionName, Collections, Job } from "./types";

export interface Store {
  readonly kind: "local" | "supabase";
  get<C extends CollectionName>(c: C, id: string): Promise<Collections[C] | null>;
  list<C extends CollectionName>(c: C, filter?: (r: Collections[C]) => boolean): Promise<Collections[C][]>;
  /** insert or replace; sets id / createdAt / updatedAt */
  put<C extends CollectionName>(
    c: C,
    rec: Omit<Collections[C], "id" | "createdAt" | "updatedAt"> & Partial<Pick<Collections[C], "id" | "createdAt">>,
  ): Promise<Collections[C]>;
  update<C extends CollectionName>(c: C, id: string, patch: Partial<Collections[C]>): Promise<Collections[C]>;
  remove(c: CollectionName, id: string): Promise<void>;
  /** atomically move one queued job to "running" (exactly one worker wins) */
  claimJob(types?: string[]): Promise<Job | null>;
}

export const newId = () => randomUUID().replace(/-/g, "").slice(0, 16);
const now = () => new Date().toISOString();

export function dataDir(): string {
  return resolve(process.env.CF_DATA_DIR ?? join(findRepoRoot(), "data"));
}

function findRepoRoot(): string {
  let d = process.cwd();
  for (let i = 0; i < 6; i++) {
    if (existsSync(join(d, "packages", "store"))) return d;
    d = resolve(d, "..");
  }
  return process.cwd();
}

const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

export class LocalStore implements Store {
  readonly kind = "local" as const;
  constructor(private root = join(dataDir(), "db")) {
    mkdirSync(root, { recursive: true });
  }
  private dir(c: string) {
    const d = join(this.root, c);
    mkdirSync(d, { recursive: true });
    return d;
  }
  private file(c: string, id: string) {
    if (!SAFE_ID.test(id)) throw new Error(`noto'g'ri id: ${id}`);
    return join(this.dir(c), `${id}.json`);
  }
  async get<C extends CollectionName>(c: C, id: string) {
    if (!SAFE_ID.test(id)) return null;
    const f = this.file(c, id);
    if (!existsSync(f)) return null;
    try {
      return JSON.parse(readFileSync(f, "utf8")) as Collections[C];
    } catch {
      return null; // a concurrent writer is mid-rename; caller can retry
    }
  }
  async list<C extends CollectionName>(c: C, filter?: (r: Collections[C]) => boolean) {
    const out: Collections[C][] = [];
    for (const f of readdirSync(this.dir(c))) {
      if (!f.endsWith(".json")) continue;
      try {
        const r = JSON.parse(readFileSync(join(this.dir(c), f), "utf8")) as Collections[C];
        if (!filter || filter(r)) out.push(r);
      } catch {
        /* skip partially written file */
      }
    }
    return out.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  }
  private write(c: string, rec: { id: string }) {
    const f = this.file(c, rec.id);
    const tmp = `${f}.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(tmp, JSON.stringify(rec, null, 2));
    renameSync(tmp, f);
  }
  async put<C extends CollectionName>(c: C, rec: any) {
    const id = rec.id ?? newId();
    const full = { ...rec, id, createdAt: rec.createdAt ?? now(), updatedAt: now() } as Collections[C];
    this.write(c, full);
    return full;
  }
  async update<C extends CollectionName>(c: C, id: string, patch: Partial<Collections[C]>) {
    const cur = await this.get(c, id);
    if (!cur) throw new Error(`${c}/${id} topilmadi`);
    const next = { ...cur, ...patch, id, createdAt: cur.createdAt, updatedAt: now() } as Collections[C];
    this.write(c, next);
    return next;
  }
  async remove(c: CollectionName, id: string) {
    const f = this.file(c, id);
    if (existsSync(f)) rmSync(f);
  }
  async claimJob(types?: string[]) {
    const queued = (await this.list("jobs", (j) => j.status === "queued" && (!types || types.includes(j.type)))).reverse();
    for (const j of queued) {
      const lock = join(this.dir("jobs"), `${j.id}.lock`);
      let fd: number;
      try {
        fd = openSync(lock, "wx"); // exclusive create: only one process succeeds
      } catch {
        // stale lock (crashed worker) older than 6 h can be reclaimed
        try {
          if (Date.now() - statSync(lock).mtimeMs > 6 * 3600_000) rmSync(lock);
        } catch {}
        continue;
      }
      closeSync(fd);
      const fresh = await this.get("jobs", j.id);
      if (!fresh || fresh.status !== "queued") continue;
      return this.update("jobs", j.id, { status: "running", startedAt: now() } as Partial<Job>);
    }
    return null;
  }
}

/** Supabase adapter. Untested against a live project in M2 — verify with your keys. */
export class SupabaseStore implements Store {
  readonly kind = "supabase" as const;
  private headers: Record<string, string>;
  constructor(private url: string, key: string, private table = "cf_records") {
    this.headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  }
  private async req(path: string, init: RequestInit = {}) {
    const r = await fetch(`${this.url}/rest/v1/${path}`, { ...init, headers: { ...this.headers, ...(init.headers as any) } });
    if (!r.ok) throw new Error(`Supabase ${r.status}: ${await r.text()}`);
    const t = await r.text();
    return t ? JSON.parse(t) : null;
  }
  async get<C extends CollectionName>(c: C, id: string) {
    const rows = await this.req(`${this.table}?collection=eq.${c}&id=eq.${encodeURIComponent(id)}&select=data`);
    return rows?.[0]?.data ?? null;
  }
  async list<C extends CollectionName>(c: C, filter?: (r: Collections[C]) => boolean) {
    const rows = (await this.req(`${this.table}?collection=eq.${c}&select=data&order=created_at.desc`)) as { data: Collections[C] }[];
    const all = rows.map((r) => r.data);
    return filter ? all.filter(filter) : all;
  }
  async put<C extends CollectionName>(c: C, rec: any) {
    const id = rec.id ?? newId();
    const full = { ...rec, id, createdAt: rec.createdAt ?? now(), updatedAt: now() };
    await this.req(`${this.table}`, {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates" },
      body: JSON.stringify({ collection: c, id, data: full, created_at: full.createdAt, updated_at: full.updatedAt }),
    });
    return full as Collections[C];
  }
  async update<C extends CollectionName>(c: C, id: string, patch: Partial<Collections[C]>) {
    const cur = await this.get(c, id);
    if (!cur) throw new Error(`${c}/${id} topilmadi`);
    return this.put(c, { ...cur, ...patch, id } as any);
  }
  async remove(c: CollectionName, id: string) {
    await this.req(`${this.table}?collection=eq.${c}&id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
  }
  async claimJob(types?: string[]) {
    // uses the cf_claim_job() SQL function from the migration (FOR UPDATE SKIP LOCKED)
    const rows = await this.req(`rpc/cf_claim_job`, { method: "POST", body: JSON.stringify({ job_types: types ?? null }) });
    return (rows?.[0]?.data as Job) ?? null;
  }
}

let singleton: Store | null = null;
export function getStore(): Store {
  if (singleton) return singleton;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  singleton = url && key ? new SupabaseStore(url, key) : new LocalStore();
  return singleton;
}

/** Put a job on the production queue. */
export async function enqueue(
  type: import("./types").JobType,
  payload: Record<string, unknown>,
  opts: { projectId?: string; notifyChatId?: number } = {},
) {
  return getStore().put("jobs", {
    type,
    status: "queued",
    payload,
    progress: 0,
    log: [],
    projectId: opts.projectId,
    notifyChatId: opts.notifyChatId,
  });
}
