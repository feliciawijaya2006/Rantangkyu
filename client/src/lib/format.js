import { format, parseISO } from 'date-fns';
import { id } from 'date-fns/locale';

export const rp = (n) => 'Rp ' + Number(n || 0).toLocaleString('id-ID');
export const dShort = (d) => (d ? format(parseISO(d.slice(0, 10)), 'EEE, d MMM yyyy', { locale: id }) : '-');
export const dLong = (d) => format(parseISO(d), 'EEEE, d MMMM yyyy', { locale: id });
export const dDay = (d) => format(parseISO(d), 'd MMM', { locale: id });
export const addDays = (iso, n) => {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const normPhone = (p) => {
  let d = String(p || '').replace(/\D/g, '');
  if (d.startsWith('0')) d = '62' + d.slice(1);
  else if (d.startsWith('8')) d = '62' + d;
  return d;
};
export const phoneShow = (p) => {
  const d = String(p || '');
  const l = d.startsWith('62') ? '0' + d.slice(2) : d;
  return l.replace(/(\d{4})(\d{4})(\d+)/, '$1-$2-$3');
};
export const PKG = { weekly: 'Mingguan', monthly: 'Bulanan', quota: 'Kuota Porsi' };
export const PKG_DEFAULT = { weekly: 5, monthly: 20, quota: 10 };
export const DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
export const PAY_LABEL = { paid: 'Lunas', unpaid: 'Belum bayar', overdue: 'Jatuh tempo' };
export const DEL_LABEL = { scheduled: 'Dijadwalkan', delivered: 'Terkirim', skipped: 'Libur' };

// Current package of a customer: newest one that is not ended, else the newest.
export const currentSub = (subs = []) =>
  [...subs].sort((a, b) => b.created_at.localeCompare(a.created_at)).find((s) => s.state !== 'ended') ||
  [...subs].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];

export function buildMessage({ customer, sub, biz, skips }) {
  const label = PKG[sub.package_type];
  const lines = [
    `Halo Kak ${customer.name}, ini ${biz.name}.`,
    '',
    sub.remaining_pax === 0 ? 'Paket kakak sudah habis.' : `Paket ${label} kakak sisa ${sub.remaining_pax} porsi.`,
    'Untuk lanjut, berikut tagihannya:',
    '',
    `Paket: ${label} (${sub.total_pax} porsi)`,
    `Total: ${rp(sub.price)}`,
    `Jatuh tempo: ${sub.payment_due_date ? dShort(sub.payment_due_date) : 'secepatnya'}`,
    '',
  ];
  if (skips.length) {
    lines.push(`Libur yang sudah dicatat: ${skips.length} hari (${skips.map(dDay).join(', ')}). Kuota tidak terpotong.`, '');
  }
  if (biz.account_number) {
    lines.push('Pembayaran ke:', `${biz.bank_name || ''} ${biz.account_number}`.trim());
    if (biz.account_holder) lines.push(`a.n. ${biz.account_holder}`);
    lines.push('');
  }
  lines.push('Mohon kirim bukti transfer ya, Kak. Terima kasih!');
  return lines.join('\n');
}
