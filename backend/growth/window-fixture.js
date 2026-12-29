// Limits count in fixed windows of the clock. A test that crosses into the next window starts a new count and fails by chance.
// Waits for the next window when less than `need` seconds remain in this one.
export async function roomInWindow(seconds, need) {
  const left = seconds - ((Date.now() / 1000) % seconds);
  if (left < need) await new Promise((done) => setTimeout(done, left * 1000 + 50));
}
