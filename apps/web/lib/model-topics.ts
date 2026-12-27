import type { CatalogModelItem } from "@matrix-base/schemas";

export const MODEL_TOPICS = [
  "openai",
  "google",
  "anthropic",
  "xai",
  "meta",
  "moonshot",
  "deepseek",
  "z-ai",
  "minimax",
  "alibaba",
  "thinking-machines",
  "bytedance",
  "mistral",
  "nvidia",
  "tencent",
] as const;

export type ModelTopic = (typeof MODEL_TOPICS)[number];

export interface ModelTopicMeta {
  label: string;
  accent: string;
  badgeClass: string;
  cardClass: string;
  chatUrl: string;
}

export const MODEL_TOPIC_META: Record<ModelTopic, ModelTopicMeta> = {
  openai: {
    label: "OpenAI",
    accent: "#10A37F",
    badgeClass: "bg-[#10A37F]/12 text-[#10A37F] border-[#10A37F]/25",
    cardClass: "hover:border-[#10A37F]/50",
    chatUrl: "https://chatgpt.com",
  },
  google: {
    label: "Google",
    accent: "#4285F4",
    badgeClass: "bg-[#4285F4]/12 text-[#4285F4] border-[#4285F4]/25",
    cardClass: "hover:border-[#4285F4]/50",
    chatUrl: "https://gemini.google.com",
  },
  anthropic: {
    label: "Anthropic",
    accent: "#D97757",
    badgeClass: "bg-[#D97757]/12 text-[#D97757] border-[#D97757]/25",
    cardClass: "hover:border-[#D97757]/50",
    chatUrl: "https://claude.ai",
  },
  meta: {
    label: "Meta",
    accent: "#0668E1",
    badgeClass: "bg-[#0668E1]/12 text-[#0668E1] border-[#0668E1]/25",
    cardClass: "hover:border-[#0668E1]/50",
    chatUrl: "https://www.meta.ai",
  },
  moonshot: {
    label: "Moonshot AI",
    accent: "#6366F1",
    badgeClass: "bg-[#6366F1]/12 text-[#6366F1] border-[#6366F1]/25",
    cardClass: "hover:border-[#6366F1]/50",
    chatUrl: "https://www.kimi.com",
  },
  deepseek: {
    label: "DeepSeek",
    accent: "#4D6BFE",
    badgeClass: "bg-[#4D6BFE]/12 text-[#4D6BFE] border-[#4D6BFE]/25",
    cardClass: "hover:border-[#4D6BFE]/50",
    chatUrl: "https://chat.deepseek.com",
  },
  "z-ai": {
    label: "Z.AI",
    accent: "#3B82F6",
    badgeClass: "bg-[#3B82F6]/12 text-[#3B82F6] border-[#3B82F6]/25",
    cardClass: "hover:border-[#3B82F6]/50",
    chatUrl: "https://chat.z.ai",
  },
  minimax: {
    label: "MiniMax",
    accent: "#F23F5D",
    badgeClass: "bg-[#F23F5D]/12 text-[#F23F5D] border-[#F23F5D]/25",
    cardClass: "hover:border-[#F23F5D]/50",
    chatUrl: "https://chat.minimax.io",
  },
  xai: {
    label: "xAI",
    accent: "#111827",
    badgeClass: "bg-foreground/10 text-foreground border-foreground/20",
    cardClass: "hover:border-foreground/50",
    chatUrl: "https://grok.com",
  },
  alibaba: {
    label: "Alibaba",
    accent: "#FF6A00",
    badgeClass: "bg-[#FF6A00]/12 text-[#FF6A00] border-[#FF6A00]/25",
    cardClass: "hover:border-[#FF6A00]/50",
    chatUrl: "https://chat.qwen.ai",
  },
  "thinking-machines": {
    label: "Thinking Machines",
    accent: "#111827",
    badgeClass: "bg-foreground/10 text-foreground border-foreground/20",
    cardClass: "hover:border-foreground/50",
    chatUrl: "https://thinkingmachines.ai",
  },
  bytedance: {
    label: "ByteDance",
    accent: "#325AB4",
    badgeClass: "bg-[#325AB4]/12 text-[#325AB4] border-[#325AB4]/25",
    cardClass: "hover:border-[#325AB4]/50",
    chatUrl: "https://www.doubao.com",
  },
  mistral: {
    label: "Mistral AI",
    accent: "#FA520F",
    badgeClass: "bg-[#FA520F]/12 text-[#FA520F] border-[#FA520F]/25",
    cardClass: "hover:border-[#FA520F]/50",
    chatUrl: "https://chat.mistral.ai",
  },
  nvidia: {
    label: "NVIDIA",
    accent: "#76B900",
    badgeClass: "bg-[#76B900]/12 text-[#76B900] border-[#76B900]/25",
    cardClass: "hover:border-[#76B900]/50",
    chatUrl: "https://build.nvidia.com",
  },
  tencent: {
    label: "Tencent",
    accent: "#0052D9",
    badgeClass: "bg-[#0052D9]/12 text-[#0052D9] border-[#0052D9]/25",
    cardClass: "hover:border-[#0052D9]/50",
    chatUrl: "https://yuanbao.tencent.com",
  },
};

const DEVELOPER_ALIASES: Record<ModelTopic, readonly string[]> = {
  openai: ["openai"],
  google: ["google", "google deepmind", "deepmind"],
  anthropic: ["anthropic"],
  meta: ["meta", "meta ai"],
  moonshot: ["moonshot", "moonshot ai", "kimi"],
  deepseek: ["deepseek"],
  "z-ai": ["z.ai", "z-ai", "zhipu", "zhipu ai", "智谱"],
  minimax: ["minimax", "mini-max", "稀宇"],
  xai: ["xai", "x.ai", "grok"],
  alibaba: ["alibaba", "qwen", "tongyi", "阿里", "通义"],
  "thinking-machines": [
    "thinking machines",
    "thinking-machines",
    "thinking machines lab",
    "inkling",
  ],
  bytedance: ["bytedance", "doubao", "seed", "字节", "豆包"],
  mistral: ["mistral", "mistral ai"],
  nvidia: ["nvidia", "nemotron"],
  tencent: ["tencent", "hunyuan", "腾讯", "混元"],
};

export function isModelTopic(value: string): value is ModelTopic {
  return (MODEL_TOPICS as readonly string[]).includes(value);
}

export function filterModelsByTopic(
  items: readonly CatalogModelItem[],
  topic: ModelTopic,
): CatalogModelItem[] {
  const aliases = DEVELOPER_ALIASES[topic];
  return items.filter(({ model }) => {
    const developer = model.developer.trim().toLowerCase();
    const slug = model.slug.trim().toLowerCase();
    return aliases.some(
      (alias) =>
        developer === alias ||
        developer.startsWith(`${alias} `) ||
        developer.includes(alias) ||
        slug.startsWith(`${alias}-`),
    );
  });
}
