// Build Excel (.xlsx) and PDF report files in the browser.
// The libraries are loaded only when you click a download button, so normal pages stay fast.

const fileName = (data, ext) => `MiniPOS-report_${data.from}_to_${data.to}.${ext}`;
const round2 = (n) => Math.round(Number(n || 0) * 100) / 100;
const usd = (n) => '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export async function fetchReport(params) {
    const qs = new URLSearchParams(params).toString();
    const res = await fetch(`/reports/export?${qs}`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
    if (!res.ok) throw new Error('Could not load the report (' + res.status + ').');
    return res.json();
}

// Columns of the "All sales" sheet. Which ones are used is chosen in Settings → Excel export · Reports.
const SALES_COLUMNS = {
    invoice_no: { head: 'Invoice', wch: 13, value: (r) => r.invoice_no },
    date: { head: 'Date', wch: 17, value: (r) => r.date },
    cashier: { head: 'Cashier', wch: 16, value: (r) => r.cashier },
    items: { head: 'Items', wch: 7, value: (r) => r.items, total: true },
    payment_method: { head: 'Payment', wch: 10, value: (r) => r.payment_method },
    cash_currency: { head: 'Cash in', wch: 8, value: (r) => r.cash_currency || '' },
    subtotal: { head: 'Subtotal (USD)', wch: 14, value: (r) => round2(r.subtotal), money: true, total: true },
    discount: { head: 'Discount (USD)', wch: 14, value: (r) => round2(r.discount), money: true, total: true },
    tax: { head: 'VAT (USD)', wch: 11, value: (r) => round2(r.tax), money: true, total: true },
    total: { head: 'Total (USD)', wch: 12, value: (r) => round2(r.total), money: true, total: true },
    total_khr: { head: 'Total (៛)', wch: 13, value: (r) => Number(r.total_khr || 0), riel: true, total: true },
    profit: { head: 'Profit (USD)', wch: 12, value: (r) => round2(r.profit), money: true, total: true },
};
const DEFAULT_SHEETS = ['summary', 'by_day', 'top_products', 'sales'];
const DEFAULT_COLUMNS = ['invoice_no', 'date', 'cashier', 'items', 'payment_method', 'subtotal', 'discount', 'tax', 'total', 'total_khr', 'profit'];

export async function downloadExcel(data) {
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    const s = data.summary;
    const sheets = data.sheets?.length ? data.sheets : DEFAULT_SHEETS;
    const money = (ws, cols, firstRow, lastRow, fmt = '#,##0.00') => {
        cols.forEach((c) => {
            for (let r = firstRow; r <= lastRow; r++) {
                const cell = ws[XLSX.utils.encode_cell({ r, c })];
                if (cell && cell.t === 'n') cell.z = fmt;
            }
        });
    };

    // Summary
    if (sheets.includes('summary')) {
        const summary = XLSX.utils.aoa_to_sheet([
            [`${data.shop} — Sales report`],
            ['Period', data.label],
            ['Generated', `${data.generated} by ${data.generated_by}`],
            [],
            ['Revenue (USD)', round2(s.revenue)],
            ['Profit (USD)', round2(s.profit)],
            ['Margin (%)', s.margin],
            ['Orders', s.orders],
            ['Items sold', s.items],
            ['Average order (USD)', round2(s.average)],
            ['Discounts given (USD)', round2(s.discount)],
            ['VAT collected (USD)', round2(s.tax)],
            [],
            ['Payment method', 'Orders', 'Total (USD)'],
            ...data.payments.map((p) => [p.method, p.orders, round2(p.total)]),
        ]);
        summary['!cols'] = [{ wch: 24 }, { wch: 34 }, { wch: 14 }];
        XLSX.utils.book_append_sheet(wb, summary, 'Summary');
    }

    // Revenue by day / month
    if (sheets.includes('by_day')) {
        const days = XLSX.utils.aoa_to_sheet([['Date', 'Orders', 'Revenue (USD)'], ...data.chart.map((d) => [d.date, d.orders, round2(d.total)])]);
        days['!cols'] = [{ wch: 14 }, { wch: 10 }, { wch: 16 }];
        money(days, [2], 1, data.chart.length);
        XLSX.utils.book_append_sheet(wb, days, 'By day');
    }

    // Top products
    if (sheets.includes('top_products')) {
        const top = XLSX.utils.aoa_to_sheet([
            ['Product', 'Qty sold', 'Revenue (USD)', 'Profit (USD)'],
            ...data.topProducts.map((p) => [p.name, p.qty, round2(p.revenue), round2(p.profit)]),
        ]);
        top['!cols'] = [{ wch: 28 }, { wch: 10 }, { wch: 16 }, { wch: 14 }];
        money(top, [2, 3], 1, data.topProducts.length);
        XLSX.utils.book_append_sheet(wb, top, 'Top products');
    }

    // Every sale, with the chosen columns and a TOTAL row (SUM formulas)
    if (sheets.includes('sales')) {
        const keys = (data.columns?.length ? data.columns : DEFAULT_COLUMNS).filter((k) => SALES_COLUMNS[k]);
        const cols = keys.map((k) => SALES_COLUMNS[k]);
        const n = data.sales.length;
        const rows = [cols.map((c) => c.head), ...data.sales.map((r) => cols.map((c) => c.value(r)))];
        if (n > 0) {
            rows.push(
                cols.map((c, i) => {
                    if (i === 0) return 'TOTAL';
                    if (!c.total) return '';
                    return null; // formula below
                }),
            );
        }
        const ws = XLSX.utils.aoa_to_sheet(rows);
        if (n > 0) {
            cols.forEach((c, i) => {
                if (!c.total || i === 0) return;
                const col = XLSX.utils.encode_col(i);
                const sum = data.sales.reduce((t, r) => t + Number(c.value(r) || 0), 0);
                ws[XLSX.utils.encode_cell({ r: n + 1, c: i })] = { t: 'n', f: `SUM(${col}2:${col}${n + 1})`, v: c.riel ? sum : round2(sum) };
            });
        }
        cols.forEach((c, i) => {
            if (c.money) money(ws, [i], 1, n + 1);
            if (c.riel) money(ws, [i], 1, n + 1, '#,##0');
        });
        ws['!cols'] = cols.map((c) => ({ wch: c.wch }));
        ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(n, 1), c: cols.length - 1 } }) };
        XLSX.utils.book_append_sheet(wb, ws, 'Sales');
    }

    XLSX.writeFile(wb, fileName(data, 'xlsx'));
}

