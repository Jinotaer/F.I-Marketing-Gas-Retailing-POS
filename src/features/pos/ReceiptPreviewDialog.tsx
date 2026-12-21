import { Printer } from 'lucide-react';
import logoImg from '@/assets/logo.png';
import type { Order, PaymentRecord, PosSettings } from '@/types/pos';
import { formatCurrency } from '@/lib/utils';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface ReceiptPreviewDialogProps {
  order: Order | null;
  payment?: PaymentRecord;
  settings: PosSettings;
  onClose: () => void;
}

export function ReceiptPreviewDialog({
  order,
  payment,
  settings,
  onClose,
}: ReceiptPreviewDialogProps) {
  if (!order) return null;

  const handlePrint = async () => {
    if (window.posApi?.isElectron) {
      await window.posApi.printReceipt();
    } else {
      window.print();
    }
  };

  return (
    <Dialog
      open={Boolean(order)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={`Itemized Receipt #${order.receiptNumber}`}
      description="80mm thermal receipt preview — sequential numbering enforced"
      className="max-w-md"
    >
      <div className="rounded-md border border-dashed border-slate-300 bg-white p-5 font-mono text-xs text-slate-900 space-y-3">
        <div className="text-center border-b border-dashed pb-3">
          <img
            src={logoImg}
            alt="F.I Marketing"
            className="mx-auto mb-1.5 h-12 w-12 rounded-full object-cover border border-slate-200"
          />
          <div className="text-sm font-bold uppercase">{settings.companyName}</div>
          <div className="text-[11px] text-slate-600">{settings.branchAddress}</div>
          <div className="mt-1 font-semibold">OFFICIAL RECEIPT #{order.receiptNumber}</div>
          <div className="text-[11px] text-slate-500">
            {new Date(order.createdAt).toLocaleString()} • {order.channel.toUpperCase()}
          </div>
        </div>

        <div className="flex justify-between text-[11px]">
          <span className="text-slate-500">Customer:</span>
          <span className="font-semibold text-right">{order.customerName}</span>
        </div>
        <div className="flex justify-between text-[11px]">
          <span className="text-slate-500">Status:</span>
          <Badge variant={order.status === 'completed' ? 'success' : 'destructive'}>
            {order.status.toUpperCase()}
          </Badge>
        </div>

        <div className="border-t border-b border-dashed py-2.5 space-y-2">
          <div className="grid grid-cols-12 font-bold text-[11px] text-slate-600">
            <span className="col-span-6">PRODUCT</span>
            <span className="col-span-2 text-right">QTY</span>
            <span className="col-span-4 text-right">TOTAL</span>
          </div>
          {order.items.map((item, idx) => (
            <div key={`${item.productId}-${idx}`} className="grid grid-cols-12 items-start">
              <div className="col-span-6 pr-1">
                <div className="font-medium">{item.productName}</div>
                <div className="text-[10px] text-slate-500">
                  {item.kind.replace(/_/g, ' ')} @ {formatCurrency(item.unitPrice, settings.currencySymbol)}
                  {item.vatExempt ? ' (VAT-Ex)' : ''}
                </div>
              </div>
              <div className="col-span-2 text-right font-semibold">{item.quantity}</div>
              <div className="col-span-4 text-right font-semibold">
                {formatCurrency(item.lineTotal, settings.currencySymbol)}
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-1 text-[11px]">
          <div className="flex justify-between">
            <span>Total Items Sold:</span>
            <span className="font-bold">{order.totalItemsSold} unit(s)</span>
          </div>
          <div className="flex justify-between">
            <span>Subtotal:</span>
            <span>{formatCurrency(order.subtotal, settings.currencySymbol)}</span>
          </div>
          {order.discount > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>Discount:</span>
              <span>-{formatCurrency(order.discount, settings.currencySymbol)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span>VAT ({Math.round(settings.vatRate * 100)}% taxable):</span>
            <span>{formatCurrency(order.vatAmount, settings.currencySymbol)}</span>
          </div>
          <div className="flex justify-between text-sm font-bold border-t border-dashed pt-2">
            <span>GRAND TOTAL:</span>
            <span>{formatCurrency(order.grandTotal, settings.currencySymbol)}</span>
          </div>
        </div>

        <div className="border-t border-dashed pt-2 space-y-1 text-[11px]">
          <div className="flex justify-between">
            <span>Payment Method:</span>
            <span className="uppercase font-semibold">{order.paymentMethod.replace('_', ' ')}</span>
          </div>
          {payment?.cashTendered !== undefined && (
            <>
              <div className="flex justify-between">
                <span>Cash Tendered:</span>
                <span>{formatCurrency(payment.cashTendered, settings.currencySymbol)}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span>Change Due:</span>
                <span>{formatCurrency(payment.changeDue ?? 0, settings.currencySymbol)}</span>
              </div>
            </>
          )}
          {payment?.referenceNo && (
            <div className="flex justify-between">
              <span>Ref No.:</span>
              <span className="font-semibold">{payment.referenceNo}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span>Verification:</span>
            <span className="uppercase">{order.paymentStatus.replace('_', ' ')}</span>
          </div>
        </div>
      </div>

      <div className="no-print mt-4 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
        <Button onClick={handlePrint}>
          <Printer className="h-4 w-4" />
          Print Receipt
        </Button>
      </div>
    </Dialog>
  );
}
