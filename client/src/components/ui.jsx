import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { FaWhatsapp } from 'react-icons/fa';
import { api } from '../lib/api';
import { buildMessage, DEL_LABEL, PAY_LABEL } from '../lib/format';

export const MeCtx = createContext(null);
export const useMe = () => useContext(MeCtx);

// ---- Toast ----
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [t, setT] = useState(null);
  const timer = useRef();
  const show = useCallback((message, action) => {
    clearTimeout(timer.current);
    setT({ message, action });
    timer.current = setTimeout(() => setT(null), 6000);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {t && (
        <div className="toast" role="status">
          <span>{t.message}</span>
          {t.action && <button onClick={() => { t.action.run(); setT(null); }}>{t.action.label}</button>}
        </div>
      )}
    </ToastCtx.Provider>
  );
}

// ---- Small pieces ----
export const PayChip = ({ status }) => <span className={`chip ${status}`}>{PAY_LABEL[status]}</span>;
export const DelChip = ({ status }) => <span className={`chip ${status}`}>{DEL_LABEL[status]}</span>;
export const StateChip = ({ state }) =>
  state === 'paused' ? <span className="chip paused">Dijeda</span> : state === 'ended' ? <span className="chip ended">Selesai</span> : null;

export function Quota({ sub }) {
  const { biz } = useMe();
  const r = sub.remaining_pax;
  const cls = r === 0 ? 'zero' : r <= biz.low_quota_threshold ? 'low' : '';
  const label = r === 0 ? 'Paket habis' : r <= biz.low_quota_threshold ? `Sisa ${r} porsi` : `${r} dari ${sub.total_pax} porsi`;
  return (
    <div className={`quota ${cls}`}>
      <div className="lbl">{label}</div>
      <div className="bar"><i style={{ width: `${(r / sub.total_pax) * 100}%` }} /></div>
    </div>
  );
}

export const Skeleton = () => (<><div className="skeleton" /><div className="skeleton" /></>);
export const ErrorBox = ({ error, retry }) => (
  <div className="card"><p className="err">{error}</p>{retry && <button className="btn secondary" style={{ marginTop: 12 }} onClick={retry}>Coba lagi</button>}</div>
);
export const Empty = ({ children }) => <p className="empty">{children}</p>;

export function PageHead({ title, sub, children }) {
  return (
    <div className="page-head">
      <div><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div>
      <div className="row">{children}</div>
    </div>
  );
}

// ---- Sheet / dialog ----
export function Sheet({ title, onClose, children }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="row between" style={{ marginBottom: 16 }}>
          <h2>{title}</h2>
          <button className="btn text" onClick={onClose}>Tutup</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ---- WhatsApp billing sheet ----
export function WaSheet({ sub, customer, onClose }) {
  const { biz } = useMe();
  const toast = useToast();
  const [text, setText] = useState('');
  const [opened, setOpened] = useState(false);
  const noBank = !biz.account_number;

  useEffect(() => {
    api(`/logs/skipped?subscription_id=${sub.id}&from=${sub.start_date}`)
      .then((skips) => setText(buildMessage({ customer, sub, biz, skips })))
      .catch(() => setText(buildMessage({ customer, sub, biz, skips: [] })));
  }, [sub, customer, biz]);

  const open = () => {
    window.open(`https://wa.me/${customer.phone}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    setOpened(true);
  };
  return (
    <Sheet title={`Tagih ${customer.name}`} onClose={onClose}>
      <div className="stack">
        {noBank && <p className="offline">Isi nomor rekening di <a href="/app/pengaturan">Pengaturan</a> agar muncul di pesan.</p>}
        <div className="bubble">{text || 'Menyusun pesan…'}</div>
        <div>
          <label htmlFor="wa-edit">Edit pesan</label>
          <textarea id="wa-edit" value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <button className="btn primary" onClick={open} disabled={!text}><FaWhatsapp size={18} /> Buka WhatsApp</button>
        {opened && (
          <div className="card">
            <p style={{ marginBottom: 12, fontWeight: 600 }}>Sudah terkirim?</p>
            <div className="row">
              <button className="btn primary sm" onClick={() => { toast(`Tagihan untuk ${customer.name} ditandai terkirim.`); onClose(); }}>Ya, tandai terkirim</button>
              <button className="btn secondary sm" onClick={() => setOpened(false)}>Belum</button>
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}
