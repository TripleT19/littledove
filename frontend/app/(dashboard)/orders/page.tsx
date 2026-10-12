'use client';
import { useEffect, useState } from 'react';
import { api, getErr } from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { StatusBadge } from '@/components/StatusBadge';
import { getUser } from '@/lib/auth';
import { toast } from 'sonner';

export default function OrdersPage() {
  const user = getUser();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    api.get('/orders')
      .then((r) => setOrders(r.data))
      .catch((e) => toast.error(getErr(e)))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const update = async (id: number, status: string) => {
    try {
      await api.patch(`/orders/${id}/status`, { status });
      toast.success('Order updated');
      load();
    } catch (e) { toast.error(getErr(e)); }
  };

  const money = (n: number) => 'KES ' + Number(n || 0).toLocaleString();

  return (
    <div className="animate-fade-up">
      <PageHeader title="Orders" subtitle="Restaurant, café and bakery orders" />
      <div className="card overflow-hidden !p-0">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Order #</th>
                <th>Outlet</th>
                <th>Customer</th>
                <th>Type</th>
                <th className="text-right">Total</th>
                <th>Payment</th>
                <th>Status</th>
                <th>Date</th>
                {user?.role !== 'customer' && <th></th>}
              </tr>
            </thead>
            <tbody>
              {orders.map((o: any) => (
                <tr key={o.id}>
                  <td className="font-semibold">{o.order_no}</td>
                  <td>{o.outlet?.name || '—'}</td>
                  <td>{o.user?.full_name || '—'}</td>
                  <td className="capitalize">{o.order_type}</td>
                  <td className="text-right font-semibold">{money(o.total)}</td>
                  <td><StatusBadge status={o.payment_status} /></td>
                  <td><StatusBadge status={o.status} /></td>
                  <td>{new Date(o.created_at).toLocaleDateString()}</td>
                  {user?.role !== 'customer' && (
                    <td>
                      <select className="input !py-1.5 !w-36" value=""
                        onChange={(e) => e.target.value && update(o.id, e.target.value)}>
                        <option value="">Set status…</option>
                        {['pending', 'preparing', 'ready', 'completed', 'cancelled'].map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </td>
                  )}
                </tr>
              ))}
              {!loading && !orders.length && (
                <tr><td colSpan={9} className="py-12 text-center text-slate-400">No orders yet</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}