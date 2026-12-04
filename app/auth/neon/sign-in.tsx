'use client';

import { createAuthClient } from '@neon/auth/next';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

const auth = createAuthClient();

export default function NeonSignIn({ signedIn, reset = false }: { signedIn: boolean; reset?: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [mode, setMode] = useState<'login' | 'request' | 'activate'>(reset ? 'request' : 'login');
  const [email, setEmail] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setMessage('');

    try {
      const normalizedEmail = email.trim().toLowerCase();
      if (!signedIn && mode === 'request') {
        const response = await fetch('/api/auth/email-otp/request-password-reset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: normalizedEmail }),
        });
        if (!response.ok) {
          setMessage('Kode belum bisa dikirim. Coba lagi nanti.');
          return;
        }
        setEmail(normalizedEmail);
        setMode('activate');
        return;
      }

      if (!signedIn && mode === 'activate') {
        const { error } = await auth.emailOtp.resetPassword({
          email: normalizedEmail,
          otp: String(form.get('otp')).trim(),
          password: String(form.get('password')),
        });
        if (error) {
          setMessage('Kata sandi gagal diperbarui. Periksa kodenya atau minta kode baru.');
          return;
        }
        setMode('login');
        setMessage('Kata sandi sudah diperbarui. Silakan masuk.');
        return;
      }

      const result = signedIn ? await auth.signOut() : await auth.signIn.email({
        email: normalizedEmail,
        password: String(form.get('password')),
      });

      if (result.error) {
        setMessage(signedIn ? 'Gagal keluar. Coba lagi.' : 'Gagal masuk. Periksa email, kata sandi, dan status verifikasi akun.');
        return;
      }
      router.refresh();
    } catch {
      setMessage('Neon Auth belum dapat dihubungi. Coba lagi.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form key={mode} onSubmit={submit} className="mt-5 space-y-4">
      {!signedIn && (
        <>
          <label className="block">Email
            <input name="email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} readOnly={mode === 'activate'} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" />
          </label>
          {mode === 'activate' && (
            <>
              <p className="text-sm text-slate-600">Jika email terdaftar, kode akan dikirim ke email ini.</p>
              <label className="block">Kode verifikasi
                <input name="otp" inputMode="numeric" autoComplete="one-time-code" required className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
            </>
          )}
          {mode === 'request' && <p className="text-sm text-slate-600">Untuk akun demo, minta Tim IT menetapkan kata sandi.</p>}
          {mode !== 'request' && (
            <label className="block">{mode === 'activate' ? 'Kata sandi baru' : 'Kata sandi'}
              <input name="password" type="password" autoComplete={mode === 'activate' ? 'new-password' : 'current-password'} minLength={mode === 'activate' ? 8 : undefined} required className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" />
            </label>
          )}
        </>
      )}
      {message && <p role="status" className="text-sm text-slate-700">{message}</p>}
      <button type="submit" disabled={pending} className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white disabled:opacity-60">
        {pending ? 'Memproses…' : signedIn ? 'Keluar' : mode === 'request' ? 'Kirim kode' : mode === 'activate' ? 'Simpan kata sandi' : 'Masuk'}
      </button>
      {!signedIn && (
        <div className="flex flex-wrap gap-4 text-sm text-blue-700">
          <button type="button" disabled={pending} onClick={() => { setMessage(''); setMode(mode === 'login' ? 'request' : 'login'); }}>
            {mode === 'login' ? 'Aktivasi atau lupa kata sandi' : 'Kembali ke login'}
          </button>
          {mode === 'activate' && (
            <button type="button" disabled={pending} onClick={() => { setMessage(''); setMode('request'); }}>Minta kode baru</button>
          )}
        </div>
      )}
    </form>
  );
}
