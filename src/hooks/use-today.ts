import { useEffect, useState } from 'react';

export function useToday() {
  const [today, setToday] = useState(() => new Date());

  useEffect(() => {
    const midnight = new Date(today);
    midnight.setHours(24, 0, 0, 0);
    const timer = window.setTimeout(() => setToday(new Date()), Math.max(0, midnight.getTime() - Date.now()));
    return () => window.clearTimeout(timer);
  }, [today]);

  return today;
}
