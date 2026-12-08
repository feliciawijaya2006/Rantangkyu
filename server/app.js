import express from 'express';
import cors from 'cors';
import { createClient } from '@supabase/supabase-js';

const app = express();
app.use(cors());
app.use(express.json());

// ---------- helpers ----------
const h = (fn) => (req, res) =>
  Promise.resolve(fn(req, res)).catch((e) => res.status(400).json({ error: e.message || 'Terjadi kesalahan.' }));
const ok = (r) => { if (r.error) throw new Error(r.error.message); return r.data; };
const pick = (o = {}, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
const todayOf = (tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'Asia/Jakarta' }).format(new Date());
const addDays = (iso, n) => {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const normPhone = (p) => {
  let d = String(p || '').replace(/\D/g, '');
  if (d.startsWith('0')) d = '62' + d.slice(1);
  else if (d.startsWith('8')) d = '62' + d;
  return d;
};

const CUST = ['name', 'phone', 'address', 'dietary_notes', 'menu_variant', 'route_name', 'route_order'];
const SUB = ['package_type', 'total_pax', 'price', 'status', 'state', 'delivery_days', 'start_date', 'payment_due_date'];

function cleanCustomer(b, creating) {
  const c = pick(b, CUST);
  if (creating && (!c.name?.trim() || !c.address?.trim() || !c.phone)) {
    throw new Error('Nama, nomor WhatsApp, dan alamat wajib diisi.');
  }
  if (c.phone !== undefined) {
    c.phone = normPhone(c.phone);
    if (c.phone.length < 10 || c.phone.length > 14) throw new Error('Nomor WhatsApp harus 10 sampai 14 digit.');
  }
  if (c.route_order !== undefined) c.route_order = Number(c.route_order) || 0;
  if (c.dietary_notes === '') c.dietary_notes = null;
  return c;
}

async function insertSub(req, customerId, s) {
  const f = pick(s, SUB);
  const total = Number(f.total_pax);
  if (!(total > 0)) throw new Error('Jumlah porsi harus lebih dari 0.');
  if (!f.package_type) throw new Error('Pilih tipe paket.');
  const row = {
    ...f,
    total_pax: total,
    remaining_pax: total,
    price: Number(f.price || 0),
    status: f.status === 'paid' ? 'paid' : 'unpaid',
    state: 'active',
    business_id: req.biz.id,
    customer_id: customerId,
  };
  if (!row.start_date) delete row.start_date;
  if (row.status === 'paid') { row.paid_at = new Date().toISOString(); row.payment_due_date = null; }
  else if (!row.payment_due_date) row.payment_due_date = addDays(req.today, req.biz.payment_due_days);
  return ok(await req.db.from('subscriptions').insert(row).select().single());
}

// ---------- auth: every /api call runs as the signed-in user, so RLS applies ----------
app.use('/api', async (req, res, next) => {
  try {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_ANON_KEY;
    if (!url || !key) return res.status(500).json({ error: 'SUPABASE_URL dan SUPABASE_ANON_KEY belum diisi.' });
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    if (!token) return res.status(401).json({ error: 'Belum masuk.' });
    const db = createClient(url, key, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await db.auth.getUser(token);
    if (error || !data.user) return res.status(401).json({ error: 'Sesi berakhir. Masuk lagi.' });
    let biz = ok(await db.from('businesses').select('*').eq('owner_id', data.user.id).maybeSingle());
    if (!biz) {
      biz = ok(await db.from('businesses')
        .insert({ owner_id: data.user.id, name: data.user.user_metadata?.business_name || 'Usaha saya' })
        .select().single());
    }
    req.db = db; req.user = data.user; req.biz = biz; req.today = todayOf(biz.timezone);
    next();
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ---------- me + business ----------
app.get('/api/me', h(async (req, res) => {
  res.json({ biz: req.biz, today: req.today, email: req.user.email });
}));

app.put('/api/business', h(async (req, res) => {
  const f = pick(req.body, ['name', 'bank_name', 'account_number', 'account_holder', 'timezone', 'low_quota_threshold', 'payment_due_days']);
  if (f.name !== undefined && !String(f.name).trim()) throw new Error('Nama usaha wajib diisi.');
  if (f.low_quota_threshold !== undefined) f.low_quota_threshold = Number(f.low_quota_threshold);
  if (f.payment_due_days !== undefined) f.payment_due_days = Number(f.payment_due_days);
  res.json(ok(await req.db.from('businesses').update(f).eq('id', req.biz.id).select().single()));
}));

// ---------- customers (CRUD) ----------
app.get('/api/customers', h(async (req, res) => {
  await req.db.rpc('refresh_overdue');
  res.json(ok(await req.db.from('customers').select('*, subscriptions(*)')
    .order('route_name').order('route_order').order('name')));
}));

app.get('/api/customers/:id', h(async (req, res) => {
  await req.db.rpc('refresh_overdue');
  const customer = ok(await req.db.from('customers').select('*').eq('id', req.params.id).single());
  const subscriptions = ok(await req.db.from('subscriptions').select('*')
    .eq('customer_id', customer.id).order('created_at', { ascending: false }));
  const ids = subscriptions.map((s) => s.id);
  const logs = ids.length
    ? ok(await req.db.from('daily_delivery_logs').select('*').in('subscription_id', ids)
        .order('date', { ascending: false }).limit(30))
    : [];
  res.json({ customer, subscriptions, logs });
}));

app.post('/api/customers', h(async (req, res) => {
  const { customer, subscription } = req.body;
  const c = cleanCustomer(customer, true);
  const created = ok(await req.db.from('customers').insert({ ...c, business_id: req.biz.id }).select().single());
  if (subscription) {
    try { await insertSub(req, created.id, subscription); }
    catch (e) { await req.db.from('customers').delete().eq('id', created.id); throw e; }
  }
  res.json(created);
}));

app.put('/api/customers/:id', h(async (req, res) => {
  const c = cleanCustomer(req.body, false);
  res.json(ok(await req.db.from('customers').update(c).eq('id', req.params.id).select().single()));
}));

app.delete('/api/customers/:id', h(async (req, res) => {
  ok(await req.db.from('customers').delete().eq('id', req.params.id));
  res.json({ deleted: true });
}));

// ---------- subscriptions (CRUD) ----------
app.get('/api/subscriptions', h(async (req, res) => {
  await req.db.rpc('refresh_overdue');
  res.json(ok(await req.db.from('subscriptions').select('*, customers(id, name, phone)')
    .neq('state', 'ended').order('payment_due_date', { nullsFirst: false })));
}));

app.post('/api/subscriptions', h(async (req, res) => {
  const { customer_id } = req.body;
  if (!customer_id) throw new Error('customer_id wajib diisi.');
  const sub = await insertSub(req, customer_id, req.body);
  // The previous package is closed once it has no portions left.
  await req.db.from('subscriptions').update({ state: 'ended' })
    .eq('customer_id', customer_id).eq('remaining_pax', 0).eq('state', 'active');
  res.json(sub);
}));

app.put('/api/subscriptions/:id', h(async (req, res) => {
  const f = pick(req.body, SUB);
  if (f.total_pax !== undefined) f.total_pax = Number(f.total_pax);
  if (f.price !== undefined) f.price = Number(f.price);
  if (f.status === 'paid') { f.paid_at = new Date().toISOString(); f.payment_due_date = null; }
  else if (f.status) f.paid_at = null;
  const sub = ok(await req.db.from('subscriptions').update(f).eq('id', req.params.id).select().single());
  if (f.state === 'paused') {
    await req.db.from('daily_delivery_logs').delete()
      .eq('subscription_id', sub.id).eq('status', 'scheduled').gte('date', req.today);
  }
  res.json(sub);
}));

app.delete('/api/subscriptions/:id', h(async (req, res) => {
  ok(await req.db.from('subscriptions').delete().eq('id', req.params.id));
  res.json({ deleted: true });
}));

// ---------- delivery logs (CRUD) ----------
app.get('/api/logs', h(async (req, res) => {
  const date = req.query.date || req.today;
  await req.db.rpc('refresh_overdue');
  ok(await req.db.rpc('ensure_logs_for', { d: date }));
  const logs = ok(await req.db.from('daily_delivery_logs')
    .select('*, subscriptions(*, customers(*))').eq('date', date));
  const exhausted = ok(await req.db.from('subscriptions')
    .select('*, customers(*)').eq('state', 'active').eq('remaining_pax', 0));
  const logged = new Set(logs.map((l) => l.subscription_id));
  res.json({ date, logs, exhausted: exhausted.filter((s) => !logged.has(s.id)) });
}));

app.get('/api/logs/skipped', h(async (req, res) => {
  const { subscription_id, from } = req.query;
  let q = req.db.from('daily_delivery_logs').select('date').eq('subscription_id', subscription_id).eq('status', 'skipped');
  if (from) q = q.gte('date', from);
  res.json(ok(await q.order('date')).map((r) => r.date));
}));

app.post('/api/logs', h(async (req, res) => {
  const { subscription_id, date } = req.body;
  res.json(ok(await req.db.from('daily_delivery_logs')
    .upsert({ business_id: req.biz.id, subscription_id, date: date || req.today, status: 'scheduled' },
      { onConflict: 'subscription_id,date' }).select().single()));
}));

app.post('/api/logs/skip', h(async (req, res) => {
  const { subscription_id, from, to } = req.body;
  if (!from || !to || to < from) throw new Error('Rentang tanggal tidak valid.');
  const sub = ok(await req.db.from('subscriptions').select('*').eq('id', subscription_id).single());
  const days = [];
  for (let d = from, i = 0; d <= to && i < 31; d = addDays(d, 1), i++) {
    if (sub.delivery_days.includes(new Date(d + 'T00:00:00Z').getUTCDay())) days.push(d);
  }
  if (!days.length) throw new Error('Tidak ada hari antar pada rentang itu.');
  ok(await req.db.from('daily_delivery_logs').upsert(
    days.map((date) => ({ business_id: req.biz.id, subscription_id, date, status: 'skipped' })),
    { onConflict: 'subscription_id,date' }));
  res.json({ skipped: days });
}));

app.put('/api/logs/:id', h(async (req, res) => {
  const f = pick(req.body, ['status', 'notes']);
  if (f.status && !['scheduled', 'delivered', 'skipped'].includes(f.status)) throw new Error('Status tidak valid.');
  res.json(ok(await req.db.from('daily_delivery_logs').update(f).eq('id', req.params.id).select().single()));
}));

app.delete('/api/logs/:id', h(async (req, res) => {
  ok(await req.db.from('daily_delivery_logs').delete().eq('id', req.params.id));
  res.json({ deleted: true });
}));

// ---------- dashboard ----------
app.get('/api/summary', h(async (req, res) => {
  const { db, biz, today } = req;
  await db.rpc('refresh_overdue');
  await db.rpc('ensure_logs_for', { d: today });
  const subs = ok(await db.from('subscriptions').select('*, customers(id, name, phone)').neq('state', 'ended'));
  const logs = ok(await db.from('daily_delivery_logs').select('status').eq('date', today));
  const customerCount = ok(await db.from('customers').select('id')).length;
  const month = today.slice(0, 7);
  const owing = subs.filter((s) => s.status !== 'paid');
  const attention = subs
    .filter((s) => s.state === 'active' && (s.remaining_pax <= biz.low_quota_threshold || s.status === 'overdue'))
    .sort((a, b) => a.remaining_pax - b.remaining_pax);
  res.json({
    today,
    customerCount,
    portions: logs.filter((l) => l.status !== 'skipped').length,
    delivered: logs.filter((l) => l.status === 'delivered').length,
    pendingTotal: owing.reduce((n, s) => n + Number(s.price), 0),
    pendingCount: owing.length,
    revenue: subs.filter((s) => s.paid_at?.slice(0, 7) === month).reduce((n, s) => n + Number(s.price), 0),
    activeCount: subs.filter((s) => s.state === 'active').length,
    attention,
  });
}));

// ---------- demo data ----------
app.post('/api/seed', h(async (req, res) => {
  const { db, biz, today } = req;
  const demo = [
    ['Sari Wulandari', 'Bulanan', 'monthly', 20, 2, 'Reguler', null, 'Rute 1', 1, 'unpaid', 2, 'Panakkukang'],
    ['Budi Hartono', 'Bulanan', 'monthly', 20, 14, 'Reguler', 'Alergi udang', 'Rute 1', 2, 'paid', 0, 'Panakkukang'],
    ['Dewi Lestari', 'Mingguan', 'weekly', 5, 1, 'Reguler', 'Tanpa pedas', 'Rute 2', 1, 'unpaid', -1, 'Tamalanrea'],
    ['Rizal Pratama', 'Kuota', 'quota', 10, 0, 'Diet', null, 'Rute 2', 2, 'unpaid', 1, 'Tamalanrea'],
    ['Maya Anggraini', 'Bulanan', 'monthly', 25, 9, 'Vegetarian', 'Vegetarian', 'Rute 1', 3, 'paid', 0, 'Panakkukang'],
  ];
  const prices = { weekly: 175000, monthly: 600000, quota: 300000 };
  const customers = ok(await db.from('customers').insert(demo.map((d, i) => ({
    business_id: biz.id, name: d[0], phone: `6280000000${i + 1}`, address: `Kecamatan ${d[11]}`,
    dietary_notes: d[6], menu_variant: d[5], route_name: d[7], route_order: d[8], is_demo: true,
  }))).select());
  ok(await db.from('subscriptions').insert(customers.map((c, i) => {
    const d = demo[i];
    return {
      business_id: biz.id, customer_id: c.id, package_type: d[2], total_pax: d[3], remaining_pax: d[4],
      price: prices[d[2]], status: d[9], start_date: addDays(today, -14),
      payment_due_date: d[9] === 'paid' ? null : addDays(today, d[10]),
      paid_at: d[9] === 'paid' ? new Date().toISOString() : null,
      state: 'active',
    };
  })));
  res.json({ seeded: customers.length });
}));

app.delete('/api/seed', h(async (req, res) => {
  ok(await req.db.from('customers').delete().eq('is_demo', true));
  res.json({ removed: true });
}));

app.use('/api', (req, res) => res.status(404).json({ error: 'Tidak ditemukan.' }));

export default app;
