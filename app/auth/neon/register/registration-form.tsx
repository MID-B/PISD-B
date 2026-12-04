'use client';

import { useState, type FormEvent } from 'react';

const inputClass = 'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2';

export default function RegistrationForm({ departments, positions }: {
  departments: { id: string; name: string }[];
  positions: { id: string; title: string; department_id: string | null; is_global: boolean }[];
}) {
  const [department, setDepartment] = useState('');
  const [position, setPosition] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const availablePositions = positions.filter((item) => item.is_global || item.department_id === department);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    setMessage('');
    try {
      const response = await fetch('/api/neon-register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage(result?.message ?? 'Registrasi gagal.');
        return;
      }
      setMessage(`Akun terdaftar. Employee ID ${result.employeeId}. Untuk akun demo, tetapkan kata sandi di halaman login Neon.`);
      form.reset();
      setDepartment('');
      setPosition('');
    } catch {
      setMessage('Registrasi belum dapat dihubungi.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block">Nama lengkap<input className={inputClass} name="fullName" maxLength={100} required /></label>
      <label className="block">Email<input className={inputClass} name="email" type="email" maxLength={254} required /></label>
      <label className="block">Nomor telepon<input className={inputClass} name="phone" type="tel" required /></label>
      <label className="block">Status pekerjaan
        <select className={inputClass} name="employmentStatus" required>
          <option value="">Pilih status</option>
          <option value="probation">Probation</option><option value="permanent">Permanent</option>
        </select>
      </label>
      <label className="block">Departemen
        <select className={inputClass} name="departmentId" value={department} required
          onChange={(event) => { setDepartment(event.target.value); setPosition(''); }}>
          <option value="">Pilih departemen</option>
          {departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <label className="block">Posisi
        <select className={inputClass} name="positionId" value={position} required disabled={!department}
          onChange={(event) => setPosition(event.target.value)}>
          <option value="">Pilih posisi</option>
          {availablePositions.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
      </label>
      {message && <p role="status">{message}</p>}
      <button disabled={pending} className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-60">
        {pending ? 'Memproses…' : 'Daftarkan'}
      </button>
    </form>
  );
}