export async function downloadPdf(data) {
    const { jsPDF } = await import('jspdf');
    const { default: autoTable } = await import('jspdf-autotable');
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const W = doc.internal.pageSize.getWidth();
    const blue = [37, 99, 235];
    const s = data.summary;

    // Header
    doc.setFillColor(30, 58, 138);
    doc.rect(0, 0, W, 78, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(20);
    doc.text(`${data.shop} — Sales report`, 40, 40);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.text(data.label, 40, 60);
    doc.text(`Generated ${data.generated} by ${data.generated_by}`, W - 40, 60, { align: 'right' });

    // Summary boxes
    const boxes = [
        ['Revenue', usd(s.revenue)],
        ['Profit', `${usd(s.profit)} (${s.margin}%)`],
        ['Orders', String(s.orders)],
        ['Items sold', String(s.items)],
    ];
    const bw = (W - 80 - 3 * 10) / 4;
    boxes.forEach(([label, value], i) => {
        const x = 40 + i * (bw + 10);
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(229, 231, 235);
        doc.roundedRect(x, 98, bw, 54, 6, 6, 'FD');
        doc.setTextColor(100, 116, 139);
        doc.setFontSize(9);
        doc.text(label, x + 10, 116);
        doc.setTextColor(15, 23, 42);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(13);
        doc.text(value, x + 10, 138);
        doc.setFont('helvetica', 'normal');
    });
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(`Average order ${usd(s.average)} · Discounts ${usd(s.discount)} · VAT collected ${usd(s.tax)}`, 40, 170);

    const table = (title, head, body, startY) => {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.setTextColor(15, 23, 42);
        doc.text(title, 40, startY);
        autoTable(doc, {
            startY: startY + 8,
            head: [head],
            body: body.length ? body : [[{ content: 'No data for this period', colSpan: head.length, styles: { halign: 'center', textColor: [100, 116, 139] } }]],
            margin: { left: 40, right: 40 },
            styles: { fontSize: 9, cellPadding: 5 },
            headStyles: { fillColor: blue, textColor: 255 },
            alternateRowStyles: { fillColor: [248, 250, 252] },
        });
        return doc.lastAutoTable.finalY + 26;
    };

    let y = 196;
    y = table('Revenue by ' + (data.chart.length && data.chart[0].date.length > 8 ? 'day' : 'month'), ['Date', 'Orders', 'Revenue'], data.chart.filter((d) => d.orders > 0).map((d) => [d.date, d.orders, usd(d.total)]), y);
    y = table('Top products', ['Product', 'Qty', 'Revenue', 'Profit'], data.topProducts.map((p) => [p.name, p.qty, usd(p.revenue), usd(p.profit)]), y);
    y = table('Payment methods', ['Method', 'Orders', 'Total'], data.payments.map((p) => [p.method, p.orders, usd(p.total)]), y);
    table('All sales', ['Invoice', 'Date', 'Cashier', 'Items', 'Payment', 'Total'], data.sales.map((r) => [r.invoice_no, r.date, r.cashier, r.items, r.payment_method, usd(r.total)]), y);

    // Page numbers
    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text(`MiniPOS · Page ${i} of ${pages}`, W / 2, doc.internal.pageSize.getHeight() - 20, { align: 'center' });
    }

    doc.save(fileName(data, 'pdf'));
}
