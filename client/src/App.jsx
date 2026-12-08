import { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { supabase } from './lib/supabase';
import { ToastProvider } from './components/ui.jsx';
import Layout from './components/Layout.jsx';
import Auth from './pages/Auth.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Today from './pages/Today.jsx';
import { CustomerDetail, CustomerForm, CustomerList } from './pages/Customers.jsx';
import Billing from './pages/Billing.jsx';
import SettingsPage from './pages/Settings.jsx';

export default function App() {
  const [session, setSession] = useState(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (session === undefined) return <div className="boot">Memuat…</div>;

  return (
    <ToastProvider>
      <Routes>
        <Route path="/masuk" element={session ? <Navigate to="/app" replace /> : <Auth mode="login" />} />
        <Route path="/daftar" element={session ? <Navigate to="/app" replace /> : <Auth mode="signup" />} />
        <Route path="/app" element={session ? <Layout /> : <Navigate to="/masuk" replace />}>
          <Route index element={<Dashboard />} />
          <Route path="hari-ini" element={<Today />} />
          <Route path="pelanggan" element={<CustomerList />} />
          <Route path="pelanggan/baru" element={<CustomerForm />} />
          <Route path="pelanggan/:id" element={<CustomerDetail />} />
          <Route path="pelanggan/:id/ubah" element={<CustomerForm />} />
          <Route path="tagihan" element={<Billing />} />
          <Route path="pengaturan" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/app" replace />} />
      </Routes>
    </ToastProvider>
  );
}
