import { useEffect, useState } from 'react';
import { Check, Phone } from 'lucide-react';
import { FaWhatsapp } from 'react-icons/fa';
import { api, useApi } from '../lib/api';
import { addDays, dLong, PAY_LABEL } from '../lib/format';
import { DelChip, Empty, ErrorBox, PageHead, PayChip, Skeleton, WaSheet, useMe, useToast } from '../components/ui.jsx';

export default function Today() {
  const me = useMe();
  const toast = useToast();
  const [date, setDate] = useState(me.today);
  const [tab, setTab] = useState(location.hash === '#kurir' ? 'kurir' : 'dapur');
  const [wa, setWa] = useState(null);
  const [online, setOnline] = useState(navigator.onLine);
  const { data, loading, error, reload, setData } = useApi(`/logs?date=${date}`);

  useEffect(() => {
    const on = () => { setOnline(true); reload(); }, off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, [reload]);

  const pickTab = (t) => { setTab(t); history.replaceState(null, '', '#' + t); };

  async function setStatus(log, status, msg) {
    const prev = log.status;
    setData((d) => ({ ...d, logs: d.logs.map((l) => (l.id === log.id ? { ...l, status } : l)) }));
    try {
      await api(`/logs/${log.id}`, { method: 'PUT', body: { status } });
      if (msg) toast(msg, { label: 'Urungkan', run: () => setStatus({ ...log, status }, prev) });
    } catch (e) { toast(e.message); reload(); }
  }
  async function oneOff(sub) {
    try { await api('/logs', { method: 'POST', body: { subscription_id: sub.id, date } }); toast('Ditambahkan untuk hari ini. Kuota tidak bisa kurang dari 0.'); reload(); }
    catch (e) { toast(e.message); }
  }
  const skip = (l) => setStatus(l, 'skipped', `Libur dicatat untuk ${l.subscriptions.customers.name}. Kuota tidak berkurang.`);

  if (loading) return <Skeleton />;
  if (error) return <ErrorBox error={error} retry={reload} />;

  const logs = data.logs;
  const cooking = logs.filter((l) => l.status !== 'skipped');
  const skipped = logs.filter((l) => l.status === 'skipped');
  const doneCount = cooking.filter((l) => l.status === 'delivered').length;
  const cust = (l) => l.subscriptions.customers;

  const byVariant = {};
  cooking.forEach((l) => { const v = cust(l).menu_variant; byVariant[v] = (byVariant[v] || 0) + 1; });
  const special = cooking.filter((l) => cust(l).dietary_notes);

  const routes = {};
  [...cooking].sort((a, b) => cust(a).route_order - cust(b).route_order).forEach((l) => {
    (routes[cust(l).route_name] ||= []).push(l);
  });

  return (
    <>
      <PageHead title="Hari ini" sub={dLong(date)}>
        <button className="icon-btn" aria-label="Hari sebelumnya" onClick={() => setDate(addDays(date, -1))}>‹</button>
        <input type="date" aria-label="Tanggal" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ width: 160 }} />
        <button className="icon-btn" aria-label="Hari berikutnya" onClick={() => setDate(addDays(date, 1))}>›</button>
      </PageHead>
      {!online && <p className="offline">Tidak ada koneksi. Perubahan akan gagal sampai online lagi.</p>}

      {data.exhausted.length > 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h3>Paket habis, jangan diantar dulu</h3>
          <div className="list">
            {data.exhausted.map((s) => (
              <div className="item" key={s.id}>
                <b className="grow">{s.customers.name}</b>
                <PayChip status={s.status} />
                <button className="btn primary sm" onClick={() => setWa(s)}>Kirim tagihan</button>
                <button className="btn text" onClick={() => oneOff(s)}>Antar sekali lagi</button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="tabs" role="tablist">
        {['dapur', 'kurir'].map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => pickTab(t)}>{t === 'dapur' ? 'Dapur' : 'Kurir'}</button>
        ))}
      </div>

      {tab === 'dapur' ? (
        <div className="stack">
          <div className="card">
            <p className="total">{cooking.length} porsi</p>
            <p className="muted">untuk dimasak hari ini</p>
          </div>
          <div className="card">
            <h3>Per menu</h3>
            {Object.keys(byVariant).length === 0 ? <Empty>Tidak ada pengiriman.</Empty> : (
              <div className="list">{Object.entries(byVariant).map(([v, n]) => (
                <div className="item" key={v}><span className="grow">{v}</span><b>{n}</b></div>
              ))}</div>
            )}
          </div>
          <div className="card">
            <h3>Porsi khusus</h3>
            {special.length === 0 ? <Empty>Tidak ada porsi khusus.</Empty> : (
              <div className="list">{special.map((l) => (
                <div className="item" key={l.id}>
                  <span className="grow">{cust(l).name}</span>
                  <span className="chip diet">{cust(l).dietary_notes}</span>
                </div>
              ))}</div>
            )}
          </div>
          <div className="row">
            <button className="btn secondary" onClick={() => window.print()}>Cetak daftar</button>
          </div>
        </div>
      ) : (
        <div>
          <p className="small muted">{doneCount} dari {cooking.length} terkirim</p>
          <div className="progress"><i style={{ width: cooking.length ? `${(doneCount / cooking.length) * 100}%` : 0 }} /></div>
          {cooking.length === 0 && <Empty>Tidak ada pengiriman.</Empty>}
          {Object.entries(routes).map(([route, items]) => (
            <div key={route}>
              <div className="group-h"><span>{route}</span><span className="muted">{items.length}</span></div>
              <div className="stack">
                {items.map((l) => {
                  const c = cust(l); const done = l.status === 'delivered';
                  return (
                    <div className={`card ${done ? 'done' : ''}`} key={l.id} style={{ padding: 14 }}>
                      <div className="row" style={{ flexWrap: 'nowrap' }}>
                        <button className={`check ${done ? 'on' : ''}`} aria-pressed={done} aria-label={`Terkirim: ${c.name}`}
                          onClick={() => setStatus(l, done ? 'scheduled' : 'delivered')}>
                          {done && <Check size={22} />}
                        </button>
                        <div className="grow">
                          <b>{c.name}</b> {done && <DelChip status="delivered" />}
                          <p className="small muted">{c.address}</p>
                          {c.dietary_notes && <span className="chip diet">{c.dietary_notes}</span>}
                        </div>
                        <a className="icon-btn" href={`tel:+${c.phone}`} aria-label={`Telepon ${c.name}`}><Phone size={18} /></a>
                        <a className="icon-btn" href={`https://wa.me/${c.phone}`} target="_blank" rel="noopener" aria-label={`WhatsApp ${c.name}`}><FaWhatsapp size={18} color="#25D366" /></a>
                      </div>
                      {!done && <div style={{ marginTop: 10 }}><button className="btn secondary sm" onClick={() => skip(l)}>Libur</button></div>}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
          {skipped.length > 0 && (
            <details style={{ marginTop: 24 }}>
              <summary style={{ cursor: 'pointer', fontWeight: 700, minHeight: 44 }}>Libur ({skipped.length})</summary>
              <div className="list">{skipped.map((l) => (
                <div className="item" key={l.id}>
                  <span className="grow">{cust(l).name}</span><DelChip status="skipped" />
                  <button className="btn text" onClick={() => setStatus(l, 'scheduled')}>Batalkan libur</button>
                </div>
              ))}</div>
            </details>
          )}
        </div>
      )}
      {wa && <WaSheet sub={wa} customer={wa.customers} onClose={() => setWa(null)} />}
    </>
  );
}
