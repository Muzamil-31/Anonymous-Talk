import "server-only";

import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { aiPolicy } from "../config/ai";
import { getAiConfig } from "../config/env";
import { suggestionPrompt } from "../constants/prompts";
import { generatedQuestionsSchema } from "../schemas/ai.schema";

function generationFailure(
  reason:
    | "output_truncated"
    | "timeout"
    | "provider_failure"
    | "schema_validation_failed",
) {
  if (process.env.NODE_ENV === "development") {
    console.warn("[AI suggestions]", reason);
  }

  return null;
}

// Keep the client private so callers cannot supply
// a different model or prompt.
export function createQuestionGenerator() {
  const { provider, model, apiKey } = getAiConfig();

  if (
    provider !== "openrouter" ||
    !aiPolicy.allowedModels.some((allowed) => allowed === model) ||
    aiPolicy.baseURL !== "https://openrouter.ai/api/v1"
  ) {
    throw new Error("Free routing unavailable");
  }

  const client = new OpenAI({
    baseURL: aiPolicy.baseURL,
    apiKey,
    organization: null,
    project: null,
    timeout: aiPolicy.timeoutMs,
    maxRetries: 0,
    logLevel: "off",
    fetchOptions: {
      redirect: "error",
    },
  });

  return async () => {
    const body = {
      model,
      input: suggestionPrompt,
      store: false,
      max_output_tokens: aiPolicy.maxOutputTokens,

      // Disable reasoning for simple question generation.
      reasoning: {
        effort: "none" as const,
      },

      // Enforce structured JSON output.
      text: {
        format: zodTextFormat(generatedQuestionsSchema, "feedback_questions"),
      },

      // Restrict generation to free providers.
      provider: {
        allow_fallbacks: false,
        require_parameters: true,
        max_price: {
          prompt: 0,
          completion: 0,
          request: 0,
        },
      },
    };

    const signal = AbortSignal.timeout(aiPolicy.timeoutMs);

    let response;

    try {
      response = await client.responses.create(body, {
        signal,
      });
    } catch (error) {
      const timedOut =
        signal.aborted ||
        (error instanceof Error &&
          (error.constructor.name === "APIConnectionTimeoutError" ||
            error.name === "TimeoutError"));

      return generationFailure(timedOut ? "timeout" : "provider_failure");
    }

    // Handle generation truncation.
    if (response.incomplete_details?.reason === "max_output_tokens") {
      return generationFailure("output_truncated");
    }

    // Reject incomplete or unsuccessful responses.
    if (response.status !== "completed") {
      return generationFailure("provider_failure");
    }

    // Parse and validate generated questions.
    try {
      const result = generatedQuestionsSchema.safeParse(
        JSON.parse(response.output_text),
      );

      return result.success
        ? result.data
        : generationFailure("schema_validation_failed");
    } catch {
      return generationFailure("schema_validation_failed");
    }
  };
}
