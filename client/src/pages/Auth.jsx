import { useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';


// Turns a Supabase auth error into a message that says what is actually wrong.
function explain(error, signup) {
  const code = error.code || '';
  const msg = (error.message || '').toLowerCase();
  if (code === 'user_already_exists' || msg.includes('already registered')) return 'Email ini sudah terdaftar. Silakan masuk.';
  if (code === 'weak_password' || msg.includes('password')) return 'Kata sandi terlalu lemah. Pakai minimal 8 karakter dengan huruf dan angka.';
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || msg.includes('rate limit')) return 'Terlalu banyak percobaan. Tunggu beberapa menit, lalu coba lagi.';
  if (code === 'signup_disabled') return 'Pendaftaran dimatikan di Supabase (Authentication > Sign In / Providers).';
  if (code === 'email_address_invalid' || msg.includes('invalid email')) return 'Alamat email tidak diterima. Coba email lain.';
  if (code === 'invalid_credentials' || msg.includes('invalid login')) return 'Email atau kata sandi salah.';
  if (code === 'email_not_confirmed') return 'Email belum dikonfirmasi. Cek kotak masuk kamu.';
  if (msg.includes('failed to fetch') || msg.includes('networkerror') || error.status === 0) return 'Tidak bisa terhubung ke Supabase. Periksa VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY di Vercel, lalu deploy ulang.';
  return (signup ? 'Pendaftaran gagal: ' : 'Gagal masuk: ') + error.message;
}

export default function Auth({ mode }) {
  const signup = mode === 'signup';
  const [f, setF] = useState({ business: '', email: '', password: '' });
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    const er = {};
    if (signup && !f.business.trim()) er.business = 'Nama usaha wajib diisi.';
    if (!f.email.includes('@')) er.email = 'Masukkan email yang valid.';
    if (f.password.length < 8) er.password = 'Kata sandi minimal 8 karakter.';
    setErr(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    const res = signup
      ? await supabase.auth.signUp({ email: f.email, password: f.password, options: { data: { business_name: f.business.trim() } } })
      : await supabase.auth.signInWithPassword({ email: f.email, password: f.password });
    setBusy(false);
    if (res.error) {
      setErr({ form: explain(res.error, signup) });
    } else if (signup && !res.data.session) {
      setInfo('Akun dibuat. Cek email untuk konfirmasi, lalu masuk.');
    }
  }

  async function forgot() {
    if (!f.email.includes('@')) return setErr({ email: 'Isi email dulu.' });
    await supabase.auth.resetPasswordForEmail(f.email);
    setInfo('Tautan reset kata sandi dikirim ke email kamu.');
  }

  return (
    <div className="auth">
      <form className="card" onSubmit={submit} noValidate>
        <div className="brand" style={{ padding: 0, marginBottom: 4 }}><b>Rantang</b><span>Ku</span></div>
        <h1 style={{ marginBottom: 20 }}>{signup ? 'Buat akun' : 'Masuk'}</h1>
        {signup && (
          <div className="field">
            <label htmlFor="biz">Nama usaha</label>
            <input id="biz" value={f.business} onChange={set('business')} autoComplete="organization" />
            {err.business && <p className="err">{err.business}</p>}
          </div>
        )}
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" type="email" value={f.email} onChange={set('email')} autoComplete="email" />
          {err.email && <p className="err">{err.email}</p>}
        </div>
        <div className="field">
          <label htmlFor="pw">Kata sandi</label>
          <input id="pw" type="password" value={f.password} onChange={set('password')} autoComplete={signup ? 'new-password' : 'current-password'} />
          {err.password && <p className="err">{err.password}</p>}
        </div>
        {err.form && <p className="err" style={{ marginBottom: 12 }}>{err.form}</p>}
        {info && <p className="small" style={{ marginBottom: 12 }}>{info}</p>}
        <button className="btn primary" style={{ width: '100%' }} disabled={busy}>{signup ? 'Buat akun' : 'Masuk'}</button>
        <p className="small muted" style={{ marginTop: 16 }}>
          {signup ? <>Sudah punya akun? <Link to="/masuk">Masuk</Link></> : (
            <>Belum punya akun? <Link to="/daftar">Daftar</Link> · <a href="#lupa" onClick={(e) => { e.preventDefault(); forgot(); }}>Lupa kata sandi?</a></>
          )}
        </p>
      </form>
    </div>
  );
}
