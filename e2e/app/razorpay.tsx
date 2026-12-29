// Stands in for Razorpay's payment screen, which only works with a real account. Same calls and answers as the real one.
import { useEffect, useState } from 'react';
import { Modal, Text, TouchableOpacity, View } from 'react-native';
import { tell } from './link';

type Options = { order_id: string; amount: string | number; name?: string; description?: string };
let show: (p: { options: Options; done: (ok: boolean, answer: object) => void }) => void;

export default {
  open: (options: Options) =>
    new Promise((resolve, reject) => show({ options, done: (ok, answer) => (ok ? resolve(answer) : reject(answer)) })),
  onExternalWalletSelection() {},
};

export function PaymentSheet() {
  const [asked, setAsked] = useState<Parameters<typeof show>[0] | null>(null);
  useEffect(() => {
    show = setAsked;
  }, []);
  const finish = async (result: 'captured' | 'failed' | 'closed') => {
    const { options, done } = asked!;
    if (result !== 'closed') await tell('/pay', { orderId: options.order_id, status: result });
    setAsked(null);
    if (result === 'captured') done(true, { razorpay_payment_id: 'pay_e2e', razorpay_order_id: options.order_id, razorpay_signature: 'e2e' });
    else done(false, { code: result === 'failed' ? 1 : 0, description: result === 'failed' ? 'Payment failed' : 'Payment cancelled by user' });
  };
  return (
    <Modal visible={!!asked} animationType="none" transparent={false}>
      {asked && (
        <View style={{ flex: 1, justifyContent: 'center', padding: 32, gap: 16 }}>
          <Text style={{ fontSize: 22 }}>Test payment</Text>
          <Text testID="e2e-pay-amount">{`Rs ${Number(asked.options.amount) / 100}`}</Text>
          {(
            [
              ['Pay now', 'captured'],
              ['Fail payment', 'failed'],
              ['Close payment', 'closed'],
            ] as const
          ).map(([label, result]) => (
            <TouchableOpacity key={label} accessibilityRole="button" onPress={() => finish(result)} style={{ padding: 16, borderWidth: 1 }}>
              <Text>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </Modal>
  );
}
