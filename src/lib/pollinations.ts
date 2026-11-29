// Keyless fallback LLM (Pollinations text API — no key needed).
// Used only when no Qwen API key is set, so the demo still works for
// anyone who installs the APK. Verified 29 Nov 2026: a GET returns the
// answer as plain text. Prompts are kept short because they travel in the URL.

import { POLLINATIONS_TEXT_URL } from './config.js';

const MAX_PROMPT_CHARS = 6000;

export async function askPollinations(prompt: string): Promise<string> {
  const trimmed = prompt.length > MAX_PROMPT_CHARS ? prompt.slice(0, MAX_PROMPT_CHARS) : prompt;
  const url = `${POLLINATIONS_TEXT_URL}/${encodeURIComponent(trimmed)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'text/plain' },
      signal: controller.signal,
    });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`Pollinations ${res.status}: ${text.slice(0, 200)}`);
    }
    return text.trim();
  } finally {
    clearTimeout(timer);
  }
}
