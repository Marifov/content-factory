/**
 * Veo via the Gemini API (documented: models/{model}:predictLongRunning + operation polling).
 * This is the "automatic" AI Video Studio mode. Google Flow itself has no public
 * API, so Flow is supported as "Flow Assisted" (prompt pack out → result uploaded back).
 */
import { config, NotConfiguredError, ProviderError } from "../config";
import { httpJson, httpRaw, sleep } from "./http";

const key = () => {
  const k = config.veo.key();
  if (!k) throw new NotConfiguredError("Veo (Gemini API)", ["GEMINI_API_KEY"]);
  return k;
};

export interface VeoRequest {
  prompt: string;
  aspectRatio: "9:16" | "16:9";
  negativePrompt?: string;
  /** optional first frame (image-to-video) */
  image?: { bytes: Buffer; mime: string };
}

export async function veoStart(req: VeoRequest): Promise<string> {
  const instance: Record<string, unknown> = { prompt: req.prompt };
  if (req.image) instance.image = { bytesBase64Encoded: req.image.bytes.toString("base64"), mimeType: req.image.mime };
  const parameters: Record<string, unknown> = { aspectRatio: req.aspectRatio };
  if (req.negativePrompt) parameters.negativePrompt = req.negativePrompt;
  const op = await httpJson<{ name: string }>(
    "Veo",
    `${config.gemini.baseUrl()}/v1beta/models/${config.veo.model()}:predictLongRunning`,
    {
      method: "POST",
      headers: { "x-goog-api-key": key(), "Content-Type": "application/json" },
      body: JSON.stringify({ instances: [instance], parameters }),
    },
  );
  if (!op.name) throw new ProviderError("Veo", 0, "operation nomi qaytmadi");
  return op.name;
}

interface VeoOperation {
  done?: boolean;
  error?: { message: string };
  response?: { generateVideoResponse?: { generatedSamples?: { video?: { uri?: string } }[] } };
}

/** Poll until done (max ~12 min) and download the MP4 bytes. */
export async function veoWait(operationName: string, onTick?: (i: number) => void): Promise<Buffer> {
  for (let i = 0; i < 72; i++) {
    const op = await httpJson<VeoOperation>("Veo", `${config.gemini.baseUrl()}/v1beta/${operationName}`, {
      headers: { "x-goog-api-key": key() },
    });
    if (op.error) throw new ProviderError("Veo", 0, op.error.message);
    if (op.done) {
      const uri = op.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri;
      if (!uri) throw new ProviderError("Veo", 0, "video URI yo'q (kontent filtri yoki xato)");
      const r = await httpRaw("Veo download", uri, { headers: { "x-goog-api-key": key() }, timeoutMs: 300_000 });
      return Buffer.from(await r.arrayBuffer());
    }
    onTick?.(i);
    await sleep(10_000);
  }
  throw new ProviderError("Veo", 0, "kutish vaqti tugadi");
}
