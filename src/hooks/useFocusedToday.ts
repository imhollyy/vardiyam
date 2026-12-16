import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';

/**
 * Sekme ekranları açık kaldığı için "bugün" bir kez hesaplanırsa gece yarısından sonra eskir.
 * Ekran her odaklandığında tarihi yeniden alır; değişmediyse yeniden çizim tetiklemez.
 */
export function useFocusedToday(getToday: () => string): string {
  const [today, setToday] = useState(getToday);
  useFocusEffect(
    useCallback(() => {
      const next = getToday();
      setToday((prev) => (prev === next ? prev : next));
    }, [getToday]),
  );
  return today;
}
