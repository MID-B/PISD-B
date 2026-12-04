'use client';

import { useEffect, useRef } from 'react';

function postActivity(body: { path: string } | { heartbeat: true }) {
  return fetch('/api/neon-activity', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    keepalive: 'path' in body,
  });
}

export default function NeonPageVisit({ path }: { path: string }) {
  const lastVisit = useRef<string | null>(null);

  useEffect(() => {
    if (lastVisit.current === path) return;
    lastVisit.current = path;
    void postActivity({ path }).then((response) => {
      if (!response.ok) console.warn('Kunjungan halaman belum tercatat.');
    }).catch(() => console.warn('Kunjungan halaman belum tercatat.'));
  }, [path]);

  useEffect(() => {
    let sending = false;
    async function heartbeat() {
      if (sending || document.visibilityState !== 'visible') return;
      sending = true;
      try {
        await postActivity({ heartbeat: true });
      } catch {
        // The next heartbeat can recover from a temporary connection failure.
      } finally {
        sending = false;
      }
    }
    const interval = window.setInterval(() => { void heartbeat(); }, 20_000);
    window.addEventListener('focus', heartbeat);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', heartbeat);
    };
  }, []);

  return null;
}
