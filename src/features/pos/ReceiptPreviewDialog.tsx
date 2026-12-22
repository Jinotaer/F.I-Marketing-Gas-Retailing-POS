import * as React from 'react';
import { Printer } from 'lucide-react';
import logoImg from '@/assets/logo.png';
import type { Order, PaymentRecord, PosSettings } from '@/types/pos';
import { formatCurrency } from '@/lib/utils';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type DocTemplate = 'thermal_receipt' | 'bir_invoice' | 'delivery_receipt' | 'billing_statement' | 'payment_ack';

const DOC_TITLES: Record<DocTemplate, string> = {
  thermal_receipt: 'OFFICIAL SALES RECEIPT',
  bir_invoice: 'BIR SALES INVOICE (A4)',
  delivery_receipt: 'DELIVERY RECEIPT (DR)',
  billing_statement: 'BILLING STATEMENT',
  payment_ack: 'PAYMENT ACKNOWLEDGMENT',
};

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
  const [template, setTemplate] = React.useState<DocTemplate>('thermal_receipt');

  if (!order) return null;

  const isA4 = template !== 'thermal_receipt';
  const remaining = Math.max(0, Number((order.grandTotal - (order.amountPaid ?? 0)).toFixed(2)));

  return (
    <Dialog
      open={Boolean(order)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={`${DOC_TITLES[template]} #${order.receiptNumber}`}
      description={
        isA4
          ? 'Standard A4 printable document — ready for Print / Save as PDF'
          : '80mm thermal printer receipt preview — sequential numbering enforced'
      }
      className={isA4 ? 'max-w-2xl' : 'max-w-md'}
    >
      <div className="space-y-4">
        {/* Document Template Switcher */}
        <div className="no-print flex flex-wrap gap-1.5">
          {(
            [
              ['thermal_receipt', '80mm Receipt'],
              ['bir_invoice', 'A4 BIR Invoice'],
              ['delivery_receipt', 'Delivery Receipt'],
              ['billing_statement', 'Billing Statement'],
              ['payment_ack', 'Payment Ack.'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTemplate(key)}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                template === key
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Printable Document Surface */}
        <div
          className={`rounded-md border border-dashed border-slate-300 bg-white p-5 text-slate-900 space-y-3 sm:max-h-[62vh] sm:overflow-y-auto ${
            isA4 ? 'font-sans text-xs' : 'font-mono text-xs'
          }`}
        >
          <div className="text-center border-b border-dashed pb-3">
            <img
              src={logoImg}
              alt="F.I Marketing"
              className="mx-auto mb-1.5 h-12 w-12 rounded-full object-cover border border-slate-200"
            />
            <div className="text-sm font-bold uppercase">{settings.companyName}</div>
            <div className="text-[11px] text-slate-600">{settings.branchAddress}</div>
            {isA4 && (
              <div className="text-[10px] text-slate-500 mt-0.5">
                VAT Reg. TIN: 000-842-194-000 · {settings.phone} · {settings.email}
              </div>
            )}
            <div className="mt-1.5 font-bold tracking-wide">
              {DOC_TITLES[template]} #{order.receiptNumber}
            </div>
            <div className="text-[11px] text-slate-500">
              {new Date(order.createdAt).toLocaleString()} • {order.channel.toUpperCase()}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            <div>
              <span className="text-slate-500">Customer: </span>
              <span className="font-semibold">{order.customerName}</span>
            </div>
            <div className="text-right">
              <Badge variant={order.status === 'completed' ? 'success' : 'warning'}>
                {order.status.replace('_', ' ').toUpperCase()}
              </Badge>
            </div>
            {order.purchaseOrder?.poNumber && (
              <div>
                <span className="text-slate-500">PO Number: </span>
                <span className="font-semibold">{order.purchaseOrder.poNumber}</span>
              </div>
            )}
            {order.purchaseOrder?.authorizedRep && (
              <div className="text-right">
                <span className="text-slate-500">Auth. Rep: </span>
                <span className="font-semibold">{order.purchaseOrder.authorizedRep}</span>
              </div>
            )}
            {order.dueDate && (
              <div>
                <span className="text-slate-500">Due Date: </span>
                <span className="font-semibold">{order.dueDate}</span>
              </div>
            )}
          </div>

          <div className="border-t border-b border-dashed py-2.5 space-y-2">
            <div className="grid grid-cols-12 font-bold text-[11px] text-slate-600">
              <span className="col-span-6">GAS PRODUCT / TYPE</span>
              <span className="col-span-2 text-right">QTY</span>
              <span className="col-span-4 text-right">TOTAL</span>
            </div>
            {order.items.map((item, idx) => (
              <div key={`${item.productId}-${idx}`} className="grid grid-cols-12 items-start">
                <div className="col-span-6 pr-1">
                  <div className="font-medium">
                    {item.productName} ({item.cylinderSize})
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {item.kind.replace(/_/g, ' ')} @{' '}
                    {formatCurrency(item.unitPrice, settings.currencySymbol)}
                    {item.vatExempt ? ' (VAT-Ex)' : ''}
                  </div>
                </div>
                <div className="col-span-2 text-right font-semibold tabular-nums">
                  {item.quantity}
                </div>
                <div className="col-span-4 text-right font-semibold tabular-nums">
                  {formatCurrency(item.lineTotal, settings.currencySymbol)}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-1 text-[11px] tabular-nums">
            <div className="flex justify-between">
              <span>Total Cylinders:</span>
              <span className="font-bold">{order.totalItemsSold} unit(s)</span>
            </div>
            <div className="flex justify-between">
              <span>Subtotal:</span>
              <span>{formatCurrency(order.subtotal, settings.currencySymbol)}</span>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>
                  Discount{order.discountInfo?.reason ? ` (${order.discountInfo.reason})` : ''}:
                </span>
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

          <div className="border-t border-dashed pt-2 space-y-1 text-[11px] tabular-nums">
            <div className="flex justify-between">
              <span>Payment Method:</span>
              <span className="uppercase font-semibold">
                {order.splitPayments && order.splitPayments.length > 1
                  ? 'SPLIT PAYMENT'
                  : order.paymentMethod.replace('_', ' ')}
              </span>
            </div>
            {order.splitPayments && order.splitPayments.length > 1 && (
              <div className="pl-2 space-y-0.5 text-[10px] text-slate-600">
                {order.splitPayments.map((leg, i) => (
                  <div key={i} className="flex justify-between">
                    <span className="uppercase">• {leg.method.replace('_', ' ')}</span>
                    <span>{formatCurrency(leg.amount, settings.currencySymbol)}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-between">
              <span>Amount Paid:</span>
              <span className="font-semibold">
                {formatCurrency(order.amountPaid ?? 0, settings.currencySymbol)}
              </span>
            </div>
            {remaining > 0 && (
              <div className="flex justify-between text-amber-700 font-semibold">
                <span>Remaining Balance:</span>
                <span>{formatCurrency(remaining, settings.currencySymbol)}</span>
              </div>
            )}
            {payment?.cashTendered !== undefined && (
              <>
                <div className="flex justify-between">
                  <span>Cash Tendered:</span>
                  <span>{formatCurrency(payment.cashTendered, settings.currencySymbol)}</span>
                </div>
                <div className="flex justify-between font-bold text-emerald-700">
                  <span>Change Due:</span>
                  <span>{formatCurrency(payment.changeDue ?? 0, settings.currencySymbol)}</span>
                </div>
              </>
            )}
            {payment?.referenceNo && (
              <div className="flex justify-between">
                <span>Reference #:</span>
                <span className="font-semibold">{payment.referenceNo}</span>
              </div>
            )}
          </div>

          {template === 'delivery_receipt' && (
            <div className="border-t border-dashed pt-4 grid grid-cols-2 gap-6 text-[10px] text-slate-500">
              <div className="border-t border-slate-400 pt-1 text-center">
                Delivered By (Driver / Staff)
              </div>
              <div className="border-t border-slate-400 pt-1 text-center">
                Received in Good Condition By (Customer)
              </div>
            </div>
          )}

          {template === 'bir_invoice' && (
            <div className="border-t border-dashed pt-2 text-[10px] text-slate-500 text-center">
              THIS DOCUMENT IS VALID FOR CLAIMING INPUT TAX · BIR-FORMATTED SALES INVOICE
            </div>
          )}
        </div>

        <div className="no-print flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Print / Save PDF
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
