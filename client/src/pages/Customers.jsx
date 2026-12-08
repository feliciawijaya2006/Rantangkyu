import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FaWhatsapp } from 'react-icons/fa';
import { api, useApi } from '../lib/api';
import { addDays, currentSub, DAYS, dShort, normPhone, PAY_LABEL, phoneShow, PKG, PKG_DEFAULT, rp } from '../lib/format';
import { DelChip, Empty, ErrorBox, PageHead, PayChip, Quota, Sheet, Skeleton, StateChip, WaSheet, useMe, useToast } from '../components/ui.jsx';

// ---------------- List ----------------
export function CustomerList() {
  const { biz } = useMe();
  const { data, loading, error, reload } = useApi('/customers');
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');

  const rows = useMemo(() => (data || []).map((c) => ({ c, s: currentSub(c.subscriptions) })).filter(({ c, s }) => {
    if (q && !`${c.name} ${c.phone}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (!s) return filter === 'all';
    if (filter === 'tagih') return s.state === 'active' && (s.remaining_pax <= biz.low_quota_threshold || s.status !== 'paid');
    if (filter === 'habis') return s.state === 'active' && s.remaining_pax === 0;
    if (filter === 'jeda') return s.state === 'paused';
    return true;
  }), [data, q, filter, biz]);

  if (loading) return <Skeleton />;
  if (error) return <ErrorBox error={error} retry={reload} />;

  return (
    <>
      <PageHead title="Pelanggan"><Link className="btn primary block-m" to="/app/pelanggan/baru">Tambah pelanggan</Link></PageHead>
      <div className="stack">
        <div>
          <label htmlFor="q" className="xs muted">Cari nama atau nomor</label>
          <input id="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="tabs" role="tablist">
          {[['all', 'Semua'], ['tagih', 'Perlu ditagih'], ['habis', 'Paket habis'], ['jeda', 'Dijeda']].map(([k, l]) => (
            <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}>{l}</button>
          ))}
        </div>
        {rows.length === 0 ? <div className="card"><Empty>{data.length === 0 ? 'Belum ada pelanggan.' : 'Tidak ada yang cocok.'}</Empty></div> : (
          <>
            <div className="card only-d" style={{ padding: 0 }}>
              <table className="table">
                <thead><tr><th>Nama</th><th>Paket</th><th>Kuota</th><th>Bayar</th><th>Rute</th></tr></thead>
                <tbody>{rows.map(({ c, s }) => (
                  <tr key={c.id} className="click" onClick={() => nav(`/app/pelanggan/${c.id}`)}>
                    <td><b>{c.name}</b><br /><span className="small muted">{phoneShow(c.phone)}</span></td>
                    <td>{s ? <>{PKG[s.package_type]} <StateChip state={s.state} /></> : '-'}</td>
                    <td>{s ? <Quota sub={s} /> : '-'}</td>
                    <td>{s ? <PayChip status={s.status} /> : '-'}</td>
                    <td>{c.route_name}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <div className="stack only-m">
              {rows.map(({ c, s }) => (
                <Link key={c.id} className="card" to={`/app/pelanggan/${c.id}`}>
                  <div className="row between"><b>{c.name}</b>{s && <PayChip status={s.status} />}</div>
                  <p className="small muted">{phoneShow(c.phone)} · {c.route_name}</p>
                  {s && <div style={{ marginTop: 8 }}><Quota sub={s} /></div>}
                </Link>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}

// ---------------- Create / edit ----------------
const emptyCust = { name: '', phone: '', address: '', dietary_notes: '', menu_variant: 'Reguler', route_name: 'Rute 1', route_order: 0 };

export function CustomerForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const { biz, today } = useMe();
  const nav = useNavigate();
  const toast = useToast();
  const [c, setC] = useState(emptyCust);
  const [s, setS] = useState({
    package_type: 'monthly', total_pax: 20, price: '', delivery_days: [1, 2, 3, 4, 5],
    start_date: today, status: 'unpaid', payment_due_date: addDays(today, biz.payment_due_days),
  });
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (editing) api(`/customers/${id}`).then(({ customer }) => setC({ ...emptyCust, ...customer, dietary_notes: customer.dietary_notes || '' })).catch((e) => toast(e.message));
  }, [id]);

  const setCF = (k) => (e) => setC({ ...c, [k]: e.target.value });
  const setSF = (k) => (e) => setS({ ...s, [k]: e.target.value });
  const toggleDay = (d) => setS({ ...s, delivery_days: s.delivery_days.includes(d) ? s.delivery_days.filter((x) => x !== d) : [...s.delivery_days, d].sort() });

  async function save(e) {
    e.preventDefault();
    const er = {};
    if (!c.name.trim()) er.name = 'Nama wajib diisi.';
    const p = normPhone(c.phone);
    if (p.length < 10 || p.length > 14) er.phone = 'Nomor WhatsApp harus 10 sampai 14 digit.';
    if (!c.address.trim()) er.address = 'Alamat wajib diisi.';
    if (!editing) {
      if (!(Number(s.total_pax) > 0)) er.total_pax = 'Jumlah porsi harus lebih dari 0.';
      if (s.delivery_days.length === 0) er.days = 'Pilih minimal satu hari antar.';
    }
    setErr(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const customer = { name: c.name, phone: c.phone, address: c.address, dietary_notes: c.dietary_notes, menu_variant: c.menu_variant, route_name: c.route_name, route_order: c.route_order };
      if (editing) { await api(`/customers/${id}`, { method: 'PUT', body: customer }); toast('Data pelanggan disimpan.'); nav(`/app/pelanggan/${id}`); }
      else { const created = await api('/customers', { method: 'POST', body: { customer, subscription: s } }); toast('Pelanggan disimpan.'); nav(`/app/pelanggan/${created.id}`); }
    } catch (x) { setErr({ form: x.message }); setBusy(false); }
  }

  return (
    <form onSubmit={save} noValidate>
      <PageHead title={editing ? 'Ubah pelanggan' : 'Tambah pelanggan'} />
      <div className="stack">
        <div className="card">
          <h2>Data pelanggan</h2>
          <div className="grid2">
            <div className="field"><label htmlFor="n">Nama</label><input id="n" value={c.name} onChange={setCF('name')} />{err.name && <p className="err">{err.name}</p>}</div>
            <div className="field"><label htmlFor="p">Nomor WhatsApp</label><input id="p" inputMode="tel" value={c.phone} onChange={setCF('phone')} placeholder="0812…" />{err.phone && <p className="err">{err.phone}</p>}</div>
          </div>
          <div className="field"><label htmlFor="a">Alamat pengiriman</label><input id="a" value={c.address} onChange={setCF('address')} />{err.address && <p className="err">{err.address}</p>}</div>
          <div className="field"><label htmlFor="d">Catatan diet atau alergi (opsional)</label><input id="d" value={c.dietary_notes} onChange={setCF('dietary_notes')} /></div>
          <div className="grid2">
            <div className="field"><label htmlFor="m">Varian menu</label><input id="m" list="variants" value={c.menu_variant} onChange={setCF('menu_variant')} /><datalist id="variants"><option>Reguler</option><option>Diet</option><option>Vegetarian</option></datalist></div>
            <div className="grid2">
              <div className="field"><label htmlFor="r">Rute</label><input id="r" value={c.route_name} onChange={setCF('route_name')} /></div>
              <div className="field"><label htmlFor="ro">Urutan di rute</label><input id="ro" type="number" min="0" value={c.route_order} onChange={setCF('route_order')} /></div>
            </div>
          </div>
        </div>

        {!editing && (
          <div className="card">
            <h2>Paket langganan</h2>
            <div className="pkgs" role="radiogroup" aria-label="Tipe paket">
              {Object.entries(PKG).map(([k, l]) => (
                <button type="button" key={k} role="radio" aria-checked={s.package_type === k} className={`pkg ${s.package_type === k ? 'on' : ''}`}
                  onClick={() => setS({ ...s, package_type: k, total_pax: PKG_DEFAULT[k] })}><b>{l}</b></button>
              ))}
            </div>
            <div className="grid2">
              <div className="field"><label htmlFor="tp">Jumlah porsi</label><input id="tp" type="number" min="1" value={s.total_pax} onChange={setSF('total_pax')} />{err.total_pax && <p className="err">{err.total_pax}</p>}</div>
              <div className="field"><label htmlFor="pr">Harga paket (Rp)</label><input id="pr" type="number" min="0" inputMode="numeric" value={s.price} onChange={setSF('price')} /></div>
            </div>
            <div className="field">
              <label>Hari antar</label>
              <div className="days">{DAYS.map((d, i) => (
                <button type="button" key={d} aria-pressed={s.delivery_days.includes(i)} className={`day ${s.delivery_days.includes(i) ? 'on' : ''}`} onClick={() => toggleDay(i)}>{d}</button>
              ))}</div>
              {err.days && <p className="err">{err.days}</p>}
            </div>
            <div className="grid2">
              <div className="field"><label htmlFor="sd">Tanggal mulai</label><input id="sd" type="date" value={s.start_date} onChange={setSF('start_date')} /></div>
              <div className="field"><label htmlFor="st">Status bayar</label>
                <select id="st" value={s.status} onChange={setSF('status')}><option value="paid">Lunas</option><option value="unpaid">Belum bayar</option></select></div>
            </div>
            {s.status === 'unpaid' && <div className="field"><label htmlFor="due">Jatuh tempo bayar</label><input id="due" type="date" value={s.payment_due_date} onChange={setSF('payment_due_date')} /></div>}
          </div>
        )}
        {err.form && <p className="err">{err.form}</p>}
        <div className="savebar">
          <button className="btn primary" disabled={busy}>{editing ? 'Simpan perubahan' : 'Simpan pelanggan'}</button>
          <button type="button" className="btn secondary" onClick={() => nav(-1)}>Batal</button>
        </div>
      </div>
    </form>
  );
}

// ---------------- Detail ----------------
export function CustomerDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { biz } = useMe();
  const { data, loading, error, reload } = useApi(`/customers/${id}`);
  const [wa, setWa] = useState(false);
  const [range, setRange] = useState(null);

  if (loading) return <Skeleton />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const { customer: c, subscriptions, logs } = data;
  const s = currentSub(subscriptions);

  const run = async (fn, msg) => { try { await fn(); if (msg) toast(msg); reload(); } catch (e) { toast(e.message); } };
  const markPaid = () => run(() => api(`/subscriptions/${s.id}`, { method: 'PUT', body: { status: 'paid' } }), 'Ditandai lunas.');
  const togglePause = () => run(() => api(`/subscriptions/${s.id}`, { method: 'PUT', body: { state: s.state === 'paused' ? 'active' : 'paused' } }), s.state === 'paused' ? 'Langganan dilanjutkan.' : 'Langganan dijeda.');
  const renew = () => run(() => api('/subscriptions', { method: 'POST', body: {
    customer_id: c.id, package_type: s.package_type, total_pax: s.total_pax, price: s.price,
    delivery_days: s.delivery_days, status: 'unpaid',
  } }), 'Paket baru dibuat. Menunggu pembayaran.');
  const endPkg = () => confirm('Akhiri paket ini?') && run(() => api(`/subscriptions/${s.id}`, { method: 'PUT', body: { state: 'ended' } }), 'Paket diakhiri.');
  const remove = async () => {
    if (!confirm('Hapus pelanggan ini? Riwayat pengiriman ikut terhapus.')) return;
    try { await api(`/customers/${c.id}`, { method: 'DELETE' }); toast('Pelanggan dihapus.'); nav('/app/pelanggan'); } catch (e) { toast(e.message); }
  };
  const setLog = (log, status) => run(() => api(`/logs/${log.id}`, { method: 'PUT', body: { status } }));

  return (
    <>
      <PageHead title={c.name} sub={`${phoneShow(c.phone)} · ${c.route_name}`}>
        {s && <button className="btn primary" onClick={() => setWa(true)}>Kirim tagihan</button>}
        <a className="btn secondary" href={`https://wa.me/${c.phone}`} target="_blank" rel="noopener"><FaWhatsapp size={18} color="#25D366" /> WhatsApp</a>
      </PageHead>
      <div className="stack">
        <div className="card">
          <h2>Paket aktif</h2>
          {!s ? <Empty>Belum ada paket.</Empty> : (
            <div className="stack">
              <div className="row">
                <b>{PKG[s.package_type]}</b> <StateChip state={s.state} /> <PayChip status={s.status} />
                <span className="muted">{rp(s.price)}</span>
                {s.payment_due_date && s.status !== 'paid' && <span className="small muted">Jatuh tempo {dShort(s.payment_due_date)}</span>}
              </div>
              <Quota sub={s} />
              <div className="row">
                {s.status !== 'paid' && <button className="btn primary sm" onClick={markPaid}>Tandai lunas</button>}
                {s.state !== 'ended' && <button className="btn secondary sm" onClick={togglePause}>{s.state === 'paused' ? 'Lanjutkan' : 'Dijeda'}</button>}
                {s.state !== 'ended' && <button className="btn secondary sm" onClick={() => setRange({ from: '', to: '' })}>Libur beberapa hari</button>}
                <button className="btn secondary sm" onClick={renew}>Perpanjang paket</button>
                {s.state !== 'ended' && <button className="btn text" onClick={endPkg}>Akhiri paket</button>}
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <h2>Riwayat pengiriman</h2>
          {logs.length === 0 ? <Empty>Belum ada pengiriman.</Empty> : (
            <div className="list">{logs.map((l) => (
              <div className="item" key={l.id}>
                <span className="grow">{dShort(l.date)}</span>
                <DelChip status={l.status} />
                <select aria-label={`Ubah status ${l.date}`} value={l.status} onChange={(e) => setLog(l, e.target.value)} style={{ width: 150 }}>
                  <option value="scheduled">Dijadwalkan</option><option value="delivered">Terkirim</option><option value="skipped">Libur</option>
                </select>
              </div>
            ))}</div>
          )}
        </div>

        <div className="card">
          <h2>Data pelanggan</h2>
          <div className="stack small">
            <p><span className="muted">Alamat: </span>{c.address}</p>
            <p><span className="muted">Diet: </span>{c.dietary_notes || '-'}</p>
            <p><span className="muted">Menu: </span>{c.menu_variant}</p>
          </div>
          <div className="row" style={{ marginTop: 16 }}>
            <Link className="btn secondary" to={`/app/pelanggan/${c.id}/ubah`}>Ubah data</Link>
            <button className="btn danger" onClick={remove}>Hapus pelanggan</button>
          </div>
        </div>
      </div>

      {wa && <WaSheet sub={s} customer={c} onClose={() => setWa(false)} />}
      {range && (
        <Sheet title="Libur beberapa hari" onClose={() => setRange(null)}>
          <div className="stack">
            <div className="field"><label htmlFor="f">Dari tanggal</label><input id="f" type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></div>
            <div className="field"><label htmlFor="t">Sampai tanggal</label><input id="t" type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></div>
            <p className="small muted">Hanya hari antar yang dicatat libur, maksimal 31 hari. Kuota tidak berkurang.</p>
            <button className="btn primary" disabled={!range.from || !range.to} onClick={() => run(async () => { await api('/logs/skip', { method: 'POST', body: { subscription_id: s.id, from: range.from, to: range.to } }); setRange(null); }, 'Libur dicatat.')}>Catat libur</button>
          </div>
        </Sheet>
      )}
    </>
  );
}
