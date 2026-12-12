import { useMemo } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useProducts } from '../../hooks/useProducts';
import { Card, Notice, PAID_STATUSES, money, useAllOrders } from './shared';

const DAYS = 30;

function dayKey(d: Date) {
  return d.toISOString().slice(0, 10);
}

export default function Overview() {
  const { orders, loading, error } = useAllOrders();
  const { products } = useProducts({ includeDrafts: true });

  const stats = useMemo(() => {
    const paid = orders.filter((o) => PAID_STATUSES.includes(o.status));
    // Sales are shown in the most common currency; other currencies are counted separately.
    const byCurrency: Record<string, number> = {};
    paid.forEach((o) => (byCurrency[o.currency || 'GBP'] = (byCurrency[o.currency || 'GBP'] || 0) + Number(o.total || 0)));
    const currency = Object.entries(byCurrency).sort((a, b) => b[1] - a[1])[0]?.[0] || 'GBP';
    const inMain = paid.filter((o) => (o.currency || 'GBP') === currency);

    const since = new Date();
    since.setHours(0, 0, 0, 0);
    since.setDate(since.getDate() - (DAYS - 1));
    const series: { day: string; label: string; sales: number }[] = [];
    for (let i = 0; i < DAYS; i++) {
      const d = new Date(since);
      d.setDate(since.getDate() + i);
      series.push({ day: dayKey(d), label: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), sales: 0 });
    }
    const index = Object.fromEntries(series.map((s, i) => [s.day, i]));
    inMain.forEach((o) => {
      if (!o.createdAt?.seconds) return;
      const i = index[dayKey(new Date(o.createdAt.seconds * 1000))];
      if (i !== undefined) series[i].sales += Number(o.total || 0);
    });

    const sold: Record<string, { name: string; qty: number }> = {};
    paid.forEach((o) => (o.items || []).forEach((it: any) => {
      sold[it.productId] = sold[it.productId] || { name: it.name, qty: 0 };
      sold[it.productId].qty += Number(it.quantity || 0);
    }));

    return {
      currency,
      revenue: byCurrency[currency] || 0,
      otherCurrencies: Object.entries(byCurrency).filter(([c]) => c !== currency),
      paidCount: paid.length,
      average: inMain.length ? (byCurrency[currency] || 0) / inMain.length : 0,
      toSend: orders.filter((o) => ['PAID', 'CONFIRMED', 'PROCESSING'].includes(o.status)).length,
      last30: series.reduce((sum, s) => sum + s.sales, 0),
      series,
      top: Object.values(sold).sort((a, b) => b.qty - a.qty).slice(0, 5),
    };
  }, [orders]);

  const lowStock = products.filter((p) => typeof p.stock === 'number' && p.stock <= 5 && p.status !== 'draft');

  if (error) return <Notice tone="error">{error}</Notice>;

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total sales', value: loading ? '...' : money(stats.revenue, stats.currency) },
          { label: `Sales, last ${DAYS} days`, value: loading ? '...' : money(stats.last30, stats.currency) },
          { label: 'Paid orders', value: loading ? '...' : String(stats.paidCount) },
          { label: 'Waiting to be sent', value: loading ? '...' : String(stats.toSend) },
        ].map((s) => (
          <Card key={s.label}>
            <div className="text-xs text-gray-500">{s.label}</div>
            <div className="mt-2 text-2xl font-display">{s.value}</div>
          </Card>
        ))}
      </div>

      {stats.otherCurrencies.length > 0 && (
        <Notice>
          Also sold in other currencies: {stats.otherCurrencies.map(([c, v]) => money(v, c)).join(', ')}. The chart shows {stats.currency} only.
        </Notice>
      )}

      <Card>
        <div className="flex items-baseline justify-between mb-6">
          <h3 className="text-lg font-display">Daily sales</h3>
          <span className="text-xs text-gray-500">Average order {money(stats.average, stats.currency)}</span>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={stats.series} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
              <defs>
                <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#D4AF37" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#D4AF37" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: '#6b7280', fontSize: 11 }} tickLine={false} axisLine={false} interval={4} />
              <YAxis tick={{ fill: '#6b7280', fontSize: 11 }} tickLine={false} axisLine={false} width={56} tickFormatter={(v) => money(v, stats.currency).replace(/\.00$/, '')} />
              <Tooltip
                contentStyle={{ background: '#0b0b0b', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12, fontSize: 12 }}
                formatter={(v: number) => [money(v, stats.currency), 'Sales']}
              />
              <Area type="monotone" dataKey="sales" stroke="#D4AF37" strokeWidth={2} fill="url(#salesFill)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        {!loading && stats.paidCount === 0 && <p className="mt-4 text-sm text-gray-500">No paid orders yet. Sales show here as soon as the first one comes in.</p>}
      </Card>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <h3 className="text-lg font-display mb-4">Best sellers</h3>
          {stats.top.length === 0 ? (
            <p className="text-sm text-gray-500">Nothing sold yet.</p>
          ) : (
            <ul className="divide-y divide-white/5">
              {stats.top.map((t) => (
                <li key={t.name} className="flex justify-between py-3 text-sm">
                  <span className="text-gray-300">{t.name}</span>
                  <span className="text-gray-500">{t.qty} sold</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h3 className="text-lg font-display mb-4">Low stock</h3>
          {lowStock.length === 0 ? (
            <p className="text-sm text-gray-500">No product is down to 5 or fewer.</p>
          ) : (
            <ul className="divide-y divide-white/5">
              {lowStock.map((p) => (
                <li key={p.id} className="flex justify-between py-3 text-sm">
                  <span className="text-gray-300">{p.name}</span>
                  <span className={p.stock === 0 ? 'text-red-400' : 'text-luxury-gold'}>{p.stock === 0 ? 'Sold out' : `${p.stock} left`}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
