'use client';

import { useState, type FormEvent } from 'react';

const inputClass = 'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2';

export default function DemoPasswordForm() {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    setMessage('');
    try {
      const response = await fetch('/api/neon-demo-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        setMessage(result?.message ?? 'Kata sandi akun demo gagal ditetapkan.');
        return;
      }
      form.reset();
      setMessage('Kata sandi tersimpan. Akun demo bisa langsung masuk.');
    } catch {
      setMessage('Layanan kata sandi belum dapat dihubungi.');
    } finally {
      setPending(false);
    }
  }

  return (
    <details className="mt-4 rounded-lg border border-slate-200 p-3">
      <summary className="cursor-pointer font-medium">Atur kata sandi akun demo</summary>
      <form className="mt-3 space-y-3 text-sm" onSubmit={submit}>
        <label className="block">Email akun demo
          <input className={inputClass} type="email" name="email" maxLength={254} required />
        </label>
        <label className="block">Kata sandi baru
          <input className={inputClass} type="password" name="password" autoComplete="new-password" minLength={12} maxLength={128} required />
        </label>
        {message && <p role="status">{message}</p>}
        <button type="submit" disabled={pending} className="rounded-lg bg-blue-600 px-3 py-2 font-medium text-white disabled:opacity-60">
          {pending ? 'Menyimpan…' : 'Simpan kata sandi'}
        </button>
      </form>
    </details>
  );
}
