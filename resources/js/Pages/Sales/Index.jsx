import { router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import AppLayout from '../../Layouts/AppLayout';
import Pagination from '../../Components/Pagination';
import { money } from '../../lib/format';

export default function SalesIndex({ sales, filters }) {
    const [search, setSearch] = useState(filters.search || '');
    const [date, setDate] = useState(filters.date || '');

    const apply = (e) => {
        e?.preventDefault();
        router.get('/sales', { search, date }, { preserveState: true, replace: true });
    };

    // Live search: results update 300 ms after you stop typing or pick a date.
    const firstRun = useRef(true);
    useEffect(() => {
        if (firstRun.current) {
            firstRun.current = false;
            return;
        }
        const t = setTimeout(() => router.get('/sales', { search, date }, { preserveState: true, preserveScroll: true, replace: true }), 300);
        return () => clearTimeout(t);
    }, [search, date]);

    const reset = () => {
        setSearch('');
        setDate('');
        router.get('/sales', {}, { replace: true });
    };

    return (
        <AppLayout title="Sales history">
            <div className="page-head">
                <div>
                    <h1 className="page-title">Sales history</h1>
                    <p className="page-sub">{sales.total} sales · search by invoice, product or barcode · click a row to reprint</p>
                </div>
            </div>

            <div className="card">
                <form style={{ display: 'flex', flexWrap: 'wrap', gap: 10, padding: 16 }} onSubmit={apply}>
                    <label className="sr-only" htmlFor="sale-search">
                        Invoice number, product name or barcode
                    </label>
                    <input id="sale-search" type="search" className="input" style={{ flex: '1 1 240px' }} placeholder="Invoice no., product name or scan a barcode" value={search} onChange={(e) => setSearch(e.target.value)} />
                    <label className="sr-only" htmlFor="sale-date">
                        Date
                    </label>
                    <input id="sale-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                    <button type="submit" className="btn">
                        Filter
                    </button>
                    {(filters.search || filters.date) && (
                        <button type="button" className="btn" onClick={reset}>
                            Reset
                        </button>
                    )}
                </form>

                <div className="table-wrap">
                    <table className="table">
                        <thead>
                            <tr>
                                <th scope="col">Invoice</th>
                                <th scope="col">Date</th>
                                <th scope="col">Cashier</th>
                                <th scope="col" className="num">
                                    Items
                                </th>
                                <th scope="col">Payment</th>
                                <th scope="col" className="num">
                                    Total
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {sales.data.map((s) => (
                                <tr key={s.id} className="row-link" onClick={() => router.get(`/sales/${s.id}`)}>
                                    <td>
                                        <a href={`/sales/${s.id}`} className="mono" style={{ fontWeight: 600 }} onClick={(e) => e.preventDefault()}>
                                            {s.invoice_no}
                                        </a>
                                    </td>
                                    <td>{s.date}</td>
                                    <td>{s.cashier}</td>
                                    <td className="num">{s.items}</td>
                                    <td>
                                        <span className="badge badge-blue">{s.payment_method}</span>
                                    </td>
                                    <td className="num" style={{ fontWeight: 700 }}>
                                        {money(s.total)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {sales.data.length === 0 && <div className="empty">No sales yet. Completed sales from the New sale screen appear here.</div>}
                </div>
                <Pagination links={sales.links} />
            </div>
        </AppLayout>
    );
}
