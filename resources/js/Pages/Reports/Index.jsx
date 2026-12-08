import { Link, router } from '@inertiajs/react';
import { useState } from 'react';
import AppLayout from '../../Layouts/AppLayout';
import Icon from '../../Components/Icon';
import { money } from '../../lib/format';
import { downloadExcel, downloadPdf, fetchReport } from '../../lib/exportReport';

const PERIODS = [
    ['today', 'Today'],
    ['week', 'Last 7 days'],
    ['month', 'This month'],
    ['custom', 'Custom'],
];

export default function ReportsIndex({ period, from, to, label, summary, chart, topProducts, payments, lowStock, expiring }) {
    const [customFrom, setCustomFrom] = useState(from);
    const [customTo, setCustomTo] = useState(to);
    const [busy, setBusy] = useState(null); // 'excel' | 'pdf'
    const [error, setError] = useState(null);
    const max = Math.max(...chart.map((d) => d.total), 1);

    const go = (params) => router.get('/reports', params, { preserveScroll: true, preserveState: true, replace: true });

    const params = period === 'custom' ? { period, from, to } : { period };

    const download = async (kind) => {
        setBusy(kind);
        setError(null);
        try {
            const data = await fetchReport(params);
            if (kind === 'excel') await downloadExcel(data);
            else await downloadPdf(data);
        } catch (e) {
            setError(e.message || 'Download failed.');
        } finally {
            setBusy(null);
        }
    };

    return (
        <AppLayout title="Reports">
            <div className="page-head">
                <div>
                    <h1 className="page-title">Reports</h1>
                    <p className="page-sub">{label}</p>
                </div>
                <div className="export-buttons">
                    <button type="button" className="btn" onClick={() => download('excel')} disabled={!!busy}>
                        <Icon name="sheet" size={18} /> {busy === 'excel' ? 'Preparing…' : 'Download Excel'}
                    </button>
                    <button type="button" className="btn btn-primary" onClick={() => download('pdf')} disabled={!!busy}>
                        <Icon name="file" size={18} /> {busy === 'pdf' ? 'Preparing…' : 'Download PDF'}
                    </button>
                </div>
            </div>

            {/* ---------- Period picker ---------- */}
            <div className="period-bar card">
                <div className="period-tabs" role="tablist" aria-label="Report period">
                    {PERIODS.map(([key, text]) => (
                        <button
                            key={key}
                            type="button"
                            role="tab"
                            aria-selected={period === key}
                            className={period === key ? 'active' : ''}
                            onClick={() => (key === 'custom' ? go({ period: 'custom', from: customFrom, to: customTo }) : go({ period: key }))}
                        >
                            {text}
                        </button>
                    ))}
                </div>
                {period === 'custom' && (
                    <form
                        className="period-custom"
                        onSubmit={(e) => {
                            e.preventDefault();
                            go({ period: 'custom', from: customFrom, to: customTo });
                        }}
                    >
                        <label>
                            From
                            <input type="date" className="input" value={customFrom} max={customTo} onChange={(e) => setCustomFrom(e.target.value)} />
                        </label>
                        <label>
                            To
                            <input type="date" className="input" value={customTo} min={customFrom} onChange={(e) => setCustomTo(e.target.value)} />
                        </label>
                        <button type="submit" className="btn btn-primary">
                            Show
                        </button>
                    </form>
                )}
            </div>
            {error && (
                <div className="alert" style={{ marginBottom: 16 }}>
                    {error}
                </div>
            )}

            {/* ---------- Summary ---------- */}
            <div className="stats">
                <div className="card stat">
                    <div className="stat-label">Revenue</div>
                    <div className="stat-value">{money(summary.revenue)}</div>
                    <div className="hint">VAT collected {money(summary.tax)}</div>
                </div>
                <div className="card stat">
                    <div className="stat-label">Profit</div>
                    <div className="stat-value" style={{ color: summary.profit < 0 ? 'var(--red)' : 'var(--green)' }}>{money(summary.profit)}</div>
                    <div className="hint">{summary.margin}% margin · discounts {money(summary.discount)}</div>
                </div>
                <div className="card stat">
                    <div className="stat-label">Orders</div>
                    <div className="stat-value">{summary.orders}</div>
                    <div className="hint">{summary.items} {summary.items === 1 ? 'item' : 'items'} sold</div>
                </div>
                <div className="card stat">
                    <div className="stat-label">Average order</div>
                    <div className="stat-value">{money(summary.average)}</div>
                </div>
            </div>

            {/* ---------- Expiring soon (always shown when there is something) ---------- */}
            {expiring.length > 0 && (
                <section className="card expiring-card" aria-label="Expiring soon">
                    <div className="card-head expiring-head">
                        <Icon name="alert" size={18} /> Expired or expiring in 7 days
                        <span className="badge badge-amber">{expiring.length}</span>
                    </div>
                    <div className="table-wrap">
                        <table className="table">
                            <thead>
                                <tr>
                                    <th scope="col">Product</th>
                                    <th scope="col">Expiry date</th>
                                    <th scope="col">Status</th>
                                    <th scope="col" className="num">
                                        In stock
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {expiring.map((p) => (
                                    <tr key={p.id}>
                                        <td style={{ fontWeight: 600 }}>{p.name}</td>
                                        <td>{p.date}</td>
                                        <td>
                                            <ExpiryBadge days={p.days} />
                                        </td>
                                        <td className="num">{p.stock}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div style={{ padding: '12px 16px', borderTop: '1px solid var(--line)' }}>
                        <Link href="/products">Update expiry dates in Products →</Link>
                    </div>
                </section>
            )}

            <div className="report-grid">
                <section className="card" aria-label="Revenue chart">
                    <div className="card-head">Revenue {chart.length > 1 ? (chart[0].date.length > 8 ? 'by day' : 'by month') : ''}</div>
                    <div className={'bars' + (chart.length > 14 ? ' bars-dense' : '')}>
                        {chart.map((d) => (
                            <div key={d.date} className="bar-col" title={`${d.date}: ${money(d.total)} · ${d.orders} orders`}>
                                {chart.length <= 14 && <span className="bar-value">{d.total > 0 ? money(d.total) : ''}</span>}
                                <div className="bar" style={{ height: `${(d.total / max) * 100}%` }} />
                                {(chart.length <= 14 || chart.indexOf(d) % Math.ceil(chart.length / 10) === 0) && <span className="bar-label">{d.label}</span>}
                            </div>
                        ))}
                    </div>
                </section>

                <section className="card" aria-label="Top products">
                    <div className="card-head">Top products</div>
                    <table className="table">
                        <thead>
                            <tr>
                                <th scope="col">Product</th>
                                <th scope="col" className="num">
                                    Sold
                                </th>
                                <th scope="col" className="num">
                                    Revenue
                                </th>
                                <th scope="col" className="num">
                                    Profit
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {topProducts.map((p) => (
                                <tr key={p.name}>
                                    <td style={{ fontWeight: 600 }}>{p.name}</td>
                                    <td className="num">{p.qty}</td>
                                    <td className="num">{money(p.revenue)}</td>
                                    <td className="num" style={{ color: p.profit < 0 ? 'var(--red)' : 'var(--green)', fontWeight: 600 }}>
                                        {money(p.profit)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {topProducts.length === 0 && <div className="empty">No sales in this period.</div>}
                </section>

                <section className="card" aria-label="Payment methods">
                    <div className="card-head">Payment methods</div>
                    <table className="table">
                        <thead>
                            <tr>
                                <th scope="col">Method</th>
                                <th scope="col" className="num">
                                    Orders
                                </th>
                                <th scope="col" className="num">
                                    Total
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {payments.map((p) => (
                                <tr key={p.method}>
                                    <td>
                                        <span className="badge badge-blue">{p.method}</span>
                                    </td>
                                    <td className="num">{p.orders}</td>
                                    <td className="num" style={{ fontWeight: 600 }}>
                                        {money(p.total)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {payments.length === 0 && <div className="empty">No sales in this period.</div>}
                </section>

                <section className="card" aria-label="Low stock">
                    <div className="card-head">Low stock</div>
                    <table className="table">
                        <thead>
                            <tr>
                                <th scope="col">Product</th>
                                <th scope="col" className="num">
                                    Left
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {lowStock.map((p) => (
                                <tr key={p.id}>
                                    <td style={{ fontWeight: 600 }}>{p.name}</td>
                                    <td className="num">
                                        <span className="badge badge-amber">{p.stock}</span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {lowStock.length === 0 ? (
                        <div className="empty">All products are well stocked.</div>
                    ) : (
                        <div style={{ padding: '12px 16px', borderTop: '1px solid var(--line)' }}>
                            <Link href="/products">Restock in Products →</Link>
                        </div>
                    )}
                </section>
            </div>
        </AppLayout>
    );
}

export function ExpiryBadge({ days }) {
    if (days === null || days === undefined) return null;
    if (days < 0) return <span className="badge badge-red">Expired {Math.abs(days)} {Math.abs(days) === 1 ? 'day' : 'days'} ago</span>;
    if (days === 0) return <span className="badge badge-red">Expires today</span>;
    if (days <= 7) return <span className="badge badge-amber">In {days} {days === 1 ? 'day' : 'days'}</span>;
    return <span className="badge badge-gray">In {days} days</span>;
}
