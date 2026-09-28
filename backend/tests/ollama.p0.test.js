import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ollamaChat, OllamaError } from '../utils/ollama.js';

const ok = (content) => ({ ok: true, status: 200, json: async () => ({ message: { content } }) });
const fail = (status) => ({ ok: false, status, json: async () => ({}) });
const FORMAT = { type: 'object' };
const bodyOf = (call) => JSON.parse(call[1].body);

describe('SNE-TC-1106: ollamaChat retries transient upstream failures once', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('OLLAMA_API_KEY', 'test-key');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('returns the first response without retrying when it succeeds', async () => {
    fetchMock.mockResolvedValueOnce(ok('hi'));
    expect(await ollamaChat({ messages: [], format: FORMAT })).toBe('hi');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(bodyOf(fetchMock.mock.calls[0]).format).toEqual(FORMAT);
  });

  it('retries once after an HTTP 500, and the retry omits the structured format', async () => {
    fetchMock.mockResolvedValueOnce(fail(500)).mockResolvedValueOnce(ok('recovered'));
    expect(await ollamaChat({ messages: [], format: FORMAT })).toBe('recovered');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(bodyOf(fetchMock.mock.calls[1])).not.toHaveProperty('format');
  });

  it('retries after a network error and after HTTP 429', async () => {
    fetchMock.mockRejectedValueOnce(new Error('socket hang up')).mockResolvedValueOnce(ok('a'));
    expect(await ollamaChat({ messages: [] })).toBe('a');
    fetchMock.mockResolvedValueOnce(fail(429)).mockResolvedValueOnce(ok('b'));
    expect(await ollamaChat({ messages: [] })).toBe('b');
  });

  it('gives up after one retry', async () => {
    fetchMock.mockResolvedValue(fail(503));
    await expect(ollamaChat({ messages: [] })).rejects.toBeInstanceOf(OllamaError);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not retry a 4xx such as a bad API key', async () => {
    fetchMock.mockResolvedValue(fail(401));
    await expect(ollamaChat({ messages: [] })).rejects.toThrow('HTTP 401');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
