import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

// one .env for the whole monorepo (repo root)
const envFile = join(root, ".env");
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || line.trim().startsWith("#")) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined && v !== "") process.env[m[1]] = v;
  }
}
process.env.CF_DATA_DIR ??= join(root, "data");

/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  transpilePackages: ["@content-factory/schema", "@content-factory/store", "@content-factory/orchestrator", "@content-factory/render-core"],
  experimental: {
    serverComponentsExternalPackages: ["@remotion/renderer", "@remotion/bundler", "@aws-sdk/client-s3", "esbuild"],
    serverActions: { bodySizeLimit: "2mb" },
    // monorepo: trace files from the repo root; ship the template + schema source the server reads at runtime
    outputFileTracingRoot: root,
    outputFileTracingIncludes: {
      "/**": ["../../examples/**", "../../packages/schema/src/index.ts"],
    },
    // the Remotion renderer, bundler and their native binaries only run in the worker, never in web functions
    outputFileTracingExcludes: {
      "/**": [
        "../../node_modules/@remotion/renderer/**",
        "../../node_modules/@remotion/bundler/**",
        "../../node_modules/@remotion/compositor-*/**",
        "../../node_modules/@esbuild/**",
        "../../node_modules/esbuild/**",
        "../../node_modules/webpack/**",
      ],
    },
  },
  env: { CF_ADMIN_PASSWORD_SET: process.env.CF_ADMIN_PASSWORD ? "1" : "" },
  // the Remotion Player resolves media via staticFile("assets/<path>")
  async rewrites() {
    return [{ source: "/assets/:path*", destination: "/api/media/:path*" }];
  },
  webpack(config) {
    // workspace packages import "./x" from TS files
    config.resolve.extensionAlias = { ".js": [".ts", ".tsx", ".js"] };
    return config;
  },
};
