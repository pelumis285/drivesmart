import { useEffect, useRef } from 'react';
import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import { useOrders } from '../store/OrdersContext';

export function useOrderNotifications() {
  const { addOrder } = useOrders();
  const addOrderRef = useRef(addOrder);

  useEffect(() => {
    addOrderRef.current = addOrder;
  }, [addOrder]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    if (!NativeModules.OrderNotificationModule) return;

    const emitter = new NativeEventEmitter(NativeModules.OrderNotificationModule);
    const sub = emitter.addListener('OrderNotificationReceived', (payload: any) => {
      addOrderRef.current({
        platform: payload.platform,
        pay: Number(payload.pay),
        distanceKm: Number(payload.distanceKm),
        rawText: payload.rawText,
      });
    });

    return () => sub.remove();
  }, []);
}
