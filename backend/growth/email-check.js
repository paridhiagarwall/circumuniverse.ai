import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, readFile, stat, rm, chmod } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';
import { once } from 'node:events';
import { sendCapturedMail } from './email.js';
import { startCapture } from './smtp-capture.mjs';
const job = () => ({ id: randomUUID(), message: { email: 'original@example.test', token: 'a'.repeat(64) } });
const env = { NODE_ENV: 'test', GROWTH_EMAIL_MODE: 'smtp_capture', SMTP_HOST: '127.0.0.1', SMTP_PORT: '2525' };
const external = { ...env, GROWTH_EMAIL_MODE: 'smtp_test', SMTP_HOST: 'smtp.example.test', SMTP_PORT: '587', SMTP_USER: 'test-user', SMTP_PASS: 'test-password', SMTP_FROM: 'sender@example.test', GROWTH_SMTP_TEST_RECIPIENT: 'controlled@example.test' };
function fake(seen = []) { return { async sendMail(mail) { seen.push(mail); return { messageId: mail.messageId, accepted: mail.envelope.to, rejected: [] }; } }; }
test('stable IDs and purpose-limited plaintext; no arbitrary headers or recipients', async () => {
  const seen = [], transport = fake(seen), input = job();
  for (const purpose of [undefined, 'recover', 'confirm', 'invite']) {
    input.message.purpose = purpose;
    input.message.bcc = 'unwanted@example.test';
    const result = await sendCapturedMail(input, { env, transport });
    assert.equal(result.messageId, `<growth-${input.id}@growth.local>`);
    assert.equal(seen.at(-1).messageId, result.messageId);
    assert.ok(seen.at(-1).text.includes(input.message.token));
    assert.equal(seen.at(-1).bcc, undefined);
    await sendCapturedMail(input, { env: { ...env, GROWTH_SITE_URL: 'https://growth.example.test' }, transport });
    const link = seen.at(-1).text.match(/https:\S+/)[0];
    assert.match(link, /^https:\/\/growth\.example\.test\/app\/#\/[a-z-]+$/);
    assert.equal(seen.at(-1).html, undefined);
  }
});
test('a notice about an existing account carries no token', async () => {
  const seen = [], input = { id: randomUUID(), message: { email: 'known@example.test', purpose: 'exists' } };
  await sendCapturedMail(input, { env, transport: fake(seen) });
  assert.match(seen[0].text, /already has an account/);
  assert.doesNotMatch(seen[0].text, /token|undefined/);
  await assert.rejects(sendCapturedMail({ ...input, message: { ...input.message, token: 'a'.repeat(64) } }, { env, transport: fake(seen) }));
});
test('external test forces both header and envelope recipients', async () => {
  const seen = [];
  for (const port of ['465','587']) {
    await sendCapturedMail(job(), { env: { ...external, SMTP_PORT: port }, transport: fake(seen) });
    assert.equal(seen.at(-1).to, external.GROWTH_SMTP_TEST_RECIPIENT);
    assert.deepEqual(seen.at(-1).envelope, { from: external.SMTP_FROM, to: [external.GROWTH_SMTP_TEST_RECIPIENT] });
    assert.ok(!JSON.stringify(seen.at(-1)).includes('original@example.test'));
  }
});
test('disabled, invalid or incomplete configuration fails before transport invocation', async () => {
  let calls = 0;
  const transport = { sendMail() { calls++; throw Error('must not send'); } };
  for (const bad of [{}, { ...env, GROWTH_EMAIL_MODE: 'local' }, { ...env, NODE_ENV: 'production' }, { ...env, SMTP_HOST: 'localhost' }, { ...env, SMTP_PORT: '0' }, { ...env, SMTP_USER: 'user' }, ...['SMTP_HOST','SMTP_USER','SMTP_PASS','SMTP_FROM','GROWTH_SMTP_TEST_RECIPIENT'].map(key => ({ ...external, [key]: '' })), { ...external, SMTP_PORT: '25' }, { ...external, SMTP_HOST: 'smtp://host' }, { ...external, SMTP_FROM: 'a@example.test\r\nBcc: x@example.test' }]) {
    await assert.rejects(sendCapturedMail(job(), { env: bad, transport }));
  }
  for (const patch of [{ email: 'a@example.test,b@example.test' }, { email: 'a@example.test\n' }, { token: 'x' }, { purpose: 'marketing' }]) {
    const input = job(); Object.assign(input.message, patch);
    await assert.rejects(sendCapturedMail(input, { env, transport }));
  }
  await assert.rejects(sendCapturedMail({ ...job(), id: 'header\r\n' }, { env, transport }));
  assert.equal(calls, 0);
});
test('rejections, ID mismatches and transport failures are not delivery success', async () => {
  for (const result of [{}, { messageId: 'wrong', accepted: ['original@example.test'] }, { accepted: [] }]) {
    await assert.rejects(sendCapturedMail(job(), { env, transport: { sendMail: async () => result } }));
  }
  await assert.rejects(sendCapturedMail(job(), { env, transport: { sendMail: async () => { throw Error('offline'); } } }));
});
test('real Nodemailer loopback capture preserves Message-ID and private permissions', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'growth-smtp-'));
  let capture;
  try {
    capture = await startCapture({ directory });
    assert.equal(capture.server.address().address, '127.0.0.1');
    const input = job();
    const result = await sendCapturedMail(input, { env: { ...env, SMTP_PORT: String(capture.port) } });
    const files = await readdir(directory);
    assert.equal(files.length, 1);
    const path = join(directory, files[0]), raw = await readFile(path, 'utf8');
    assert.ok(raw.includes(`Message-ID: ${result.messageId}\r\n`));
    assert.ok(raw.includes(input.message.token));
    assert.equal((await stat(path)).mode & 0o777, 0o600);
    assert.equal((await stat(directory)).mode & 0o777, 0o700);
  } finally { await capture?.close(); await rm(directory, { recursive: true, force: true }); }
});
async function smtp(port) {
  const socket = net.connect(port, '127.0.0.1');
  let buffer = '', waiting;
  socket.setEncoding('utf8');
  socket.on('data', chunk => { buffer += chunk; waiting?.(); });
  await once(socket, 'connect');
  async function reply() {
    for (;;) {
      const match = buffer.match(/(?:^|\r\n)\d{3} [^\r\n]*\r\n/);
      if (match) { const end = match.index + match[0].length; const result = buffer.slice(0,end); buffer = buffer.slice(end); return result; }
      await new Promise(resolve => { waiting = resolve; }); waiting = undefined;
    }
  }
  await reply();
  return { socket, async command(text) { socket.write(text + '\r\n'); return reply(); } };
}
test('capture handles ordering, dot stuffing, size limits and unsafe directory denial', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'growth-smtp-'));
  let capture, client;
  try {
    capture = await startCapture({ directory }); client = await smtp(capture.port);
    assert.match(await client.command('DATA'), /^503/);
    await client.command('EHLO localhost');
    assert.match(await client.command('AUTH PLAIN anything'), /^503/);
    assert.match(await client.command('STARTTLS'), /^503/);
    await client.command('MAIL FROM:<a@example.test>'); await client.command('RCPT TO:<b@example.test>'); await client.command('DATA');
    assert.match(await client.command('Subject: Test\r\n\r\n..dot\r\n.'), /^250/);
    const files = await readdir(directory);
    assert.ok((await readFile(join(directory, files[0]), 'utf8')).includes('\r\n.dot\r\n'));
    await client.command('MAIL FROM:<a@example.test>'); await client.command('RCPT TO:<b@example.test>'); await client.command('DATA');
    assert.match(await client.command('x'.repeat(65537)), /^552/);
    assert.equal((await readdir(directory)).length, 1);
    await chmod(directory, 0o755);
    await assert.rejects(startCapture({ directory }));
  } finally { client?.socket.destroy(); await capture?.close(); await rm(directory, { recursive: true, force: true }); }
});
