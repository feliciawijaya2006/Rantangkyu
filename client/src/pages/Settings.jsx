import { useState } from 'react';
import { api } from '../lib/api';
import { supabase } from '../lib/supabase';
import { PageHead, useMe, useToast } from '../components/ui.jsx';

export default function SettingsPage() {
  const { biz, email, reloadMe } = useMe();
  const toast = useToast();
  const [f, setF] = useState({
    name: biz.name, bank_name: biz.bank_name || '', account_number: biz.account_number || '', account_holder: biz.account_holder || '',
    timezone: biz.timezone, low_quota_threshold: biz.low_quota_threshold, payment_due_days: biz.payment_due_days,
  });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function save(e) {
    e.preventDefault();
    if (!f.name.trim()) return setErr('Nama usaha wajib diisi.');
    setErr('');
    try { await api('/business', { method: 'PUT', body: f }); await reloadMe(); toast('Pengaturan disimpan.'); }
    catch (x) { setErr(x.message); }
  }
  async function clearDemo() {
    if (!confirm('Hapus semua data contoh?')) return;
    try { await api('/seed', { method: 'DELETE' }); toast('Data contoh dihapus.'); } catch (x) { toast(x.message); }
  }

  return (
    <>
      <PageHead title="Pengaturan" sub={email} />
      <form className="stack" onSubmit={save} noValidate>
        <div className="card">
          <div className="field"><label htmlFor="nm">Nama usaha</label><input id="nm" value={f.name} onChange={set('name')} /></div>
          <div className="grid2">
            <div className="field"><label htmlFor="bk">Bank</label><input id="bk" value={f.bank_name} onChange={set('bank_name')} /></div>
            <div className="field"><label htmlFor="ac">Nomor rekening</label><input id="ac" inputMode="numeric" value={f.account_number} onChange={set('account_number')} /></div>
          </div>
          <div className="field"><label htmlFor="ah">Atas nama</label><input id="ah" value={f.account_holder} onChange={set('account_holder')} /></div>
          <div className="grid2">
            <div className="field"><label htmlFor="tz">Zona waktu</label>
              <select id="tz" value={f.timezone} onChange={set('timezone')}>
                <option>Asia/Jakarta</option><option>Asia/Makassar</option><option>Asia/Jayapura</option>
              </select></div>
            <div className="field"><label htmlFor="lq">Batas kuota rendah</label><input id="lq" type="number" min="0" value={f.low_quota_threshold} onChange={set('low_quota_threshold')} /></div>
          </div>
          <div className="field"><label htmlFor="pd">Jatuh tempo bayar (hari)</label><input id="pd" type="number" min="0" value={f.payment_due_days} onChange={set('payment_due_days')} /></div>
          {err && <p className="err">{err}</p>}
          <button className="btn primary">Simpan pengaturan</button>
        </div>
        <div className="card row between">
          <span>Data contoh</span>
          <button type="button" className="btn secondary" onClick={clearDemo}>Hapus data contoh</button>
        </div>
        <div><button type="button" className="btn secondary" onClick={() => supabase.auth.signOut()}>Keluar</button></div>
      </form>
    </>
  );
}
