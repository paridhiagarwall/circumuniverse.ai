// Thin client for Ollama's /api/chat (https://docs.ollama.com/api/chat).
// Defaults to Ollama Cloud; point OLLAMA_BASE_URL at http://localhost:11434 to
// use a local server instead (no API key needed there).
const REQUEST_TIMEOUT_MS = 30_000;

export const isOllamaConfigured = () =>
  Boolean(process.env.OLLAMA_API_KEY || process.env.OLLAMA_BASE_URL);

export class OllamaError extends Error {}

export const ollamaChat = async ({ messages, format }) => {
  const baseUrl = (process.env.OLLAMA_BASE_URL || 'https://ollama.com').replace(/\/+$/, '');
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.OLLAMA_API_KEY) headers.Authorization = `Bearer ${process.env.OLLAMA_API_KEY}`;

  let res;
  try {
    res = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      body: JSON.stringify({
        model: process.env.OLLAMA_MODEL || 'gpt-oss:120b',
        messages,
        stream: false,
        ...(format ? { format } : {}),
        options: { temperature: 0.2 },
      }),
    });
  } catch (err) {
    throw new OllamaError(`Ollama request failed: ${err.name === 'TimeoutError' ? 'timed out' : err.message}`);
  }

  if (!res.ok) {
    // Status only — the body can echo request content or account details.
    throw new OllamaError(`Ollama responded with HTTP ${res.status}`);
  }
  const data = await res.json().catch(() => null);
  const content = data?.message?.content;
  if (typeof content !== 'string') throw new OllamaError('Ollama returned no message content');
  return content;
};
