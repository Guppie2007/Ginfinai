/**
 * Modelspecifieke parameters voor Workers AI. Redeneermodellen besteden hun tokenbudget aan denkwerk en geven dan een
 * leeg antwoord (gemeten bij Gemma 4: content = null, enkel `reasoning`). Dezelfde waarden horen in BERN_MODEL_OPTIONS
 * (bern/wrangler.toml) als dat model gekozen wordt.
 */
export const MODEL_OPTIONS: Record<string, Record<string, unknown>> = {
  '@cf/google/gemma-4-26b-a4b-it': { chat_template_kwargs: { enable_thinking: false } },
  // gpt-oss: het denkwerk telt mee in max_tokens (gemeten: 468 tokens voor een korte send_lead). Zonder ruimer budget kan een
  // tooloproep halverwege worden afgekapt.
  '@cf/openai/gpt-oss-120b': { reasoning: { effort: 'low' }, max_tokens: 1200 },
  '@cf/openai/gpt-oss-20b': { reasoning: { effort: 'low' }, max_tokens: 1200 },
}
