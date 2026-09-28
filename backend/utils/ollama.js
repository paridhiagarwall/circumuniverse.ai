// Thin client for Ollama's /api/chat (https://docs.ollama.com/api/chat).
// Defaults to Ollama Cloud; point OLLAMA_BASE_URL at http://localhost:11434 to
// use a local server instead (no API key needed there).
const REQUEST_TIMEOUT_MS = 30_000;

export const isOllamaConfigured = () =>
  Boolean(process.env.OLLAMA_API_KEY || process.env.OLLAMA_BASE_URL);

export class OllamaError extends Error {}

const RETRY_DELAY_MS = 800;

// Network failure, timeout, rate limit or upstream 5xx — worth one more try.
// Anything else (bad key, malformed request) fails the same way every time.
const isRetryable = (err) => err.retryable === true;

const requestOnce = async ({ messages, format }) => {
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
    const error = new OllamaError(`Ollama request failed: ${err.name === 'TimeoutError' ? 'timed out' : err.message}`);
    error.retryable = true;
    throw error;
  }

  if (!res.ok) {
    // Status only — the body can echo request content or account details.
    const error = new OllamaError(`Ollama responded with HTTP ${res.status}`);
    error.retryable = res.status === 429 || res.status >= 500;
    throw error;
  }
  const data = await res.json().catch(() => null);
  const content = data?.message?.content;
  if (typeof content !== 'string') throw new OllamaError('Ollama returned no message content');
  return content;
};

// One retry on a transient failure. The retry drops the structured-output
// `format`: if that constraint is what tripped the upstream error, the plain
// request succeeds, and the caller's parser already accepts unformatted text.
export const ollamaChat = async ({ messages, format }) => {
  try {
    return await requestOnce({ messages, format });
  } catch (err) {
    if (!isRetryable(err)) throw err;
    console.warn(`Ollama transient failure (${err.message}), retrying once`);
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    return requestOnce({ messages });
  }
};
