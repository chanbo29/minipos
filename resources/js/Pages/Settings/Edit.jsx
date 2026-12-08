import { useForm } from '@inertiajs/react';
import { useEffect, useMemo, useState } from 'react';
import AppLayout from '../../Layouts/AppLayout';
import Icon from '../../Components/Icon';
import Receipt from '../../Components/Receipt';
import { money } from '../../lib/format';

// Quick choices for the Products Excel columns.
const PRESETS = [
    ['All columns', null],
    ['Without buy price & profit', ['no', 'name', 'category', 'barcode', 'price', 'stock', 'value_sell', 'expiry_date', 'expiry_status', 'status']],
    ['Stock check', ['no', 'name', 'category', 'barcode', 'stock', 'expiry_date', 'expiry_status']],
];

// Quick choices for the Reports Excel: sheets, and columns of the "All sales" sheet.
const REPORT_SHEET_PRESETS = [
    ['All sheets', null],
    ['Summary only', ['summary']],
    ['Summary + sales list', ['summary', 'sales']],
];
const REPORT_COLUMN_PRESETS = [
    ['Standard', ['invoice_no', 'date', 'cashier', 'items', 'payment_method', 'subtotal', 'discount', 'tax', 'total', 'total_khr', 'profit']],
    ['All columns', null],
    ['Without profit', ['invoice_no', 'date', 'cashier', 'items', 'payment_method', 'cash_currency', 'subtotal', 'discount', 'tax', 'total', 'total_khr']],
    ['Simple', ['invoice_no', 'date', 'payment_method', 'total']],
];

/**
 * Checkbox list with quick choices and a preview of the Excel column order.
 * Used by both "Excel export · Products" and "Excel export · Reports".
 */
function ColumnPicker({ options, value, onChange, presets = [], locked = [], minOne = false, previewLabel = 'Excel columns', letters = true }) {
    const allKeys = options.map((o) => o.key);
    const set = (keys) => onChange(allKeys.filter((k) => keys.includes(k) || locked.includes(k))); // keep the standard order
    const toggle = (key) => {
        if (locked.includes(key)) return;
        const next = value.includes(key) ? value.filter((k) => k !== key) : [...value, key];
        if (minOne && next.length === 0) return; // keep at least one
        set(next);
    };
    const same = (list) => {
        const want = allKeys.filter((k) => (list || allKeys).includes(k) || locked.includes(k));
        return want.length === value.length && want.every((k) => value.includes(k));
    };

    return (
        <>
            {presets.length > 0 && (
                <div className="preset-row" role="group" aria-label="Quick choices">
                    {presets.map(([label, list]) => (
                        <button key={label} type="button" className={'chip' + (same(list) ? ' active' : '')} onClick={() => set(list || allKeys)}>
                            {label}
                        </button>
                    ))}
                </div>
            )}
            <div className="col-grid">
                {options.map((o) => {
                    const isLocked = locked.includes(o.key);
                    return (
                        <label key={o.key} className={'col-option' + (value.includes(o.key) ? ' on' : '') + (isLocked ? ' locked' : '')}>
                            <input type="checkbox" checked={value.includes(o.key)} disabled={isLocked} onChange={() => toggle(o.key)} />
                            <span>{o.label}</span>
                            {isLocked && <small>always</small>}
                        </label>
                    );
                })}
            </div>
            <div>
                <span className="hint">
                    {previewLabel} ({value.length} of {allKeys.length}):
                </span>
                <div className="col-preview" aria-label={previewLabel}>
                    {value.map((k, i) => (
                        <span key={k}>
                            <b>{letters ? String.fromCharCode(65 + i) : i + 1}</b> {options.find((o) => o.key === k)?.label}
                        </span>
                    ))}
                </div>
            </div>
        </>
    );
}

