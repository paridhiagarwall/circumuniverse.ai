import { open, lstat } from 'node:fs/promises';
import { constants } from 'node:fs';
import { isAbsolute, join } from 'node:path';
export async function publishPaymentHealth(directory) {
  if (!directory) return;
  if (!isAbsolute(directory)) throw Error('Invalid payment health directory');
  const dir = await lstat(directory);
  if (!dir.isDirectory() || dir.isSymbolicLink() || dir.uid !== process.getuid() || (dir.mode & 0o777) !== 0o700) throw Error('Private payment health directory required');
  const file = await open(join(directory, 'heartbeat'), constants.O_CREAT | constants.O_WRONLY | constants.O_NOFOLLOW, 0o600);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.uid !== process.getuid() || (stat.mode & 0o777) !== 0o600 || stat.nlink !== 1) throw Error('Invalid payment health file');
    await file.truncate(0);
    await file.writeFile('ok\n');
  } finally { await file.close(); }
}
