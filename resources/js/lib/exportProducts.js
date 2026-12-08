// Build a products Excel (.xlsx) file in the browser.
// The xlsx library is loaded only when you click Export, so the page stays fast.

export async function fetchProducts(params) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
        if (Array.isArray(v)) v.forEach((x) => qs.append(`${k}[]`, x));
        else if (v !== undefined && v !== null && v !== '') qs.append(k, v);
    });
    const res = await fetch(`/products/export?${qs.toString()}`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
    if (!res.ok) throw new Error('Could not load the products (' + res.status + ').');
    return res.json();
}

const r2 = (n) => Math.round(Number(n || 0) * 100) / 100;

const expiryText = (days) => {
    if (days === null || days === undefined) return '';
    if (days < 0) return `Expired ${Math.abs(days)} day(s) ago`;
    if (days === 0) return 'Expires today';
    return `In ${days} day(s)`;
};

// Every column the file can have. Settings → Excel export chooses which ones are used.
// A formula is only written when the columns it needs are also in the file; otherwise the value is written.
const COLUMNS = {
    no: { head: 'No', wch: 5, value: (p, i) => i + 1 },
    name: { head: 'Product', wch: 28, value: (p) => p.name },
    category: { head: 'Category', wch: 14, value: (p) => p.category || '' },
    barcode: { head: 'Barcode', wch: 16, value: (p) => p.barcode || '' },
    cost_price: { head: 'Buy price ($)', wch: 12, money: true, value: (p) => r2(p.cost_price) },
    price: { head: 'Sell price ($)', wch: 12, money: true, value: (p) => r2(p.price) },
    profit: { head: 'Profit ($)', wch: 11, money: true, needs: ['price', 'cost_price'], formula: (c, r) => `${c.price}${r}-${c.cost_price}${r}`, value: (p) => r2(p.price - p.cost_price) },
    margin: {
        head: 'Margin (%)',
        wch: 11,
        needs: ['price', 'cost_price'],
        formula: (c, r) => `IF(${c.price}${r}=0,0,ROUND((${c.price}${r}-${c.cost_price}${r})/${c.price}${r}*100,1))`,
        value: (p) => (p.price ? Math.round(((p.price - p.cost_price) / p.price) * 1000) / 10 : 0),
    },
    stock: { head: 'Stock', wch: 8, total: true, value: (p) => p.stock },
    value_buy: { head: 'Stock value at buy ($)', wch: 20, money: true, total: true, needs: ['cost_price', 'stock'], formula: (c, r) => `${c.cost_price}${r}*${c.stock}${r}`, value: (p) => r2(p.cost_price * p.stock) },
    value_sell: { head: 'Stock value at sell ($)', wch: 20, money: true, total: true, needs: ['price', 'stock'], formula: (c, r) => `${c.price}${r}*${c.stock}${r}`, value: (p) => r2(p.price * p.stock) },
    expiry_date: { head: 'Expiry date', wch: 13, value: (p) => p.expiry_date || '' },
    expiry_status: { head: 'Expiry status', wch: 22, value: (p) => expiryText(p.expiry_days) },
    status: { head: 'Status', wch: 9, value: (p) => (p.is_active ? 'Active' : 'Hidden') },
};
const ALL = Object.keys(COLUMNS);

export async function downloadProductsExcel(data, label) {
    const XLSX = await import('xlsx');
    const rows = data.products;
    const keys = (Array.isArray(data.columns) && data.columns.length ? data.columns : ALL).filter((k) => COLUMNS[k]);

    // Column letter for each chosen key (A, B, C…).
    const letter = {};
    keys.forEach((k, i) => (letter[k] = XLSX.utils.encode_col(i)));
    const lastCol = XLSX.utils.encode_col(keys.length - 1);

    const top = 4; // table header row (1-based): rows 1-2 = title, row 3 = empty
    const aoa = [[`${data.shop} — Products`], [`${label} · ${rows.length} products · exported ${data.generated} by ${data.generated_by}`], [], keys.map((k) => COLUMNS[k].head)];

    rows.forEach((p, i) => {
        const r = top + 1 + i;
        aoa.push(
            keys.map((k) => {
                const col = COLUMNS[k];
                const v = col.value(p, i);
                if (col.formula && col.needs.every((n) => letter[n])) return { f: col.formula(letter, r), v };
                return v;
            }),
        );
    });

    // Totals row (SUM formulas) for Stock and stock values, when they are in the file.
    const first = top + 1;
    const last = top + rows.length;
    const totalKeys = keys.filter((k) => COLUMNS[k].total);
    if (rows.length && totalKeys.length) {
        aoa.push([]);
        const label = keys.includes('name') ? 'name' : keys[0];
        aoa.push(keys.map((k) => (COLUMNS[k].total ? { f: `SUM(${letter[k]}${first}:${letter[k]}${last})` } : k === label ? 'TOTAL' : '')));
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = keys.map((k) => ({ wch: COLUMNS[k].wch }));
    ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: Math.max(keys.length - 1, 0) } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: Math.max(keys.length - 1, 0) } },
    ];
    if (rows.length) ws['!autofilter'] = { ref: `A${top}:${lastCol}${last}` };

    // Money columns show 2 decimals.
    keys.filter((k) => COLUMNS[k].money).forEach((k) => {
        for (let r = first; r <= last + 2; r++) {
            const cell = ws[`${letter[k]}${r}`];
            if (cell && (typeof cell.v === 'number' || cell.f)) cell.z = '0.00';
        }
    });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Products');
    const stamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `MiniPOS-products_${stamp}.xlsx`);
}
