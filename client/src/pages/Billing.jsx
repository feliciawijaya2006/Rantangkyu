import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, useApi } from '../lib/api';
import { dShort, PKG, rp } from '../lib/format';
import { Empty, ErrorBox, PageHead, PayChip, Quota, Skeleton, WaSheet, useToast } from '../components/ui.jsx';

export default function Billing() {
  const { data, loading, error, reload } = useApi('/subscriptions');
  const toast = useToast();
  const [tab, setTab] = useState(null);
  const [wa, setWa] = useState(null);

  const count = (st) => (data || []).filter((s) => s.status === st).length;
  useEffect(() => { if (data && tab === null) setTab(count('overdue') ? 'overdue' : 'unpaid'); }, [data]);

  if (loading || tab === null) return error ? <ErrorBox error={error} retry={reload} /> : <Skeleton />;
  if (error) return <ErrorBox error={error} retry={reload} />;

  const rows = data.filter((s) => s.status === tab);
  const markPaid = async (s) => {
    try { await api(`/subscriptions/${s.id}`, { method: 'PUT', body: { status: 'paid' } }); toast(`${s.customers.name} ditandai lunas.`); reload(); }
    catch (e) { toast(e.message); }
  };

  return (
    <>
      <PageHead title="Tagihan" />
      <div className="tabs" role="tablist">
        {[['unpaid', 'Belum bayar'], ['overdue', 'Jatuh tempo'], ['paid', 'Lunas']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l} ({count(k)})</button>
        ))}
      </div>
      <div className="card">
        {rows.length === 0 ? <Empty>Tidak ada tagihan di sini.</Empty> : (
          <div className="list">{rows.map((s) => (
            <div className="item" key={s.id}>
              <div className="grow">
                <Link to={`/app/pelanggan/${s.customers.id}`}><b>{s.customers.name}</b></Link>
                <p className="small muted">{PKG[s.package_type]} · {rp(s.price)}{s.payment_due_date && s.status !== 'paid' ? ` · jatuh tempo ${dShort(s.payment_due_date)}` : ''}</p>
              </div>
              <Quota sub={s} /><PayChip status={s.status} />
              {s.status !== 'paid' && (
                <>
                  <button className="btn primary sm" onClick={() => setWa(s)}>Kirim tagihan</button>
                  <button className="btn secondary sm" onClick={() => markPaid(s)}>Tandai lunas</button>
                </>
              )}
            </div>
          ))}</div>
        )}
      </div>
      {wa && <WaSheet sub={wa} customer={wa.customers} onClose={() => setWa(null)} />}
    </>
  );
}
