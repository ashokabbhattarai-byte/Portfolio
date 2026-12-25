/* Nepal is UTC+5:45 all year round. */
const nepalOffset = 345;

const clock = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Kathmandu',
});

const plural = (count: number, unit: string) =>
  count ? `${count} ${unit}${count === 1 ? '' : 's'}` : '';

/* `visitorOffset` is Date#getTimezoneOffset, which counts minutes *behind* UTC. */
export function nepalTime(now: number, visitorOffset: number) {
  const difference = nepalOffset + visitorOffset;
  const minutes = Math.abs(difference);
  const gap = [
    plural(Math.floor(minutes / 60), 'hour'),
    plural(minutes % 60, 'minute'),
  ]
    .filter(Boolean)
    .join(' ');
  return {
    time: clock.format(now).replace(/\s/g, ' ').toLowerCase(),
    gap: gap && `${gap} ${difference > 0 ? 'ahead of' : 'behind'} you`,
  };
}
