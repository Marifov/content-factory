import type { TimelineInput } from "@content-factory/schema";

export type Mode = "STANDARD" | "PRO" | "CINEMA";
/** news & medical content must be approved by a human before it can be published */
export type Category = "general" | "news" | "medical" | "ads" | "education";
export const NEEDS_APPROVAL: Category[] = ["news", "medical"];

export interface Base {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface Script {
  hook: string;
  concept: string;
  scenes: { id: string; voice: string; visual: string; onScreenText?: string; durationHint?: number }[];
  cta?: string;
  /** which provider produced it */
  source: string;
}

export interface Project extends Base {
  title: string;
  brandId?: string;
  format: "9:16" | "1:1" | "16:9";
  mode: Mode;
  category: Category;
  brief: string;
  /** target length in seconds */
  targetSeconds: number;
  status: "draft" | "generating" | "ready" | "rendering" | "rendered" | "failed";
  script?: Script;
  /** current timeline (validated). Every change also creates a Revision. */
  timeline?: TimelineInput;
  referenceAssetId?: string;
  referenceAnalysis?: ReferenceAnalysis;
  approval: { required: boolean; approved: boolean; by?: string; at?: string; note?: string };
  lastRenderJobId?: string;
  publishedAt?: string;
  telegramChatId?: number;
}

export interface Revision extends Base {
  projectId: string;
  kind: "timeline" | "script";
  source: "ai" | "user" | "template";
  note: string;
  data: unknown;
}

export interface Brand extends Base {
  name: string;
  logoAssetId?: string;
  colors: { primary: string; accent: string; text: string; background: string[] };
  font: "Inter Display" | "Montserrat";
  intro?: string;
  outro?: string;
  voice: { engine: "espeak-ng" | "voicelab" | "none"; voiceId?: string; speed: number };
  phones: string[];
  visualStandards: string;
  /** facts a human confirmed. The AI is told to use ONLY these as factual claims about the brand. */
  approvedFacts: string[];
  contentExamples: string[];
}

export type AssetSource = "upload" | "veo" | "flow-assisted" | "openai-image" | "tts" | "render" | "reference";

export interface Asset extends Base {
  name: string;
  /** path relative to the assets root: "<assetId>/<file>" */
  path: string;
  mime: string;
  size: number;
  kind: "video" | "image" | "audio" | "other";
  source: AssetSource;
  brandId?: string;
  projectId?: string;
  /** generations never overwrite: they point at what they were made from */
  parentAssetId?: string;
  prompt?: string;
  durationSec?: number;
}

export interface Template extends Base {
  name: string;
  description: string;
  format: "9:16" | "1:1" | "16:9";
  timeline: TimelineInput;
  builtIn: boolean;
}

export type JobType = "render" | "ai-generate" | "ai-edit" | "veo" | "openai-image" | "reference" | "tts" | "publish";

export interface Job extends Base {
  type: JobType;
  status: "queued" | "running" | "done" | "failed" | "cancelled";
  projectId?: string;
  payload: Record<string, unknown>;
  progress: number;
  log: string[];
  result?: Record<string, unknown>;
  error?: string;
  startedAt?: string;
  finishedAt?: string;
  /** Telegram chat to notify when finished */
  notifyChatId?: number;
  notified?: boolean;
}

export interface ChatMessage extends Base {
  threadId: string;
  role: "user" | "assistant";
  content: string;
  provider?: string;
}

export interface ReferenceAnalysis {
  /** measured locally with ffmpeg — always available */
  measured: {
    durationSec: number;
    cuts: number[];
    avgShotSec: number;
    shotsPerMinute: number;
    dominantColors: string[];
    loudnessLUFS?: number;
    width?: number;
    height?: number;
  };
  /** semantic analysis by Gemini — only when GEMINI_API_KEY is set */
  semantic?: Record<string, unknown>;
  semanticError?: string;
}

export interface Collections {
  projects: Project;
  revisions: Revision;
  brands: Brand;
  assets: Asset;
  templates: Template;
  jobs: Job;
  chats: ChatMessage;
}
export type CollectionName = keyof Collections;
