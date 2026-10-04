import { apiFetch } from './api';

// Starts a request before the screen that needs it has mounted, so it runs while
// the page is still waiting on something else (for example "who am I?"), and
// hands the same in-flight request over when the screen asks. The API is slow to
// answer, so overlapping these requests is most of the time saved on first load.
// A prefetched answer is used once and only while fresh; anything else falls back
// to a normal request, so this can never show stale data or break a screen.
const MAX_AGE_MS = 15_000;
const pending = new Map();

export const startPrefetch = (path) => {
  if (pending.has(path)) return;
  const promise = apiFetch(path);
  promise.catch(() => {}); // a failed prefetch is retried by the real request
  pending.set(path, { promise, at: Date.now() });
};

export const takePrefetched = (path) => {
  const entry = pending.get(path);
  pending.delete(path);
  if (entry && Date.now() - entry.at < MAX_AGE_MS) {
    // If the prefetch failed, fall back to a fresh request instead of failing.
    return entry.promise.catch(() => apiFetch(path));
  }
  return apiFetch(path);
};
