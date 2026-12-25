'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import styles from './email-address.module.css';

const labels = {
  idle: 'Copy address',
  copied: 'Copied',
  /* The clipboard can be blocked, so the address is selected instead. */
  selected: 'Selected, now press copy',
};

/* Roughly how many ems wide the address sets in Geist at this tracking, so the
   stylesheet can size it to fill the line whatever its length. Erring wide
   leaves a little room at the end rather than wrapping. */
const widthInEms = (text: string) =>
  [...text].reduce((total, character) => {
    if (/[ijl.]/.test(character)) return total + 0.2;
    if (/[frt-]/.test(character)) return total + 0.33;
    if (/[mw@A-Z]/.test(character)) return total + 0.86;
    return total + 0.54;
  }, 0);

export function EmailAddress({ email, name }: { email: string; name: string }) {
  const address = useRef<HTMLAnchorElement>(null);
  const [state, setState] = useState<keyof typeof labels>('idle');

  useEffect(() => {
    if (state === 'idle') return;
    const id = setTimeout(() => setState('idle'), 2400);
    return () => clearTimeout(id);
  }, [state]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(email);
      setState('copied');
    } catch {
      if (address.current)
        window.getSelection()?.selectAllChildren(address.current);
      setState('selected');
    }
  };

  return (
    <div
      className={styles.wrap}
      style={{ '--ems': widthInEms(email).toFixed(2) } as CSSProperties}
    >
      <a
        ref={address}
        className={styles.address}
        href={`mailto:${email}`}
        aria-label={`Email ${name} at ${email}`}
      >
        {email}
      </a>
      <button type="button" className={styles.copy} onClick={copy}>
        <span aria-live="polite">{labels[state]}</span>
      </button>
    </div>
  );
}
