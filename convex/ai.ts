'use node';
// The one place the app talks to OpenAI: a structured answer, shaped and checked by a zod schema.
// Every failure (no key, refusal, rate limit, outage) comes back as null, so suggestions can
// always fall back to doing it by hand.
import OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';
import type { z } from 'zod/v4';

/** A fast model suits short, structured suggestions; set OPENAI_MODEL on the deployment to change it. */
const DEFAULT_MODEL = 'gpt-5.4-mini';

export const aiAvailable = () => !!process.env.OPENAI_API_KEY;

export async function structured<S extends z.ZodType>(schema: S, name: string, instructions: string, input: string): Promise<z.infer<S> | null> {
  if (!aiAvailable()) return null;
  const client = new OpenAI();
  try {
    const response = await client.responses.parse({
      model: process.env.OPENAI_MODEL || DEFAULT_MODEL,
      instructions,
      input,
      text: { format: zodTextFormat(schema, name) },
    });
    // Null when the model refused or the answer didn't fit the schema.
    return (response.output_parsed as z.infer<S> | null) ?? null;
  } catch (e) {
    if (e instanceof OpenAI.RateLimitError) console.warn(`${name}: rate limited`);
    else if (e instanceof OpenAI.APIError) console.error(`${name}: ${e.status}`, e.message);
    else console.error(`${name} failed`, e);
    return null;
  }
}
