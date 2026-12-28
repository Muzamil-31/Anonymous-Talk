import { z } from "zod";

export const suggestionRequestSchema = z.strictObject({});

// Constrain the words that can reach visitors, even if a provider ignores
// the prompt. Each topic group forms one complete question.
export const generatedQuestionsSchema = z.strictObject({
  memory: z.strictObject({
    opening: z.enum([
      "What do you remember most about", "What made you smile during", "What did you enjoy about",
      "What surprised you during", "What stands out to you about", "What did you learn during",
    ]),
    topic: z.enum([
      "a recent celebration", "a favourite trip", "a day with friends", "a creative project",
      "our first conversation", "a time we laughed together", "our last chat",
      "a day we spent together", "a challenge we tackled together", "a quiet weekend",
      "your first week learning a new skill", "a day you felt proud of yourself",
    ]),
  }),
  curiosity: z.strictObject({
    opening: z.enum([
      "What would you like to learn about", "What interests you most about", "What would you enjoy exploring in",
      "What have you always wanted to ask me about", "What sparks your curiosity about",
      "What would you like us to discover together about",
    ]),
    topic: z.enum([
      "music", "photography", "nature", "cooking", "storytelling", "science",
      "our shared interests", "my favourite books", "the music I love", "my creative projects",
      "the world of animation", "the night sky", "the art of conversation", "your favourite hobby",
    ]),
  }),
  appreciation: z.strictObject({
    opening: z.enum([
      "What do you value most in", "What qualities do you admire in", "What inspires you about",
      "What is something you admire about", "What do you appreciate most about",
      "What small kindness do you remember from",
    ]),
    topic: z.enum([
      "a good friend", "a helpful teammate", "a thoughtful mentor", "a creative community",
      "me", "someone who makes you laugh", "a friend who listens", "someone you look up to",
      "a patient teacher", "someone who encourages you", "a welcoming neighbour", "a trusted friend",
    ]),
  }),
});

const question = z.string().trim().min(10).max(150).regex(/^[^<>?\r\n]+\?$/)
  .refine((value) => value.split(/\s+/).length <= 15, "Questions must contain at most 15 words.");

export const questionListSchema = z.array(question).length(3).refine((questions) =>
  new Set(questions.map((item) => item.toLowerCase().replace(/\s+/g, " "))).size === 3,
);

export const suggestionResponseSchema = z.strictObject({
  questions: questionListSchema,
  source: z.enum(["ai", "fallback"]),
});
