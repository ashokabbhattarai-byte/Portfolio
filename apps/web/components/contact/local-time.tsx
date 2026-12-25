'use client';

import { useSyncExternalStore } from 'react';
import { nepalTime } from '@/lib/nepal-time';

const subscribe = (update: () => void) => {
  const id = setInterval(update, 5000);
  return () => clearInterval(id);
};
const currentMinute = () => Math.floor(Date.now() / 60_000);

/* The page is prerendered, so the server cannot know the time. It leaves the
   line blank at full height and the browser fills it in. */
export function LocalTime({ city }: { city: string }) {
  const minute = useSyncExternalStore(subscribe, currentMinute, () => 0);
  if (!minute) return <span>&nbsp;</span>;
  const now = minute * 60_000;
  const { time, gap } = nepalTime(now, new Date(now).getTimezoneOffset());
  return (
    <span>
      It is {time} in {city}
      {gap ? `, ${gap}` : ''}.
    </span>
  );
}
