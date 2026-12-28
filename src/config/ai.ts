import "server-only";

const defaultModel = "openrouter/free";

export const aiPolicy = {
  provider: "openrouter",
  baseURL: "https://openrouter.ai/api/v1",
  model: defaultModel,
  allowedModels: [defaultModel, "nvidia/nemotron-3.5-super-vl:free"],
  timeoutMs: 30_000,
  maxOutputTokens: 1_024,
  dailyGlobal: 40,
  dailyVisitor: 5,
  minuteGlobal: 10,
  minuteVisitor: 3,
} as const;
