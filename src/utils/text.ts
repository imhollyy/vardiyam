/** Türkçe büyük harf: i → İ, ı → I. RN textTransform ve toUpperCase() bunu yanlış yapar. */
export function trUpper(text: string): string {
  return text.replace(/i/g, 'İ').replace(/ı/g, 'I').toUpperCase();
}

/** "YYYY-MM-DD" → 0=Pazar … 6=Cumartesi (cihaz saat diliminden bağımsız). */
export function weekdayOfLocalDate(localDate: string): number {
  const [y, m, d] = localDate.split('-').map(Number);
  return new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1)).getUTCDay();
}
