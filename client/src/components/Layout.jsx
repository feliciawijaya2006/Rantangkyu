import { useEffect, useState } from 'react';
import { NavLink, Outlet, Link } from 'react-router-dom';
import { CookingPot, LayoutDashboard, Receipt, Settings, Users } from 'lucide-react';
import { api } from '../lib/api';
import { MeCtx, ErrorBox, Skeleton } from './ui.jsx';

const NAV = [
  ['/app', 'Dashboard', LayoutDashboard, true],
  ['/app/hari-ini', 'Hari ini', CookingPot],
  ['/app/pelanggan', 'Pelanggan', Users],
  ['/app/tagihan', 'Tagihan', Receipt],
];

export default function Layout() {
  const [me, setMe] = useState(null);
  const [error, setError] = useState('');
  const load = () => api('/me').then(setMe).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  if (error) return <main><ErrorBox error={error} retry={load} /></main>;
  if (!me) return <main><Skeleton /></main>;

  const link = ([to, label, Icon, end]) => (
    <NavLink key={to} to={to} end={end} className={({ isActive }) => (isActive ? 'active' : '')}>
      <Icon size={20} aria-hidden="true" /> {label}
    </NavLink>
  );

  return (
    <MeCtx.Provider value={{ ...me, reloadMe: load }}>
      <div className="shell">
        <a className="skip" href="#main">Lewati ke konten</a>
        <aside className="side">
          <div className="brand"><b>Rantang</b><span>Ku</span></div>
          <div className="biz">{me.biz.name}</div>
          <nav className="nav" aria-label="Menu utama">
            {NAV.map(link)}
            {link(['/app/pengaturan', 'Pengaturan', Settings])}
          </nav>
        </aside>
        <div>
          <header className="topbar">
            <div className="brand" style={{ padding: 0 }}><b>Rantang</b><span>Ku</span></div>
            <Link to="/app/pengaturan" aria-label="Pengaturan" className="icon-btn"><Settings size={20} /></Link>
          </header>
          <main id="main"><Outlet /></main>
        </div>
        <nav className="tabbar" aria-label="Menu utama">{NAV.map(link)}</nav>
      </div>
    </MeCtx.Provider>
  );
}
