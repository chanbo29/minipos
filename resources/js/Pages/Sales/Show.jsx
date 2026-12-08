import { Link } from '@inertiajs/react';
import AppLayout from '../../Layouts/AppLayout';
import Icon from '../../Components/Icon';
import Receipt from '../../Components/Receipt';
import { money } from '../../lib/format';

export default function SalesShow({ sale }) {
    return (
        <AppLayout title={sale.invoice_no}>
            <div className="page-head">
                <div>
                    <Link href="/sales" className="btn btn-sm" style={{ marginBottom: 12 }}>
                        <Icon name="back" size={16} /> Sales history
                    </Link>
                    <h1 className="page-title mono">{sale.invoice_no}</h1>
                    <p className="page-sub">
                        {sale.date} · {money(sale.total)} paid by {sale.payment_method}
                    </p>
                </div>
                <button type="button" className="btn btn-primary" onClick={() => window.print()}>
                    <Icon name="print" size={18} /> Print receipt
                </button>
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 8 }}>
                <Receipt sale={sale} />
            </div>
        </AppLayout>
    );
}
