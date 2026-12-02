import type { Skill } from "@/types/chat";

/**
 * Static model/skill catalogs. The web reference injects skills platform-side and
 * hardcodes the model ("gpt-4.1") — there is no REST endpoint for either, so a
 * static module is the minimal consistent option. Edit these lists to match the
 * backend deployment.
 */
export interface ModelOption {
  id: string;
  name: string;
  provider: string;
}

export const MODELS: ModelOption[] = [
  { id: "gpt-4.1", name: "GPT-4.1", provider: "openai" },
];

export const DEFAULT_MODEL = MODELS[0].id;

export const SKILLS: Skill[] = [
  {
    name: "last30days",
    version: "3.27.1",
    description:
      "Research what people actually say about any topic in the last 30 days. Pulls posts and engagement from Reddit, X, YouTube, TikTok, Hacker News, Polymarket, GitHub, and the web.",
    source: "https://github.com/mvanhorn/last30days-skill",
  },
];
