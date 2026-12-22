import { useEffect, useState } from 'react';
import { dayKey } from './dates';

const CHECK_MS = 5000;
const MINUTE_MS = 60000;

function useTicking<T extends string | number>(read: () => T): T {
  const [value, setValue] = useState(read);
  useEffect(() => {
    const t = setInterval(() => setValue(read()), CHECK_MS);
    return () => clearInterval(t);
  }, [read]);
  return value;
}

const currentMinute = () => Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;
const currentDay = () => dayKey();

export const useMinute = () => useTicking(currentMinute);
export const useDayKey = () => useTicking(currentDay);
