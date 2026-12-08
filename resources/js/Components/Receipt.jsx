import { usePage } from '@inertiajs/react';
import { money, riel } from '../lib/format';

// 58 mm thermal-printer receipt. Only this element is printed (see app.css @media print).
// `settings` can override the shop settings (used by the live preview on the Settings page).
export default function Receipt({ sale, settings, print = true }) {
    const { pos } = usePage().props;
    const s = { ...pos, ...(settings || {}) };

    return (
        <div className={'receipt' + (print ? ' receipt-print' : '')} aria-label="Receipt">
            <div className="center">
                <span className="shop">{s.shopName}</span>
                {s.shopAddress && <span>{s.shopAddress}</span>}
                {s.shopPhone && <span>Tel: {s.shopPhone}</span>}
            </div>
            <div className="rule" />
            <div className="line">
                <span>{sale.invoice_no}</span>
                <span>{sale.date}</span>
            </div>
            <div className="line">
                <span>Cashier</span>
                <span>{sale.cashier}</span>
            </div>
            <div className="rule" />
            {sale.items.map((item, i) => (
                <div key={i} style={{ display: 'flex', flexDirection: 'column' }}>
                    <span>{item.name}</span>
                    <div className="line">
                        <span>
                            {item.quantity} x {money(item.unit_price)}
                        </span>
                        <span>{money(item.line_total)}</span>
                    </div>
                </div>
            ))}
            <div className="rule" />
            <div className="line">
                <span>Subtotal</span>
                <span>{money(sale.subtotal)}</span>
            </div>
            {sale.discount > 0 && (
                <div className="line">
                    <span>Discount{sale.discount_type === 'amount' ? '' : ` ${Number(sale.discount_percent)}%`}</span>
                    <span>-{money(sale.discount)}</span>
                </div>
            )}
            <div className="line">
                <span>VAT {sale.tax_rate}%</span>
                <span>{money(sale.tax)}</span>
            </div>
            <div className="line strong">
                <span>TOTAL</span>
                <span>{money(sale.total)}</span>
            </div>
            {s.receiptShowKhr && (
                <div className="line">
                    <span>KHR</span>
                    <span>{riel(sale.total_khr)}</span>
                </div>
            )}
            {sale.payment_method === 'Cash' && sale.cash_currency === 'KHR' ? (
                <>
                    <div className="line">
                        <span>Cash (KHR)</span>
                        <span>{riel(sale.cash_received_khr)}</span>
                    </div>
                    <div className="line">
                        <span>Change</span>
                        <span>{riel(sale.change_khr)}</span>
                    </div>
                </>
            ) : (
                <>
                    <div className="line">
                        <span>{sale.payment_method === 'Cash' ? 'Cash (USD)' : sale.payment_method}</span>
                        <span>{money(sale.payment_method === 'Cash' ? sale.cash_received : sale.total)}</span>
                    </div>
                    <div className="line">
                        <span>Change</span>
                        <span>{money(sale.change)}</span>
                    </div>
                    {sale.payment_method === 'Cash' && sale.change_khr > 0 && (
                        <div className="line">
                            <span>&nbsp;or</span>
                            <span>{riel(sale.change_khr)}</span>
                        </div>
                    )}
                </>
            )}
            {s.receiptFooter && (
                <>
                    <div className="rule" />
                    <span style={{ textAlign: 'center', whiteSpace: 'pre-line' }}>{s.receiptFooter}</span>
                </>
            )}
        </div>
    );
}
