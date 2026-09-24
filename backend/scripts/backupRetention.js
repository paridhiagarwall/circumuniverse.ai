// Only files this script created are ever candidates for deletion.
const BACKUP_NAME = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.\d{3}Z\.dump$/;

// Returns the names to delete so that only the newest `keep` backups remain.
// The ISO timestamp in each name sorts chronologically as plain text.
export const selectBackupsToDelete = (names, keep) => {
  if (!Number.isInteger(keep) || keep < 1) {
    throw new Error('keep must be a whole number of at least 1');
  }
  const backups = names.filter((name) => BACKUP_NAME.test(name)).sort();
  return backups.slice(0, Math.max(0, backups.length - keep));
};
