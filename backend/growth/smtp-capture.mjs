import net from 'node:net';
import { mkdir, lstat, realpath, open, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const LIMIT = 64 * 1024;
export async function startCapture({ port = 0, directory } = {}) {
  if (!Number.isInteger(port) || port < 0 || port > 65535 || typeof directory !== 'string' || !directory) throw Error('Invalid capture configuration');
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const stat = await lstat(directory);
  if (!stat.isDirectory() || stat.isSymbolicLink() || stat.uid !== process.getuid() || (stat.mode & 0o777) !== 0o700) throw Error('Capture directory must be private (0700)');
  const dir = await realpath(directory);
  const sockets = new Set();
  const server = net.createServer(socket => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => {});
    socket.setTimeout(10000, () => socket.destroy());
    let buffer = Buffer.alloc(0), data = false, greeted = false, sender = false, recipients = 0, lines = [], size = 0;
    let chain = Promise.resolve();
    const reply = text => socket.write(text + '\r\n');
    const reset = () => { data = false; sender = false; recipients = 0; lines = []; size = 0; };
    reply('220 localhost capture');
    async function line(raw) {
      const text = raw.toString('utf8');
      if (data) {
        if (text === '.') {
          const path = join(dir, `${randomUUID()}.eml`);
          const file = await open(path, 'wx', 0o600);
          try { await file.writeFile(Buffer.concat(lines)); await file.sync(); }
          catch (error) { await unlink(path).catch(() => {}); throw error; }
          finally { await file.close(); }
          reset(); reply('250 captured'); return;
        }
        const unstuffed = raw[0] === 46 ? raw.subarray(1) : raw;
        size += unstuffed.length + 2;
        if (size > LIMIT) { reply('552 Message too large'); socket.end(); return; }
        lines.push(unstuffed, Buffer.from('\r\n')); return;
      }
      if (/^(EHLO|HELO) \S+$/i.test(text)) { reset(); greeted = true; reply('250-localhost\r\n250 SIZE 65536'); }
      else if (/^MAIL FROM:<[^<>\r\n]*>(?: SIZE=\d+)?$/i.test(text) && greeted) { reset(); sender = true; reply('250 OK'); }
      else if (/^RCPT TO:<[^<>\s]+@[^<>\s]+>$/i.test(text) && sender && recipients < 100) { recipients++; reply('250 OK'); }
      else if (/^DATA$/i.test(text) && sender && recipients) { data = true; reply('354 End with dot'); }
      else if (/^RSET$/i.test(text)) { reset(); reply('250 OK'); }
      else if (/^NOOP$/i.test(text)) reply('250 OK');
      else if (/^QUIT$/i.test(text)) socket.end('221 Bye\r\n');
      else reply('503 Unsupported command or sequence');
    }
    socket.on('data', chunk => {
      socket.pause();
      chain = chain.then(async () => {
        buffer = Buffer.concat([buffer, chunk]);
        let end;
        while ((end = buffer.indexOf('\r\n')) !== -1 && !socket.writableEnded) {
          if (end > LIMIT) { reply('552 Line too large'); socket.end(); break; }
          const raw = buffer.subarray(0, end); buffer = buffer.subarray(end + 2);
          await line(raw);
        }
        if (buffer.length > LIMIT) { reply('552 Line too large'); socket.end(); }
        if (!socket.writableEnded) socket.resume();
      }).catch(() => socket.destroy());
    });
  });
  await new Promise((ok, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', ok); });
  return { server, port: server.address().port, directory: dir, close: () => new Promise((ok, reject) => { for (const socket of sockets) socket.destroy(); server.close(error => error ? reject(error) : ok()); }) };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startCapture({ port: Number(process.env.SMTP_PORT ?? 2525), directory: process.env.SMTP_CAPTURE_DIR }).then(capture => {
    console.log(`Capture listening on 127.0.0.1:${capture.port}`);
    for (const signal of ['SIGINT','SIGTERM']) process.once(signal, () => { capture.close().catch(() => { process.exitCode = 1; }); });
  }).catch(() => { console.error('Capture unavailable'); process.exitCode = 1; });
}
