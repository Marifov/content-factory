import { providerStatus } from "@content-factory/orchestrator";
import { getStore } from "@content-factory/store";
import { ok } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET() {
  return ok({ providers: providerStatus(), store: getStore().kind });
}
