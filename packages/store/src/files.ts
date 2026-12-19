/**
 * Media files. Originals are written once and never modified; every generation
 * or render becomes a NEW asset (optionally pointing to its parent).
 * Local disk always; Cloudflare R2 mirror when R2_* env vars are set.
 */
import { copyFileSync, createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import type { Asset, AssetSource } from "./types";
import { dataDir, getStore, newId } from "./store";

export const assetsRoot = () => {
  const d = join(dataDir(), "assets");
  mkdirSync(d, { recursive: true });
  return d;
};
export const rendersRoot = () => {
  const d = join(dataDir(), "renders");
  mkdirSync(d, { recursive: true });
  return d;
};

const MIME: Record<string, string> = {
  ".mp4": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm", ".mkv": "video/x-matroska",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif",
  ".wav": "audio/wav", ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".ogg": "audio/ogg", ".aac": "audio/aac",
};
export function mimeOf(name: string) {
  return MIME[extname(name).toLowerCase()] ?? "application/octet-stream";
}
export function kindOf(mime: string): Asset["kind"] {
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("audio/")) return "audio";
  return "other";
}

/** keep letters (any script), digits, dot, dash, underscore */
export function safeName(name: string) {
  const base = basename(name).normalize("NFC").replace(/[^\p{L}\p{N}._-]+/gu, "_").replace(/^\.+/, "");
  return (base || "file").slice(0, 120);
}

export interface NewAsset {
  name: string;
  source: AssetSource;
  brandId?: string;
  projectId?: string;
  parentAssetId?: string;
  prompt?: string;
  durationSec?: number;
}

export async function saveAssetBytes(bytes: Uint8Array, meta: NewAsset): Promise<Asset> {
  const id = newId();
  const name = safeName(meta.name);
  const dir = join(assetsRoot(), id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), bytes);
  return registerAsset(id, name, meta);
}

export async function saveAssetFile(srcPath: string, meta: NewAsset): Promise<Asset> {
  const id = newId();
  const name = safeName(meta.name);
  const dir = join(assetsRoot(), id);
  mkdirSync(dir, { recursive: true });
  copyFileSync(srcPath, join(dir, name));
  return registerAsset(id, name, meta);
}

async function registerAsset(id: string, name: string, meta: NewAsset): Promise<Asset> {
  const path = `${id}/${name}`;
  const full = join(assetsRoot(), path);
  const mime = mimeOf(name);
  const asset = await getStore().put("assets", {
    id,
    name: meta.name,
    path,
    mime,
    size: statSync(full).size,
    kind: kindOf(mime),
    source: meta.source,
    brandId: meta.brandId,
    projectId: meta.projectId,
    parentAssetId: meta.parentAssetId,
    prompt: meta.prompt,
    durationSec: meta.durationSec,
  });
  await mirrorToR2(path, full, mime).catch((e) => console.error("[r2]", e.message));
  return asset;
}

export function assetFile(a: Pick<Asset, "path">) {
  const f = join(assetsRoot(), a.path);
  if (!existsSync(f)) throw new Error(`asset fayli yo'q: ${a.path}`);
  return f;
}

// ── Cloudflare R2 (S3-compatible) ──
export function r2Configured() {
  return !!(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET);
}

export async function mirrorToR2(key: string, file: string, contentType: string) {
  if (!r2Configured()) return;
  const { S3Client, PutObjectCommand } = await import("@aws-sdk/client-s3");
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! },
  });
  await client.send(
    new PutObjectCommand({ Bucket: process.env.R2_BUCKET!, Key: key, Body: createReadStream(file), ContentType: contentType }),
  );
}
