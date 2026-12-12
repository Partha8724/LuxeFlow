import React from 'react';
import { PayPalButtons, usePayPalScriptReducer } from "@paypal/react-paypal-js";
import { Loader2 } from 'lucide-react';
import { api, apiErrorMessage } from '../lib/api';

export interface CheckoutLine {
  productId: string;
  quantity: number;
}

interface PayPalPaymentProps {
  /** What is being bought. Prices are worked out on the server, never here. */
  items: CheckoutLine[];
  /** Optional saved address, used only if PayPal does not return one. */
  shippingInfo?: Record<string, string>;
  onSuccess: (orderId: string) => void;
  onError: (message: string) => void;
}

export default function PayPalPayment({ items, shippingInfo, onSuccess, onError }: PayPalPaymentProps) {
  const [{ isPending }] = usePayPalScriptReducer();

  return (
    <div className="w-full min-h-[150px] relative">
      {isPending && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/20 backdrop-blur-sm z-10">
          <Loader2 className="animate-spin text-luxury-gold" size={32} />
        </div>
      )}
      <PayPalButtons
        style={{ layout: "vertical", color: "gold", shape: "rect", label: "pay" }}
        // Re-create the buttons when the cart changes so the server prices the latest items.
        forceReRender={[JSON.stringify(items)]}
        createOrder={async () => {
          try {
            const res = await api.post('/paypal/create-order', { items });
            return res.data.id as string;
          } catch (err) {
            const msg = apiErrorMessage(err, 'Could not start checkout.');
            onError(msg);
            throw new Error(msg);
          }
        }}
        onApprove={async (data) => {
          try {
            await api.post('/paypal/capture-order', { orderID: data.orderID, shippingInfo });
            onSuccess(data.orderID);
          } catch (err) {
            onError(apiErrorMessage(err, 'Payment could not be completed.'));
          }
        }}
        onError={(err) => {
          console.error("PayPal Error:", err);
          onError('PayPal reported a problem. No payment was taken.');
        }}
      />
    </div>
  );
}
