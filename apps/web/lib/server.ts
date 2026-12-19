import "server-only";
import { NextResponse } from "next/server";
import { getStore, seed } from "@content-factory/store";
import { NotConfiguredError } from "@content-factory/orchestrator";
import { TimelineValidationError } from "@content-factory/schema";
import { join, resolve } from "node:path";

export const REPO_ROOT = resolve(process.cwd(), "../..");

let seeded = false;
export async function db() {
  const s = getStore();
  if (!seeded) {
    seeded = true;
    await seed(REPO_ROOT).catch((e) => console.error("[seed]", e));
  }
  return s;
}

export function ok(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function fail(e: unknown, status?: number) {
  if (e instanceof TimelineValidationError) return NextResponse.json({ error: e.message, issues: e.issues }, { status: 422 });
  if (e instanceof NotConfiguredError) return NextResponse.json({ error: e.message, notConfigured: e.vars }, { status: 503 });
  const msg = e instanceof Error ? e.message : String(e);
  return NextResponse.json({ error: msg }, { status: status ?? 400 });
}

export async function body<T = any>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new Error("so'rov tanasi JSON emas");
  }
}

export const dataPath = (...p: string[]) => join(process.env.CF_DATA_DIR ?? join(REPO_ROOT, "data"), ...p);
