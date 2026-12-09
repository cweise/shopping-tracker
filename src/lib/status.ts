import type { DisplayStatus } from '@/shared/types';
import { C } from './theme';

export const STATUS_COLOR: Record<DisplayStatus, [string, string]> = {
  ordered: [C.blueSoft, C.blue],
  preorder: [C.blueSoft, C.blue],
  shipped: [C.tealSoft, C.teal],
  delayed: [C.dangerSoft, C.danger],
  pickup_ready: [C.warnSoft, C.warn],
  delivered: [C.accentSoft, C.accent],
  likely_delivered: [C.accentSoft, C.accent],
  missing: [C.dangerSoft, C.danger],
  return_requested: [C.purpleSoft, C.purple],
  returned: [C.purpleSoft, C.purple],
  refunded: [C.tealSoft, C.teal],
  cancelled: [C.graySoft, C.ink2],
};

export const KIND_COLOR: Record<string, string> = {
  order: '#1D5FBF', preorder: '#1D5FBF', payment: '#7A3EB1', invoice: '#7A3EB1', shipped: '#0F766E', out_for_delivery: '#0F766E',
  delivered: C.accent, pickup_ready: C.accent, delayed: '#B42318', return_requested: '#B45309', return_received: '#B45309',
  refund: C.accent, cancelled: '#6A6F77', message: '#9AA0A6',
};

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const monthLabel = (t: number) => { const d = new Date(t); return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
export const dayLabel = (t: number) => { const d = new Date(t); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.`; };
export const timeLabel = (t: number) => { const d = new Date(t); return `${dayLabel(t)} · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
