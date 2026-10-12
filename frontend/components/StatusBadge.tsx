const MAP: Record<string, string> = {
  pending: 'badge-yellow', preparing: 'badge-blue', ready: 'badge-blue',
  completed: 'badge-green', cancelled: 'badge-red',
  unpaid: 'badge-red', paid: 'badge-green', refunded: 'badge-slate',
  active: 'badge-green', expired: 'badge-slate', confirmed: 'badge-green',
  ongoing: 'badge-blue', checked_in: 'badge-green', available: 'badge-green',
  full: 'badge-red', maintenance: 'badge-yellow', on_trip: 'badge-blue',
  submitted: 'badge-green', draft: 'badge-slate', approved: 'badge-blue',
  admin: 'badge-blue', coo: 'badge-blue', manager: 'badge-blue',
  chef: 'badge-yellow', baker: 'badge-yellow', driver: 'badge-blue',
  customer: 'badge-slate',
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={MAP[status] || 'badge-slate'}>
      {(status || '—').replace(/_/g, ' ')}
    </span>
  );
}