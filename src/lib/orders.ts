export const ORDER_STEPS = [
  { status: 'PAID', label: 'Order confirmed' },
  { status: 'PROCESSING', label: 'Being prepared' },
  { status: 'SHIPPED', label: 'On its way' },
  { status: 'COMPLETED', label: 'Delivered' },
] as const;

export const STATUS_LABEL: Record<string, string> = {
  PENDING: 'Awaiting payment',
  CONFIRMED: 'Confirmed, pay on delivery',
  PAID: 'Payment received',
  PROCESSING: 'Being prepared',
  SHIPPED: 'On its way',
  COMPLETED: 'Delivered',
  CANCELLED: 'Cancelled',
  REFUNDED: 'Refunded',
};

export function statusLabel(status: string) {
  if (STATUS_LABEL[status]) return STATUS_LABEL[status];
  if (status?.startsWith('REQUIRES_ACTION')) return 'We will be in touch about this order';
  return status;
}

export function stepIndex(status: string) {
  // Cash on delivery orders start confirmed rather than paid.
  if (status === 'CONFIRMED') return 0;
  return ORDER_STEPS.findIndex((s) => s.status === status);
}

export function orderDate(order: any): Date | null {
  const ts = order?.createdAt ?? order?.timestamp;
  return ts?.seconds ? new Date(ts.seconds * 1000) : null;
}
