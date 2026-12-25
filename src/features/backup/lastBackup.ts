export const BACKUP_STALE_DAYS = 30;

export type LastBackupInfo = { label: string; stale: boolean; days: number | null };

/** "Son yedek" satırı için metin ve hatırlatma durumu. */
export function describeLastBackup(lastBackupAt: string | null, nowMs: number): LastBackupInfo {
  if (!lastBackupAt) return { label: 'Henüz yedek almadın', stale: true, days: null };
  const ts = Date.parse(lastBackupAt);
  if (Number.isNaN(ts)) return { label: 'Henüz yedek almadın', stale: true, days: null };
  const days = Math.max(0, Math.floor((nowMs - ts) / 86_400_000));
  const label = days === 0 ? 'Son yedek: bugün' : days === 1 ? 'Son yedek: dün' : `Son yedek: ${days} gün önce`;
  return { label, stale: days >= BACKUP_STALE_DAYS, days };
}

/** Yedek dosyası adı: mesai-pusulasi-2026-12-25.vdybackup (yerel tarih). */
export function backupFileName(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `mesai-pusulasi-${y}-${m}-${d}-${hh}${mm}.vdybackup`;
}
