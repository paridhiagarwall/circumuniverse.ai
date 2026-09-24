import { describe, it, expect } from 'vitest';
import { selectBackupsToDelete } from '../scripts/backupRetention.js';

const name = (day, hh = '20') => `2026-09-${day}T${hh}-00-01.123Z.dump`;

describe('SNE-TC-0962: backup retention picks only old dumps to delete', () => {
  it('keeps the newest N and deletes the rest, oldest first', () => {
    const names = [name('03'), name('01'), name('04'), name('02')];
    expect(selectBackupsToDelete(names, 2)).toEqual([name('01'), name('02')]);
  });

  it('deletes nothing when there are N or fewer backups', () => {
    expect(selectBackupsToDelete([name('01'), name('02')], 2)).toEqual([]);
    expect(selectBackupsToDelete([name('01')], 30)).toEqual([]);
    expect(selectBackupsToDelete([], 30)).toEqual([]);
  });

  it('never selects the newest backup', () => {
    const names = [name('01'), name('02'), name('03')];
    expect(selectBackupsToDelete(names, 1)).not.toContain(name('03'));
  });

  it('ignores files it did not create', () => {
    const names = ['notes.txt', '.emptyFolderPlaceholder', 'manual-2026.dump', name('01'), name('02')];
    expect(selectBackupsToDelete(names, 1)).toEqual([name('01')]);
  });

  it('refuses an invalid keep value instead of deleting everything', () => {
    for (const bad of [0, -1, 1.5, NaN, Infinity]) {
      expect(() => selectBackupsToDelete([name('01')], bad)).toThrow(/at least 1/);
    }
  });
});