export default function SettingsEdit({ settings, exportColumnOptions = [], reportSheetOptions = [], reportColumnOptions = [] }) {
    const form = useForm({
        shop_name: settings.shop_name || '',
        shop_address: settings.shop_address || '',
        shop_phone: settings.shop_phone || '',
        receipt_footer: settings.receipt_footer || '',
        receipt_show_khr: !!settings.receipt_show_khr,
        tax_rate: settings.tax_rate,
        khr_rate: settings.khr_rate,
        khqr_image: null,
        remove_khqr: false,
        product_export_columns: settings.product_export_columns || exportColumnOptions.map((c) => c.key),
        report_export_sheets: settings.report_export_sheets || reportSheetOptions.map((c) => c.key),
        report_export_columns: settings.report_export_columns || reportColumnOptions.map((c) => c.key),
    });
    const salesSheetOn = form.data.report_export_sheets.includes('sales');

    // Preview of a newly chosen QR image (before saving).
    const [preview, setPreview] = useState(null);
    useEffect(() => {
        if (!form.data.khqr_image) return setPreview(null);
        const url = URL.createObjectURL(form.data.khqr_image);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [form.data.khqr_image]);

    const qrSrc = preview || (!form.data.remove_khqr ? settings.khqr_image : null);

    const submit = (e) => {
        e.preventDefault();
        form.post('/settings', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => form.setData((d) => ({ ...d, khqr_image: null, remove_khqr: false })),
        });
    };

    // Example sale for the live receipt preview.
    const sample = useMemo(() => {
        const tax = Number(form.data.tax_rate) || 0;
        const rate = Number(form.data.khr_rate) || 0;
        const subtotal = 3.0;
        const taxAmount = Math.round(subtotal * tax) / 100;
        const total = Math.round((subtotal + taxAmount) * 100) / 100;
        return {
            invoice_no: 'INV-000123',
            date: new Date().toLocaleDateString('en-GB') + ' 09:30',
            cashier: 'Cashier',
            items: [
                { name: 'Mineral Water 500ml', quantity: 2, unit_price: 0.5, line_total: 1.0 },
                { name: 'Chocolate Bar', quantity: 2, unit_price: 1.0, line_total: 2.0 },
            ],
            subtotal,
            discount: 0,
            discount_percent: 0,
            tax_rate: tax,
            tax: taxAmount,
            total,
            total_khr: Math.round((total * rate) / 100) * 100,
            payment_method: 'Cash',
            cash_received: 5,
            change: Math.round((5 - total) * 100) / 100,
        };
    }, [form.data.tax_rate, form.data.khr_rate]);

    const receiptSettings = {
        shopName: form.data.shop_name,
        shopAddress: form.data.shop_address,
        shopPhone: form.data.shop_phone,
        receiptFooter: form.data.receipt_footer,
        receiptShowKhr: form.data.receipt_show_khr,
    };

    const err = form.errors;

    return (
        <AppLayout title="Settings">
            <form onSubmit={submit}>
                <div className="page-head">
                    <div>
                        <h1 className="page-title">Settings</h1>
                        <p className="page-sub">Shop details, receipt, tax, KHQR payment and Excel export. Only the owner can change these.</p>
                    </div>
                    <button type="submit" className="btn btn-primary" disabled={form.processing}>
                        <Icon name="check" size={18} /> {form.processing ? 'Saving…' : 'Save settings'}
                    </button>
                </div>

                <div className="settings">
                    <div className="settings-main">
                        {/* ---------- Tax & currency ---------- */}
                        <section className="card">
                            <div className="card-head">Tax &amp; currency</div>
                            <div className="card-body form-grid">
                                <div className="field">
                                    <label htmlFor="tax_rate">VAT rate (%)</label>
                                    <input id="tax_rate" className="input" type="number" step="0.01" min="0" max="100" value={form.data.tax_rate} onChange={(e) => form.setData('tax_rate', e.target.value)} />
                                    <span className="hint">Added to every sale after discount. Use 0 for no VAT.</span>
                                    {err.tax_rate && <span className="error">{err.tax_rate}</span>}
                                </div>
                                <div className="field">
                                    <label htmlFor="khr_rate">Exchange rate (riel per $1)</label>
                                    <input id="khr_rate" className="input" type="number" step="1" min="1" value={form.data.khr_rate} onChange={(e) => form.setData('khr_rate', e.target.value)} />
                                    <span className="hint">
                                        {money(10)} = {((Number(form.data.khr_rate) || 0) * 10).toLocaleString('en-US')} ៛
                                    </span>
                                    {err.khr_rate && <span className="error">{err.khr_rate}</span>}
                                </div>
                            </div>
                        </section>

                        {/* ---------- Receipt ---------- */}
                        <section className="card">
                            <div className="card-head">Receipt</div>
                            <div className="card-body form-grid">
                                <div className="field full">
                                    <label htmlFor="shop_name">Shop name</label>
                                    <input id="shop_name" className="input" value={form.data.shop_name} onChange={(e) => form.setData('shop_name', e.target.value)} />
                                    {err.shop_name && <span className="error">{err.shop_name}</span>}
                                </div>
                                <div className="field">
                                    <label htmlFor="shop_address">Address</label>
                                    <input id="shop_address" className="input" value={form.data.shop_address} onChange={(e) => form.setData('shop_address', e.target.value)} />
                                    {err.shop_address && <span className="error">{err.shop_address}</span>}
                                </div>
                                <div className="field">
                                    <label htmlFor="shop_phone">Phone</label>
                                    <input id="shop_phone" className="input" value={form.data.shop_phone} onChange={(e) => form.setData('shop_phone', e.target.value)} />
                                    {err.shop_phone && <span className="error">{err.shop_phone}</span>}
                                </div>
                                <div className="field full">
                                    <label htmlFor="receipt_footer">Message at the bottom</label>
                                    <input id="receipt_footer" className="input" value={form.data.receipt_footer} onChange={(e) => form.setData('receipt_footer', e.target.value)} />
                                    {err.receipt_footer && <span className="error">{err.receipt_footer}</span>}
                                </div>
                                <label className="check full">
                                    <input type="checkbox" checked={form.data.receipt_show_khr} onChange={(e) => form.setData('receipt_show_khr', e.target.checked)} />
                                    Show the total in riel (KHR) on the receipt
                                </label>
                            </div>
                        </section>

                        {/* ---------- KHQR ---------- */}
                        <section className="card">
                            <div className="card-head">KHQR payment</div>
                            <div className="card-body khqr-setting">
                                <div className="qr-box">
                                    {qrSrc ? <img src={qrSrc} alt="KHQR code" /> : <span>No QR image yet</span>}
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1, minWidth: 220 }}>
                                    <p style={{ margin: 0, color: 'var(--muted)', lineHeight: 1.5 }}>
                                        Upload your shop’s KHQR image (from your bank app). The cashier sees it on the New sale screen when the customer pays by KHQR.
                                    </p>
                                    <label className="btn" style={{ alignSelf: 'flex-start' }}>
                                        <Icon name="upload" size={18} /> {qrSrc ? 'Change image' : 'Upload image'}
                                        <input
                                            type="file"
                                            accept="image/png,image/jpeg,image/webp"
                                            className="sr-only"
                                            onChange={(e) => {
                                                const file = e.target.files?.[0] || null;
                                                form.setData((d) => ({ ...d, khqr_image: file, remove_khqr: false }));
                                                e.target.value = '';
                                            }}
                                        />
                                    </label>
                                    {qrSrc && (
                                        <button
                                            type="button"
                                            className="btn btn-danger"
                                            style={{ alignSelf: 'flex-start' }}
                                            onClick={() => form.setData((d) => ({ ...d, khqr_image: null, remove_khqr: true }))}
                                        >
                                            <Icon name="trash" size={16} /> Remove image
                                        </button>
                                    )}
                                    <span className="hint">PNG, JPG or WEBP, up to 4 MB.{preview && ' Press Save settings to keep this image.'}</span>
                                    {err.khqr_image && <span className="error">{err.khqr_image}</span>}
                                </div>
                            </div>
                        </section>

                        {/* ---------- Excel export columns ---------- */}
                        <section className="card">
                            <div className="card-head">Excel export · Products</div>
                            <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                                <p style={{ margin: 0, color: 'var(--muted)', lineHeight: 1.5 }}>
                                    Choose which columns go into the Excel file from the Products page (<strong>Export Excel</strong> and <strong>Export to Excel</strong> for selected
                                    products). Totals and formulas adjust automatically.
                                </p>
                                <ColumnPicker
                                    options={exportColumnOptions}
                                    value={form.data.product_export_columns}
                                    onChange={(v) => form.setData('product_export_columns', v)}
                                    presets={PRESETS}
                                    locked={['name']}
                                />
                                {err.product_export_columns && <span className="error">{err.product_export_columns}</span>}
                            </div>
                        </section>

                        {/* ---------- Excel export · Reports ---------- */}
                        <section className="card">
                            <div className="card-head">Excel export · Reports</div>
                            <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                                <p style={{ margin: 0, color: 'var(--muted)', lineHeight: 1.5 }}>
                                    Choose what goes into the Excel file from the Reports page (<strong>Download Excel</strong>). The PDF report is not changed.
                                </p>

                                <div className="subhead">1. Sheets in the file</div>
                                <ColumnPicker
                                    options={reportSheetOptions}
                                    value={form.data.report_export_sheets}
                                    onChange={(v) => form.setData('report_export_sheets', v)}
                                    presets={REPORT_SHEET_PRESETS}
                                    minOne
                                    previewLabel="Sheet tabs"
                                    letters={false}
                                />
                                {err.report_export_sheets && <span className="error">{err.report_export_sheets}</span>}

                                <div className="subhead sep">
                                    2. Columns in the “All sales” sheet
                                    {!salesSheetOn && <span className="subhead-note">Turn on the “All sales” sheet to use these.</span>}
                                </div>
                                <div className={salesSheetOn ? '' : 'is-off'} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                                    <ColumnPicker
                                        options={reportColumnOptions}
                                        value={form.data.report_export_columns}
                                        onChange={(v) => form.setData('report_export_columns', v)}
                                        presets={REPORT_COLUMN_PRESETS}
                                        locked={['invoice_no']}
                                    />
                                </div>
                                {err.report_export_columns && <span className="error">{err.report_export_columns}</span>}
                            </div>
                        </section>
                    </div>

                    {/* ---------- Live receipt preview ---------- */}
                    <aside className="settings-preview">
                        <div className="card-head" style={{ border: 'none', padding: '0 0 12px' }}>
                            Receipt preview
                        </div>
                        <Receipt sale={sample} settings={receiptSettings} print={false} />
                    </aside>
                </div>
            </form>
        </AppLayout>
    );
}
