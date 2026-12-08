import { router, useForm } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import AppLayout from '../../Layouts/AppLayout';
import Icon from '../../Components/Icon';
import Pagination from '../../Components/Pagination';
import { money } from '../../lib/format';
import { ExpiryBadge } from '../Reports/Index';
import { downloadProductsExcel, fetchProducts } from '../../lib/exportProducts';

const EMPTY = { name: '', category_id: '', new_category: '', barcode: '', cost_price: '', price: '', stock: '', expiry_date: '', is_active: true, image: null, remove_image: false };
const NEW = '__new';

export default function ProductsIndex({ products, categories, filters }) {
    const [search, setSearch] = useState(filters.search || '');
    const [editing, setEditing] = useState(null); // null = closed, {} = new, product = edit
    const form = useForm(EMPTY);

    const applyFilters = (next) => {
        router.get('/products', { search, category: filters.category || '', ...next }, { preserveState: true, preserveScroll: true, replace: true });
    };

    // Live search: results update 300 ms after you stop typing.
    const firstRun = useRef(true);
    useEffect(() => {
        if (firstRun.current) {
            firstRun.current = false;
            return;
        }
        const t = setTimeout(() => applyFilters({ page: 1 }), 300);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    const openNew = () => {
        form.clearErrors();
        form.setData({ ...EMPTY, category_id: categories[0]?.id ?? '' });
        setEditing({});
    };

    const openEdit = (p) => {
        form.clearErrors();
        form.setData({
            name: p.name,
            category_id: p.category_id,
            new_category: '',
            barcode: p.barcode || '',
            cost_price: p.cost_price,
            price: p.price,
            stock: p.stock,
            expiry_date: p.expiry_date || '',
            is_active: p.is_active,
            image: null,
            remove_image: false,
        });
        setEditing(p);
    };

    const close = () => setEditing(null);

    // Profit per item for the form (sell − buy).
    const buy = parseFloat(form.data.cost_price);
    const sell = parseFloat(form.data.price);
    const hasBoth = !Number.isNaN(buy) && !Number.isNaN(sell);
    const profit = hasBoth ? Math.round((sell - buy) * 100) / 100 : null;
    const margin = hasBoth && sell > 0 ? Math.round(((sell - buy) / sell) * 1000) / 10 : null;

    // Preview of a newly chosen photo (before saving).
    const [preview, setPreview] = useState(null);
    useEffect(() => {
        if (!form.data.image) return setPreview(null);
        const url = URL.createObjectURL(form.data.image);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [form.data.image]);
    const shownImage = preview || (!form.data.remove_image ? editing?.image : null);

    const submit = (e) => {
        e.preventDefault();
        const options = { preserveScroll: true, onSuccess: close };
        // "+ New category" chosen: send the name, the server creates the category.
        // Files need multipart/form-data, so edits are sent as POST + _method=PUT.
        form.transform((d) => ({
            ...(d.category_id === NEW ? { ...d, category_id: null } : { ...d, new_category: '' }),
            is_active: d.is_active ? 1 : 0,
            remove_image: d.remove_image ? 1 : 0,
            ...(editing?.id ? { _method: 'put' } : {}),
        }));
        const url = editing?.id ? `/products/${editing.id}` : '/products';
        form.post(url, { ...options, forceFormData: true });
    };

    // ----- Select products (checkboxes) -----
    const [selected, setSelected] = useState(() => new Set()); // product ids, kept across pages
    const [allMatching, setAllMatching] = useState(false); // every product matching the search
    const [exporting, setExporting] = useState(false);
    const [exportError, setExportError] = useState(null);

    const pageIds = products.data.map((p) => p.id);
    const pageAllSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
    const pageSomeSelected = pageIds.some((id) => selected.has(id));
    const count = allMatching ? products.total : selected.size;

    // A new search or category means "all matching" no longer applies.
    useEffect(() => setAllMatching(false), [filters.search, filters.category]);

    const toggle = (id) => {
        setAllMatching(false);
        setSelected((prev) => {
            const next = new Set(prev);
            next.has(id) ? next.delete(id) : next.add(id);
            return next;
        });
    };
    const togglePage = () => {
        setAllMatching(false);
        setSelected((prev) => {
            const next = new Set(prev);
            if (pageAllSelected) pageIds.forEach((id) => next.delete(id));
            else pageIds.forEach((id) => next.add(id));
            return next;
        });
    };
    const clearSelection = () => {
        setSelected(new Set());
        setAllMatching(false);
    };
    const selectionParams = () =>
        allMatching ? { all: 1, search: filters.search || '', category: filters.category || '' } : { ids: [...selected] };

    const exportExcel = async (params, label) => {
        setExporting(true);
        setExportError(null);
        try {
            const data = await fetchProducts(params);
            await downloadProductsExcel(data, label);
        } catch (e) {
            setExportError(e.message || 'Export failed.');
        } finally {
            setExporting(false);
        }
    };

    const bulk = (action) => {
        const words = { hide: 'Hide', show: 'Show', delete: 'Delete' };
        if (action === 'delete' && !window.confirm(`Delete ${count} selected ${count === 1 ? 'product' : 'products'}? Products with sales history will be hidden instead.`)) return;
        router.post('/products/bulk', { action, ...selectionParams() }, { preserveScroll: true, onSuccess: () => action === 'delete' && clearSelection() });
        return words[action];
    };

    const remove = (p) => {
        if (!window.confirm(`Delete "${p.name}"?`)) return;
        router.delete(`/products/${p.id}`, { preserveScroll: true });
    };

    return (
        <AppLayout title="Products">
            <div className="page-head">
                <div>
                    <h1 className="page-title">Products</h1>
                    <p className="page-sub">{products.total} {products.total === 1 ? 'product' : 'products'} · prices in USD</p>
                </div>
                <div className="export-buttons">
                    <button
                        type="button"
                        className="btn"
                        disabled={exporting || products.total === 0}
                        onClick={() =>
                            exportExcel(
                                { all: 1, search: filters.search || '', category: filters.category || '' },
                                filters.search || filters.category ? 'Filtered products' : 'All products',
                            )
                        }
                    >
                        <Icon name="sheet" size={18} /> {exporting ? 'Preparing…' : 'Export Excel'}
                    </button>
                    <button type="button" className="btn btn-primary" onClick={openNew}>
                        <Icon name="plus" size={18} /> Add product
                    </button>
                </div>
            </div>
            {exportError && (
                <div className="alert" style={{ marginBottom: 12 }}>
                    {exportError}
                </div>
            )}

            <div className="card">
                <form
                    style={{ display: 'flex', flexWrap: 'wrap', gap: 10, padding: 16 }}
                    onSubmit={(e) => {
                        e.preventDefault();
                        applyFilters({ page: 1 });
                    }}
                >
                    <label className="sr-only" htmlFor="product-search">
                        Search
                    </label>
                    <input
                        id="product-search"
                        type="search"
                        className="input"
                        style={{ flex: '1 1 260px' }}
                        placeholder="Search by name, barcode or category"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                    <label className="sr-only" htmlFor="product-cat">
                        Category
                    </label>
                    <select id="product-cat" className="select" value={filters.category || ''} onChange={(e) => applyFilters({ category: e.target.value, page: 1 })}>
                        <option value="">All categories</option>
                        {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.name}
                            </option>
                        ))}
                    </select>
                    <button type="submit" className="btn">
                        Search
                    </button>
                </form>

                {count > 0 && (
                    <div className="bulk-bar" role="region" aria-label="Selected products">
                        <span className="bulk-count">
                            <Icon name="check" size={16} stroke={2.6} /> {count} selected
                        </span>
                        <div className="bulk-actions">
                            <button type="button" className="btn btn-sm btn-primary" disabled={exporting} onClick={() => exportExcel(selectionParams(), 'Selected products')}>
                                <Icon name="sheet" size={16} /> {exporting ? 'Preparing…' : 'Export to Excel'}
                            </button>
                            <button type="button" className="btn btn-sm" onClick={() => bulk('show')}>
                                Show on POS
                            </button>
                            <button type="button" className="btn btn-sm" onClick={() => bulk('hide')}>
                                Hide from POS
                            </button>
                            <button type="button" className="btn btn-sm btn-danger" onClick={() => bulk('delete')}>
                                <Icon name="trash" size={15} /> Delete
                            </button>
                            <button type="button" className="btn btn-sm bulk-clear" onClick={clearSelection}>
                                Clear
                            </button>
                        </div>
                    </div>
                )}
                {pageAllSelected && products.total > pageIds.length && (
                    <div className="select-all-note">
                        {allMatching ? (
                            <>
                                All <strong>{products.total}</strong> products are selected.{' '}
                                <button type="button" onClick={clearSelection}>
                                    Clear selection
                                </button>
                            </>
                        ) : (
                            <>
                                All {pageIds.length} products on this page are selected.{' '}
                                <button type="button" onClick={() => setAllMatching(true)}>
                                    Select all {products.total} products
                                </button>
                            </>
                        )}
                    </div>
                )}

                <div className="table-wrap">
                    <table className="table">
                        <thead>
                            <tr>
                                <th scope="col" className="col-check">
                                    <input
                                        type="checkbox"
                                        className="row-check"
                                        aria-label="Select all products on this page"
                                        checked={pageAllSelected}
                                        ref={(el) => el && (el.indeterminate = !pageAllSelected && pageSomeSelected)}
                                        onChange={togglePage}
                                    />
                                </th>
                                <th scope="col">Product</th>
                                <th scope="col">Category</th>
                                <th scope="col">Barcode</th>
                                <th scope="col" className="num">
                                    Buy
                                </th>
                                <th scope="col" className="num">
                                    Sell
                                </th>
                                <th scope="col" className="num">
                                    Profit
                                </th>
                                <th scope="col" className="num">
                                    Stock
                                </th>
                                <th scope="col">Expiry</th>
                                <th scope="col">Status</th>
                                <th scope="col" className="num">
                                    <span className="sr-only">Actions</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {products.data.map((p) => (
                                <tr key={p.id} className={allMatching || selected.has(p.id) ? 'is-selected' : ''}>
                                    <td className="col-check">
                                        <input
                                            type="checkbox"
                                            className="row-check"
                                            aria-label={`Select ${p.name}`}
                                            checked={allMatching || selected.has(p.id)}
                                            onChange={() => (allMatching ? (setAllMatching(false), setSelected(new Set(pageIds.filter((id) => id !== p.id)))) : toggle(p.id))}
                                        />
                                    </td>
                                    <td>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                            <span className="thumb">{p.image ? <img src={p.image} alt="" loading="lazy" /> : <Icon name={p.category} size={18} stroke={1.6} />}</span>
                                            <span style={{ fontWeight: 600 }}>{p.name}</span>
                                        </div>
                                    </td>
                                    <td>{p.category}</td>
                                    <td className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}>
                                        {p.barcode || '—'}
                                    </td>
                                    <td className="num" style={{ color: 'var(--muted)' }}>
                                        {p.cost_price > 0 ? money(p.cost_price) : <span className="badge badge-gray">Not set</span>}
                                    </td>
                                    <td className="num" style={{ fontWeight: 600 }}>
                                        {money(p.price)}
                                    </td>
                                    <td className="num">
                                        {p.cost_price > 0 ? (
                                            <span style={{ fontWeight: 600, color: p.price - p.cost_price < 0 ? 'var(--red)' : 'var(--green)' }}>
                                                {money(p.price - p.cost_price)}
                                                <span className="hint" style={{ display: 'block', fontWeight: 500 }}>
                                                    {p.price > 0 ? Math.round(((p.price - p.cost_price) / p.price) * 1000) / 10 : 0}%
                                                </span>
                                            </span>
                                        ) : (
                                            '—'
                                        )}
                                    </td>
                                    <td className="num">
                                        {p.stock < 10 ? <span className="badge badge-amber">{p.stock}</span> : p.stock}
                                    </td>
                                    <td style={{ whiteSpace: 'nowrap' }}>
                                        {p.expiry_date ? (
                                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
                                                <span style={{ fontSize: 13 }}>{p.expiry_date.split('-').reverse().join('/')}</span>
                                                <ExpiryBadge days={p.expiry_days} />
                                            </div>
                                        ) : (
                                            <span style={{ color: 'var(--muted-2)' }}>—</span>
                                        )}
                                    </td>
                                    <td>{p.is_active ? <span className="badge badge-blue">Active</span> : <span className="badge badge-gray">Hidden</span>}</td>
                                    <td className="num" style={{ whiteSpace: 'nowrap' }}>
                                        <button type="button" className="btn btn-sm" onClick={() => openEdit(p)} aria-label={`Edit ${p.name}`}>
                                            <Icon name="edit" size={16} /> Edit
                                        </button>{' '}
                                        <button type="button" className="btn btn-sm btn-danger" onClick={() => remove(p)} aria-label={`Delete ${p.name}`}>
                                            <Icon name="trash" size={16} />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {products.data.length === 0 && <div className="empty">No products found.</div>}
                </div>
                <Pagination links={products.links} />
            </div>

            {editing && (
                <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && close()}>
                    <form className="modal" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="product-form-title">
                        <h2 className="modal-title" id="product-form-title">
                            {editing.id ? 'Edit product' : 'Add product'}
                        </h2>
                        <div className="form-grid">
                            <div className="field full">
                                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-2)' }}>Photo (optional)</span>
                                <div className="img-upload">
                                    <div className="img-preview">{shownImage ? <img src={shownImage} alt="Product photo" /> : <Icon name="box" size={26} stroke={1.6} />}</div>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                        <label className="btn btn-sm">
                                            <Icon name="upload" size={16} /> {shownImage ? 'Change photo' : 'Upload photo'}
                                            <input
                                                type="file"
                                                accept="image/png,image/jpeg,image/webp"
                                                className="sr-only"
                                                onChange={(e) => {
                                                    const file = e.target.files?.[0] || null;
                                                    form.setData((d) => ({ ...d, image: file, remove_image: false }));
                                                    e.target.value = '';
                                                }}
                                            />
                                        </label>
                                        {shownImage && (
                                            <button type="button" className="btn btn-sm btn-danger" onClick={() => form.setData((d) => ({ ...d, image: null, remove_image: true }))}>
                                                Remove
                                            </button>
                                        )}
                                        <span className="hint" style={{ width: '100%' }}>PNG, JPG or WEBP, up to 4 MB.</span>
                                    </div>
                                </div>
                                {form.errors.image && <span className="error">{form.errors.image}</span>}
                            </div>
                            <div className="field full">
                                <label htmlFor="f-name">Name</label>
                                <input id="f-name" className="input" value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} />
                                {form.errors.name && <span className="error">{form.errors.name}</span>}
                            </div>
                            <div className="field">
                                <label htmlFor="f-cat">Category</label>
                                <select id="f-cat" className="select" value={form.data.category_id} onChange={(e) => form.setData('category_id', e.target.value)}>
                                    {categories.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name}
                                        </option>
                                    ))}
                                    <option value={NEW}>+ New category…</option>
                                </select>
                                {form.data.category_id === NEW && (
                                    <input
                                        className="input"
                                        placeholder="New category name, e.g. Frozen Food"
                                        aria-label="New category name"
                                        value={form.data.new_category}
                                        onChange={(e) => form.setData('new_category', e.target.value)}
                                        autoFocus
                                    />
                                )}
                                {(form.errors.category_id || form.errors.new_category) && (
                                    <span className="error">{form.data.category_id === NEW ? form.errors.new_category || 'Type a name for the new category.' : form.errors.category_id}</span>
                                )}
                            </div>
                            <div className="field">
                                <label htmlFor="f-barcode">Barcode (optional)</label>
                                <input id="f-barcode" className="input mono" value={form.data.barcode} onChange={(e) => form.setData('barcode', e.target.value)} />
                                {form.errors.barcode && <span className="error">{form.errors.barcode}</span>}
                            </div>
                            <div className="field">
                                <label htmlFor="f-cost">Buy price (USD)</label>
                                <input id="f-cost" className="input" type="number" step="0.01" min="0" placeholder="What you pay" value={form.data.cost_price} onChange={(e) => form.setData('cost_price', e.target.value)} />
                                {form.errors.cost_price && <span className="error">{form.errors.cost_price}</span>}
                            </div>
                            <div className="field">
                                <label htmlFor="f-price">Sell price (USD)</label>
                                <input id="f-price" className="input" type="number" step="0.01" min="0" placeholder="Customer pays" value={form.data.price} onChange={(e) => form.setData('price', e.target.value)} />
                                {form.errors.price && <span className="error">{form.errors.price}</span>}
                            </div>
                            {profit !== null && (
                                <div className={'profit-box full' + (profit < 0 ? ' loss' : '')}>
                                    <span>{profit < 0 ? 'Loss per item' : 'Profit per item'}</span>
                                    <strong>
                                        {money(Math.abs(profit))}
                                        {margin !== null && <span className="profit-margin"> · {margin}% margin</span>}
                                    </strong>
                                </div>
                            )}
                            <div className="field">
                                <label htmlFor="f-stock">Stock</label>
                                <input id="f-stock" className="input" type="number" step="1" min="0" value={form.data.stock} onChange={(e) => form.setData('stock', e.target.value)} />
                                {form.errors.stock && <span className="error">{form.errors.stock}</span>}
                            </div>
                            <div className="field">
                                <label htmlFor="f-expiry">Expiry date (optional)</label>
                                <input id="f-expiry" className="input" type="date" value={form.data.expiry_date} onChange={(e) => form.setData('expiry_date', e.target.value)} />
                                <span className="hint">For milk, bread, snacks… Expired items can’t be sold.</span>
                                {form.errors.expiry_date && <span className="error">{form.errors.expiry_date}</span>}
                            </div>
                            <label className="full" style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 500 }}>
                                <input type="checkbox" checked={!!form.data.is_active} onChange={(e) => form.setData('is_active', e.target.checked)} />
                                Show this product on the POS screen
                            </label>
                        </div>
                        <div className="modal-actions" style={{ marginTop: 20 }}>
                            <button type="button" className="btn" onClick={close}>
                                Cancel
                            </button>
                            <button type="submit" className="btn btn-primary" disabled={form.processing}>
                                {form.processing ? 'Saving…' : 'Save product'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </AppLayout>
    );
}
