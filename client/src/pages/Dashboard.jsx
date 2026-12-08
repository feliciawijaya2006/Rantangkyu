import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, useApi } from '../lib/api';
import { dLong, rp } from '../lib/format';
import { Empty, ErrorBox, PageHead, PayChip, Quota, Skeleton, WaSheet, useToast } from '../components/ui.jsx';

export default function Dashboard() {
  const { data, loading, error, reload } = useApi('/summary');
  const toast = useToast();
  const [wa, setWa] = useState(null);

  async function seed() {
    try { await api('/seed', { method: 'POST' }); toast('Data contoh ditambahkan.'); reload(); }
    catch (e) { toast(e.message); }
  }

  if (loading) return <Skeleton />;
  if (error) return <ErrorBox error={error} retry={reload} />;

  if (data.customerCount === 0) {
    return (
      <>
        <PageHead title="Dashboard" sub={dLong(data.today)} />
        <div className="card stack">
          <p>Belum ada pelanggan.</p>
          <div className="row">
            <Link className="btn primary" to="/app/pelanggan/baru">Tambah pelanggan pertama</Link>
            <button className="btn secondary" onClick={seed}>Isi data contoh</button>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHead title="Dashboard" sub={dLong(data.today)} />
      <div className="tiles">
        <div className="card tile"><p className="muted small">Porsi dikirim hari ini</p><p className="num">{data.portions}</p><p className="muted small">{data.delivered} sudah terkirim</p></div>
        <div className="card tile"><p className="muted small">Tagihan tertunda</p><p className="num">{rp(data.pendingTotal)}</p><p className="muted small">{data.pendingCount} pelanggan</p></div>
        <div className="card tile"><p className="muted small">Omzet bulan ini</p><p className="num">{rp(data.revenue)}</p><p className="muted small">{data.activeCount} paket aktif</p></div>
      </div>
      <div className="card">
        <h2>Perlu perhatian</h2>
        {data.attention.length === 0 ? <Empty>Tidak ada yang perlu ditagih hari ini.</Empty> : (
          <div className="list">
            {data.attention.map((s) => (
              <div className="item" key={s.id}>
                <div className="grow"><Link to={`/app/pelanggan/${s.customers.id}`}><b>{s.customers.name}</b></Link></div>
                <Quota sub={s} />
                <PayChip status={s.status} />
                <button className="btn primary sm" onClick={() => setWa(s)}>Kirim tagihan</button>
              </div>
            ))}
          </div>
        )}
      </div>
      {wa && <WaSheet sub={wa} customer={wa.customers} onClose={() => setWa(null)} />}
    </>
  );
}
