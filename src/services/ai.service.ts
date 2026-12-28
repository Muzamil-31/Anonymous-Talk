import "server-only";

import { aiPolicy } from "../config/ai";
import { fallbackQuestions } from "../constants/fallback-questions";
import { createQuestionGenerator } from "../lib/openai";
import { enforceLimit, reserveDailyQuota } from "../lib/rate-limit";
import { questionListSchema } from "../schemas/ai.schema";
import { ApiError } from "../utils/api-error";

const fallback = { questions: fallbackQuestions, source: "fallback" } as const;

export async function suggestQuestions(visitor: string) {
  let failure = "configuration_error";
  try {
    const generate = createQuestionGenerator();
    // Reserve before dispatch. Failed calls count too. No database means no AI.
    failure = "quota_check_failed";
    const scope = "feedback-suggestions";
    await enforceLimit({ scope, subject: visitor, maximum: aiPolicy.minuteVisitor, seconds: 60 });
    await enforceLimit({ scope, maximum: aiPolicy.minuteGlobal, seconds: 60 });
    await reserveDailyQuota(scope, visitor, aiPolicy.dailyVisitor, aiPolicy.dailyGlobal);

    failure = "provider_failure";
    const result = await generate();
    if (!result) return fallback;
    failure = "schema_validation_failed";
    const questions = [result.memory, result.curiosity, result.appreciation]
      .map(({ opening, topic }) => opening + " " + topic + "?");
    return { questions: questionListSchema.parse(questions), source: "ai" as const };
  } catch (error) {
    if (process.env.NODE_ENV === "development") {
      const exhausted = failure === "quota_check_failed" && error instanceof ApiError &&
        (("code" in error && error.code === "RATE_LIMITED") || error.message === "RATE_LIMITED");
      console.warn("[AI suggestions]", exhausted ? "quota_exhausted" : failure);
    }
    return fallback;
  }
}
