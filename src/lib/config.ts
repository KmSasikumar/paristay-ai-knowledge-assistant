// App configuration: endpoints, model names, and environment keys.
// No secret values live here — the Qwen API key is either baked in by the
// build (EXPO_PUBLIC_QWEN_API_KEY) or pasted by the user in Settings.

export const QWEN_BASE_URL =
  'https://ap-southeast-1.maas.qwencloudapi.com/compatible-mode/v1';
export const QWEN_CHAT_MODEL = 'qwen3.8-flash';
export const QWEN_EMBED_MODEL = 'qwen3.7-text-embedding';
export const POLLINATIONS_TEXT_URL = 'https://text.pollinations.ai';

/** Key baked into the build, if the builder set one. Normally empty. */
export function qwenApiKeyFromEnv(): string | undefined {
  const key = process.env.EXPO_PUBLIC_QWEN_API_KEY;
  return key && key.trim() ? key.trim() : undefined;
}
