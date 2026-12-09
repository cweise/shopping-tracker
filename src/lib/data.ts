import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import type { MailAccountDoc, OrderDoc, OrderEventDoc } from '@/shared/types';
import { auth, db } from './firebase';

export function useUser(): { user: User | null; ready: boolean } {
  const [state, set] = useState<{ user: User | null; ready: boolean }>({ user: auth.currentUser, ready: false });
  useEffect(() => onAuthStateChanged(auth, (user) => set({ user, ready: true })), []);
  return state;
}

export type WithId<T> = T & { id: string };

function useCollection<T>(path: string[] | null, order?: [string, 'asc' | 'desc']): { items: WithId<T>[]; loading: boolean } {
  const [state, set] = useState<{ items: WithId<T>[]; loading: boolean }>({ items: [], loading: true });
  const key = path?.join('/');
  useEffect(() => {
    if (!path) { set({ items: [], loading: false }); return; }
    const col = collection(db, path[0], ...path.slice(1));
    const q = order ? query(col, orderBy(order[0], order[1])) : col;
    return onSnapshot(q, (s) => set({ items: s.docs.map((d) => ({ id: d.id, ...(d.data() as T) })), loading: false }), () => set({ items: [], loading: false }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}

export function useAccounts(uid: string | undefined) {
  return useCollection<MailAccountDoc>(uid ? ['users', uid, 'accounts'] : null);
}

export function useOrders(uid: string | undefined) {
  return useCollection<OrderDoc>(uid ? ['users', uid, 'orders'] : null, ['orderedAt', 'desc']);
}

export function useOrder(uid: string | undefined, id: string | undefined) {
  const [order, setOrder] = useState<WithId<OrderDoc> | null>(null);
  useEffect(() => {
    if (!uid || !id) return;
    return onSnapshot(doc(db, 'users', uid, 'orders', id), (d) => setOrder(d.exists() ? { id: d.id, ...(d.data() as OrderDoc) } : null));
  }, [uid, id]);
  const events = useCollection<OrderEventDoc>(uid && id ? ['users', uid, 'orders', id, 'events'] : null, ['at', 'asc']);
  return { order, events: events.items };
}

export function useAccount(uid: string | undefined, id: string | undefined) {
  const [acc, setAcc] = useState<WithId<MailAccountDoc> | null>(null);
  useEffect(() => {
    if (!uid || !id) return;
    return onSnapshot(doc(db, 'users', uid, 'accounts', id), (d) => setAcc(d.exists() ? { id: d.id, ...(d.data() as MailAccountDoc) } : null));
  }, [uid, id]);
  return acc;
}
