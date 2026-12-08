import { Link, router, usePage } from '@inertiajs/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import AppLayout from '../../Layouts/AppLayout';
import Icon from '../../Components/Icon';
import Receipt from '../../Components/Receipt';
import { money, riel, toCents, toKhr } from '../../lib/format';

const DISCOUNTS = [0, 5, 10];
const METHODS = ['Cash', 'KHQR', 'Card'];

export default function PosIndex({ products, categories, held = [] }) {
    const { pos, flash, auth } = usePage().props;

    const [cat, setCat] = useState('All');
    const [search, setSearch] = useState('');
    const [cart, setCart] = useState({}); // { productId: quantity }
    const [order, setOrder] = useState([]); // product ids, newest first (the cart list shows the last added product on top)
    const [newLineId, setNewLineId] = useState(null); // line that just slid in
    const linesRef = useRef(null);
    // Discount: quick buttons (0/5/10 %) or type any value as % or $.
    const [discType, setDiscType] = useState('percent'); // 'percent' | 'amount'
    const [discStr, setDiscStr] = useState('');
    const [discOpen, setDiscOpen] = useState(false);
    const [method, setMethod] = useState('Cash');
    const [cashStr, setCashStr] = useState('');
    const [cashCur, setCashCur] = useState('USD'); // customer pays cash in 'USD' or 'KHR' (riel)
    const [errors, setErrors] = useState({});
    const [processing, setProcessing] = useState(false);
    const [receipt, setReceipt] = useState(null);
    const [showQr, setShowQr] = useState(false);
    const searchRef = useRef(null);
    const checkoutRef = useRef(null);
    const [checkoutVisible, setCheckoutVisible] = useState(true);

    // Small screens: hide the floating cart bar while the checkout panel is on screen.
    useEffect(() => {
        if (!checkoutRef.current || !('IntersectionObserver' in window)) return;
        const io = new IntersectionObserver(([e]) => setCheckoutVisible(e.isIntersecting), { threshold: 0.15 });
        io.observe(checkoutRef.current);
        return () => io.disconnect();
    }, []);

    // Show the receipt after a successful checkout (sent back as flash data).
    useEffect(() => {
        if (flash?.sale) setReceipt(flash.sale);
    }, [flash?.sale]);

    // Esc closes the full-screen KHQR.
    useEffect(() => {
        if (!showQr) return;
        const onKey = (e) => e.key === 'Escape' && setShowQr(false);
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [showQr]);

    // F2 = focus search / barcode box
    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'F2') {
                e.preventDefault();
                searchRef.current?.focus();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    const byId = useMemo(() => Object.fromEntries(products.map((p) => [p.id, p])), [products]);

    const visible = useMemo(() => {
        const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
        return products.filter((p) => {
            if (cat !== 'All' && p.category !== cat) return false;
            if (words.length === 0) return true;
            const text = `${p.name} ${p.barcode || ''} ${p.category || ''}`.toLowerCase();
            return words.every((w) => text.includes(w));
        });
    }, [products, cat, search]);

    const setQty = (id, qty) => {
        const product = byId[id];
        if (!product) return;
        const next = Math.max(0, Math.min(qty, product.stock));
        const key = String(id);
        setCart((c) => {
            const copy = { ...c };
            if (next <= 0) delete copy[id];
            else copy[id] = next;
            return copy;
        });
        setOrder((o) => {
            if (next <= 0) return o.filter((k) => k !== key);
            if (o.includes(key)) return o; // only the quantity changed: keep its place
            return [key, ...o]; // new product → top of the list
        });
        setErrors({});
    };

    // New product on top → slide it in and scroll the cart list to the top so it is visible.
    const prevOrder = useRef([]);
    useEffect(() => {
        const top = order[0];
        const isNew = top && !prevOrder.current.includes(top) && order.length > prevOrder.current.length;
        prevOrder.current = order;
        if (!isNew) return;
        setNewLineId(top);
        linesRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        const t = setTimeout(() => setNewLineId(null), 900);
        return () => clearTimeout(t);
    }, [order]);

    const isExpired = (p) => p.expiry_days !== null && p.expiry_days !== undefined && p.expiry_days < 0;
    const add = (product) => {
        if (isExpired(product)) return;
        setQty(product.id, (cart[product.id] || 0) + 1);
    };

    // ----- Barcode scanning -----
    // A USB/Bluetooth scanner "types" the barcode very fast and presses Enter.
    // It works in the search box AND anywhere on the page (even if you clicked somewhere else).
    const [scanMsg, setScanMsg] = useState(null); // { ok, text }
    const [flashId, setFlashId] = useState(null); // card that just got added
    const byBarcode = useMemo(() => {
        const map = {};
        products.forEach((p) => p.barcode && (map[p.barcode.trim()] = p));
        return map;
    }, [products]);

    const beep = (ok) => {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.frequency.value = ok ? 1200 : 300;
            gain.gain.value = 0.06;
            osc.connect(gain).connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + (ok ? 0.08 : 0.25));
            osc.onended = () => ctx.close();
        } catch {
            /* sound is optional */
        }
    };

    const showScan = (ok, text) => {
        setScanMsg({ ok, text });
        beep(ok);
    };

    // Returns true when the code was handled as a barcode.
    const scanBarcode = (raw) => {
        const code = String(raw).trim();
        if (!code) return false;
        const product = byBarcode[code];
        if (!product) {
            if (/^\d{4,}$/.test(code)) {
                showScan(false, `No product with barcode ${code}`);
                return true;
            }
            return false;
        }
        const inCart = cart[product.id] || 0;
        if (isExpired(product)) {
            showScan(false, `${product.name} is expired (${product.expiry_date}) and cannot be sold`);
        } else if (product.stock <= 0) {
            showScan(false, `${product.name} is out of stock`);
        } else if (inCart >= product.stock) {
            showScan(false, `Only ${product.stock} ${product.name} in stock`);
        } else {
            add(product);
            setFlashId(product.id);
            showScan(true, `Added ${product.name} · ${money(product.price)}`);
        }
        return true;
    };

    // Hide the scan message after a moment.
    useEffect(() => {
        if (!scanMsg) return;
        const t = setTimeout(() => setScanMsg(null), 2500);
        return () => clearTimeout(t);
    }, [scanMsg]);
    useEffect(() => {
        if (flashId === null) return;
        const t = setTimeout(() => setFlashId(null), 700);
        return () => clearTimeout(t);
    }, [flashId]);

    // Enter in the search box: barcode → add it; otherwise add the only matching product.
    const onSearchKey = (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (scanBarcode(search)) {
            setSearch('');
            return;
        }
        if (visible.length === 1 && visible[0].stock > 0) {
            add(visible[0]);
            setFlashId(visible[0].id);
            setSearch('');
        }
    };

    // Scanner typing while the focus is NOT in a text box (e.g. after clicking a product).
    const scanRef = useRef({ buffer: '', last: 0 });
    const scanHandler = useRef(null);
    scanHandler.current = scanBarcode;
    useEffect(() => {
        const onKey = (e) => {
            const tag = (e.target.tagName || '').toLowerCase();
            if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.ctrlKey || e.altKey || e.metaKey) return;
            const now = Date.now();
            const st = scanRef.current;
            if (now - st.last > 80) st.buffer = ''; // people type slower than scanners
            st.last = now;
            if (e.key === 'Enter') {
                if (st.buffer.length >= 4) {
                    e.preventDefault();
                    scanHandler.current(st.buffer);
                }
                st.buffer = '';
            } else if (e.key.length === 1) {
                st.buffer += e.key;
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    // ----- Totals (in cents) -----
    // Newest first. (Object.entries alone would sort by product id.)
    const lines = [...order.filter((id) => cart[id]), ...Object.keys(cart).filter((id) => !order.includes(id))]
        .map((id) => ({ product: byId[id], qty: cart[id] }))
        .filter((l) => l.product);
    const itemCount = lines.reduce((a, l) => a + l.qty, 0);
    const subtotalC = lines.reduce((a, l) => a + toCents(l.product.price) * l.qty, 0);
    const discVal = Math.max(0, parseFloat(discStr) || 0);
    const discTooBig = discType === 'percent' ? discVal > 100 : toCents(discVal) > subtotalC;
    const discountC = discTooBig
        ? 0
        : discType === 'percent'
          ? Math.round((subtotalC * discVal) / 100)
          : toCents(discVal);
    const taxC = Math.round(((subtotalC - discountC) * pos.taxRate) / 100);
    const totalC = subtotalC - discountC + taxC;
    const total = totalC / 100;

    const isCash = method === 'Cash';
    // Cash in USD (cents) or in riel. Riel totals are rounded to 100 ៛ (same as the server).
    const totalKhr = toKhr(total, pos.khrRate);
    const isKhr = cashCur === 'KHR';
    const cashC = toCents(parseFloat(cashStr) || 0);
    const cashKhr = parseInt(cashStr || '0', 10) || 0;
    const changeC = isKhr ? Math.round(((cashKhr - totalKhr) * 100) / pos.khrRate) : cashC - totalC; // in USD cents
    const changeKhr = isKhr ? cashKhr - totalKhr : toKhr(changeC / 100, pos.khrRate);
    const enough = !isCash || (cashStr !== '' && (isKhr ? cashKhr >= totalKhr : cashC >= totalC));
    const canPay = lines.length > 0 && enough && !discTooBig && !processing;

    // Label under the Charge button when it can't be pressed yet.
    let payHint = '';
    if (lines.length === 0) payHint = 'Add items to start';
    else if (discTooBig) payHint = 'Check the discount';
    else if (!enough) payHint = isKhr ? 'Enter the riel received' : 'Enter the cash received';
    const payAmount = isCash && isKhr ? riel(totalKhr) : money(total);

    const clearSale = () => {
        setCart({});
        setOrder([]);
        setCashStr('');
        setDiscType('percent');
        setDiscStr('');
        setDiscOpen(false);
        setMethod('Cash');
        setErrors({});
    };

    // ----- Hold & resume -----
    const [holdOpen, setHoldOpen] = useState(false);
    const [holdNote, setHoldNote] = useState('');
    const [heldOpen, setHeldOpen] = useState(false);

    const holdSale = () => {
        router.post(
            '/held-sales',
            {
                note: holdNote.trim() || null,
                items: lines.map((l) => ({ product_id: l.product.id, quantity: l.qty })),
                discount_type: discType,
                discount_value: discVal,
            },
            {
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => {
                    clearSale();
                    setHoldOpen(false);
                    setHoldNote('');
                },
                onError: (errs) => setErrors(errs),
            },
        );
    };

    const heldTotal = (h) => h.items.reduce((sum, i) => sum + (byId[i.product_id] ? toCents(byId[i.product_id].price) * i.quantity : 0), 0) / 100;
    const heldCount = (h) => h.items.reduce((sum, i) => sum + i.quantity, 0);

    const resumeSale = (h) => {
        const next = {};
        let missing = 0;
        h.items.forEach((i) => {
            const p = byId[i.product_id];
            if (!p || p.stock <= 0 || isExpired(p)) {
                missing++;
                return;
            }
            next[p.id] = Math.min(i.quantity, p.stock);
        });
        setCart(next);
        setOrder(h.items.map((i) => String(i.product_id)).filter((id) => next[id])); // held lists are saved newest first
        setDiscType(h.discount_type || 'percent');
        setDiscStr(h.discount_value > 0 ? String(h.discount_value) : '');
        setDiscOpen(h.discount_value > 0);
        setCashStr('');
        setErrors({});
        setHeldOpen(false);
        router.delete(`/held-sales/${h.id}`, { preserveScroll: true, preserveState: true });
        if (missing > 0) showScan(false, `${missing} item(s) could not be added back (sold out, expired or removed).`);
        else showScan(true, `Resumed ${h.note ? '“' + h.note + '”' : 'held sale'}`);
    };

    const deleteHeld = (h) => {
        if (!window.confirm('Delete this held sale?')) return;
        router.delete(`/held-sales/${h.id}`, { preserveScroll: true, preserveState: true });
    };

    // ----- Customer display: send the current sale to the second window -----
    const openDisplay = () => {
        window.open('/display', 'minipos-customer-display', 'popup=yes,width=1280,height=800');
    };
    useEffect(() => {
        const state = {
            at: Date.now(),
            shopName: pos.shopName,
            status: receipt ? 'paid' : lines.length > 0 ? 'active' : 'idle',
            items: lines.map(({ product, qty }) => ({
                id: product.id,
                name: product.name,
                image: product.image,
                category: product.category,
                qty,
                price: product.price,
                total: (toCents(product.price) * qty) / 100,
            })),
            itemCount,
            subtotal: subtotalC / 100,
            discount: discountC / 100,
            taxRate: pos.taxRate,
            tax: taxC / 100,
            total,
            totalKhr,
            method,
            khqrImage: method === 'KHQR' ? pos.khqrImage : null,
            qrOpen: !!(showQr && pos.khqrImage), // cashier opened the full-screen KHQR → customer display does too
            receipt: receipt
                ? {
                      total: receipt.total,
                      total_khr: receipt.total_khr,
                      method: receipt.payment_method,
                      currency: receipt.cash_currency,
                      change: receipt.change,
                      change_khr: receipt.change_khr,
                  }
                : null,
        };
        try {
            localStorage.setItem('minipos-display', JSON.stringify(state));
        } catch {
            /* storage may be blocked */
        }
        try {
            const ch = new BroadcastChannel('minipos-display');
            ch.postMessage(state);
            ch.close();
        } catch {
            /* older browsers: the display falls back to the storage event */
        }
    }, [lines.length, itemCount, subtotalC, discountC, taxC, total, totalKhr, method, receipt, showQr, JSON.stringify(cart)]);

    const checkout = () => {
        if (!canPay) return;
        setProcessing(true);
        router.post(
            '/sales',
            {
                items: lines.map((l) => ({ product_id: l.product.id, quantity: l.qty })),
                discount_type: discType,
                discount_value: discVal,
                payment_method: method,
                cash_currency: cashCur,
                cash_received: isCash && !isKhr ? parseFloat(cashStr) : null,
                cash_received_khr: isCash && isKhr ? cashKhr : null,
            },
            {
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => clearSale(),
                onError: (errs) => setErrors(errs),
                onFinish: () => setProcessing(false),
            },
        );
    };

    const firstError = Object.values(errors)[0];

    return (
        <AppLayout title="New sale">
            <div className="pos">
                {/* ---------- Products ---------- */}
                <section className="pos-products" aria-label="Products">
                    <label className="search">
                        <Icon name="search" />
                        <span className="sr-only">Search products or scan a barcode</span>
                        <input
                            ref={searchRef}
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            onKeyDown={onSearchKey}
                            placeholder="Search by name or barcode, or scan (F2)"
                            autoFocus
                        />
                        {search && (
                            <button
                                type="button"
                                className="search-clear"
                                aria-label="Clear search"
                                onClick={() => {
                                    setSearch('');
                                    searchRef.current?.focus();
                                }}
                            >
                                ×
                            </button>
                        )}
                        <span className="scanner-tag">
                            <Icon name="barcode" size={16} />
                            Scanner ready
                        </span>
                    </label>
                    <div className="pos-tools">
                        <button type="button" className="tool-btn" onClick={openDisplay}>
                            <Icon name="monitor" size={16} /> Customer display
                        </button>
                        {held.length > 0 && (
                            <button type="button" className="tool-btn tool-held" onClick={() => setHeldOpen(true)}>
                                <Icon name="clock" size={16} /> Held sales <span className="tool-count">{held.length}</span>
                            </button>
                        )}
                    </div>

                    {scanMsg && (
                        <div className={'scan-msg ' + (scanMsg.ok ? 'ok' : 'bad')} role="status" aria-live="polite">
                            <Icon name={scanMsg.ok ? 'check' : 'alert'} size={18} />
                            {scanMsg.text}
                        </div>
                    )}
                    <div className="chips">
                        {['All', ...categories].map((c) => (
                            <button key={c} type="button" className={'chip' + (cat === c ? ' active' : '')} aria-pressed={cat === c} onClick={() => setCat(c)}>
                                {c}
                            </button>
                        ))}
                    </div>

                    <div className="grid">
                        {visible.map((p) => {
                            const qty = cart[p.id] || 0;
                            const expired = isExpired(p);
                            const out = p.stock <= 0 || expired;
                            const low = !out && p.stock < pos.lowStock;
                            const soon = !expired && p.expiry_days !== null && p.expiry_days !== undefined && p.expiry_days <= 7;
                            return (
                                <button
                                    key={p.id}
                                    type="button"
                                    className={'product' + (qty > 0 ? ' in-cart' : '') + (out ? ' out' : '') + (flashId === p.id ? ' flash' : '')}
                                    onClick={() => add(p)}
                                    disabled={out || qty >= p.stock}
                                    aria-label={`Add ${p.name}, ${money(p.price)}`}
                                >
                                    <div className="product-img">
                                        {p.image ? <img src={p.image} alt="" loading="lazy" /> : <Icon name={p.category} size={28} stroke={1.6} />}
                                        {qty > 0 && <span className="qty-badge">{qty}</span>}
                                        {expired && <span className="exp-badge exp-red">Expired</span>}
                                        {soon && (
                                            <span className="exp-badge exp-amber">
                                                {p.expiry_days === 0 ? 'Expires today' : `Expires in ${p.expiry_days}d`}
                                            </span>
                                        )}
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                        <span className="product-name">{p.name}</span>
                                        {p.barcode && <span className="product-barcode">{p.barcode}</span>}
                                        <span className={'product-stock' + (out ? ' none' : low ? ' low' : '')}>
                                            {expired ? `Expired ${p.expiry_date}` : p.stock <= 0 ? 'Out of stock' : low ? `Only ${p.stock} left` : `${p.stock} in stock`}
                                        </span>
                                    </div>
                                    <div className="product-foot">
                                        <span className="product-price">{money(p.price)}</span>
                                        <span className="add-tag" aria-hidden="true">
                                            Add
                                        </span>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                    {visible.length === 0 && <p style={{ color: 'var(--muted)', fontSize: 15 }}>No products match “{search}”.</p>}
                </section>

                {/* ---------- Cart ---------- */}
                <aside className="checkout" aria-label="Current sale" ref={checkoutRef} id="checkout">
                    {/* ---------- Header ---------- */}
                    <header className="co-head">
                        <div>
                            <h2 className="co-title">Current sale</h2>
                            <span className="co-sub">
                                Walk-in customer{itemCount > 0 && ` · ${itemCount} ${itemCount === 1 ? 'item' : 'items'}`}
                            </span>
                        </div>
                        {lines.length > 0 && (
                            <div className="co-actions">
                                <button type="button" className="co-hold" onClick={() => setHoldOpen(true)}>
                                    <Icon name="pause" size={15} /> Hold
                                </button>
                                <button type="button" className="co-clear" onClick={clearSale}>
                                    <Icon name="trash" size={15} /> Clear
                                </button>
                            </div>
                        )}
                    </header>

                    {/* ---------- Items ---------- */}
                    <div className="co-lines" ref={linesRef}>
                        {lines.length === 0 ? (
                            <div className="co-empty">
                                <span className="co-empty-icon">
                                    <Icon name="bag" size={26} stroke={1.8} />
                                </span>
                                <strong>Cart is empty</strong>
                                <span>Tap a product or scan a barcode to start a sale.</span>
                            </div>
                        ) : (
                            <ul className="co-list">
                                {lines.map(({ product, qty }) => (
                                    <li key={product.id} className={'co-line' + (newLineId === String(product.id) ? ' is-added' : '')}>
                                        <span className="line-thumb">
                                            {product.image ? <img src={product.image} alt="" /> : <Icon name={product.category} size={20} stroke={1.6} />}
                                        </span>
                                        <div className="co-line-info">
                                            <span className="co-line-name">{product.name}</span>
                                            <span className="co-line-price">{money(product.price)} each</span>
                                        </div>
                                        <div className="qty">
                                            <button type="button" aria-label={`Decrease ${product.name}`} onClick={() => setQty(product.id, qty - 1)}>
                                                −
                                            </button>
                                            <span aria-live="polite">{qty}</span>
                                            <button type="button" aria-label={`Increase ${product.name}`} onClick={() => setQty(product.id, qty + 1)} disabled={qty >= product.stock}>
                                                +
                                            </button>
                                        </div>
                                        <span className="co-line-total">{money((toCents(product.price) * qty) / 100)}</span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    {/* ---------- Summary ---------- */}
                    <div className="co-summary">
                        <div className="co-row">
                            <span>Subtotal</span>
                            <span>{money(subtotalC / 100)}</span>
                        </div>
                        <div className="co-row">
                            <span>Discount</span>
                            {discOpen || discStr !== '' ? (
                                <span className={discountC > 0 ? 'co-discount' : ''}>{discountC > 0 ? '−' + money(discountC / 100) : money(0)}</span>
                            ) : (
                                <button type="button" className="co-link" onClick={() => setDiscOpen(true)} disabled={lines.length === 0}>
                                    + Add discount
                                </button>
                            )}
                        </div>
                        {(discOpen || discStr !== '') && (
                            <div className="disc-editor">
                                <div className="disc-chips" role="group" aria-label="Quick discount">
                                    {[5, 10, 15, 20].map((d) => {
                                        const active = discType === 'percent' && discStr === String(d);
                                        return (
                                            <button
                                                key={d}
                                                type="button"
                                                className={active ? 'active' : ''}
                                                aria-pressed={active}
                                                onClick={() => {
                                                    setDiscType('percent');
                                                    setDiscStr(String(d));
                                                }}
                                            >
                                                {d}%
                                            </button>
                                        );
                                    })}
                                </div>
                                <label className={'disc-input' + (discTooBig ? ' invalid' : '')}>
                                    <span className="sr-only">Type a discount</span>
                                    <input
                                        type="text"
                                        inputMode="decimal"
                                        placeholder="Other"
                                        value={discStr}
                                        onChange={(e) => setDiscStr(e.target.value.replace(/[^0-9.]/g, ''))}
                                    />
                                    <span className="disc-unit" role="group" aria-label="Discount type">
                                        <button type="button" className={discType === 'percent' ? 'active' : ''} aria-pressed={discType === 'percent'} onClick={() => setDiscType('percent')}>
                                            %
                                        </button>
                                        <button type="button" className={discType === 'amount' ? 'active' : ''} aria-pressed={discType === 'amount'} onClick={() => setDiscType('amount')}>
                                            $
                                        </button>
                                    </span>
                                </label>
                                <button
                                    type="button"
                                    className="disc-remove"
                                    aria-label="Remove discount"
                                    onClick={() => {
                                        setDiscStr('');
                                        setDiscType('percent');
                                        setDiscOpen(false);
                                    }}
                                >
                                    ×
                                </button>
                                {discTooBig && (
                                    <span className="error" style={{ width: '100%' }}>
                                        {discType === 'percent' ? 'Discount cannot be more than 100%.' : `Discount cannot be more than ${money(subtotalC / 100)}.`}
                                    </span>
                                )}
                            </div>
                        )}
                        <div className="co-row">
                            <span>VAT ({pos.taxRate}%)</span>
                            <span>{money(taxC / 100)}</span>
                        </div>
                        <div className="co-total">
                            <div>
                                <span className="co-total-label">Total</span>
                                <span className="co-total-riel">{riel(totalKhr)}</span>
                            </div>
                            <span className="co-total-amount">{money(total)}</span>
                        </div>
                    </div>

                    {/* ---------- Payment ---------- */}
                    <div className="co-pay">
                        <div className="pay-methods" role="radiogroup" aria-label="Payment method">
                            {[
                                ['Cash', 'cash'],
                                ['KHQR', 'qr'],
                                ['Card', 'card'],
                            ].map(([m, icon]) => (
                                <button
                                    key={m}
                                    type="button"
                                    role="radio"
                                    aria-checked={method === m}
                                    className={method === m ? 'active' : ''}
                                    onClick={() => {
                                        setMethod(m);
                                        // KHQR: show the QR full screen straight away so the customer can scan.
                                        if (m === 'KHQR' && pos.khqrImage && lines.length > 0) setShowQr(true);
                                    }}
                                >
                                    <Icon name={icon} size={18} /> {m}
                                </button>
                            ))}
                        </div>

                        {isCash && (
                            <div className="cash-box">
                                <div className="cash-top">
                                    <label htmlFor="cash-received" className="cash-label">
                                        Cash received
                                    </label>
                                    <div className="cur-switch" role="group" aria-label="Cash currency">
                                        {[
                                            ['USD', '$ USD'],
                                            ['KHR', '៛ Riel'],
                                        ].map(([c, label]) => (
                                            <button
                                                key={c}
                                                type="button"
                                                className={cashCur === c ? 'active' : ''}
                                                aria-pressed={cashCur === c}
                                                onClick={() => {
                                                    setCashCur(c);
                                                    setCashStr('');
                                                }}
                                            >
                                                {label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <div className="cash-field">
                                    <span className="cash-prefix">{isKhr ? '៛' : '$'}</span>
                                    <input
                                        id="cash-received"
                                        type="text"
                                        inputMode={isKhr ? 'numeric' : 'decimal'}
                                        value={isKhr && cashStr ? Number(cashStr).toLocaleString('en-US') : cashStr}
                                        placeholder={isKhr ? '0' : '0.00'}
                                        onChange={(e) => setCashStr(isKhr ? e.target.value.replace(/[^0-9]/g, '') : e.target.value.replace(/[^0-9.]/g, ''))}
                                        onKeyDown={(e) => e.key === 'Enter' && checkout()}
                                    />
                                </div>
                                <div className="quick">
                                    {(isKhr
                                        ? [
                                              ['Exact', String(totalKhr)],
                                              ['10K', '10000'],
                                              ['20K', '20000'],
                                              ['50K', '50000'],
                                              ['100K', '100000'],
                                          ]
                                        : [
                                              ['Exact', (totalC / 100).toFixed(2)],
                                              ['$5', '5'],
                                              ['$10', '10'],
                                              ['$20', '20'],
                                              ['$50', '50'],
                                          ]
                                    ).map(([label, value]) => (
                                        <button key={label} type="button" className={cashStr === value ? 'active' : ''} onClick={() => setCashStr(value)} disabled={lines.length === 0}>
                                            {label}
                                        </button>
                                    ))}
                                </div>
                                {cashStr !== '' && lines.length > 0 && (
                                    <div className={'change-strip' + (enough ? '' : ' short')}>
                                        <span>{enough ? 'Change' : 'Short'}</span>
                                        <span className="change-amount">
                                            {enough
                                                ? isKhr
                                                    ? riel(changeKhr)
                                                    : money(changeC / 100)
                                                : isKhr
                                                  ? riel(totalKhr - cashKhr)
                                                  : money(-changeC / 100)}
                                            {enough && <small> · {isKhr ? money(changeC / 100) : riel(changeKhr)}</small>}
                                        </span>
                                    </div>
                                )}
                            </div>
                        )}

                        {method === 'KHQR' &&
                            (pos.khqrImage ? (
                                <button type="button" className="khqr-open" onClick={() => setShowQr(true)} disabled={lines.length === 0}>
                                    <span className="khqr-open-img">
                                        <img src={pos.khqrImage} alt="" />
                                    </span>
                                    <span className="khqr-open-text">
                                        <strong>Show QR to customer</strong>
                                        <span>Opens full screen · {money(total)}</span>
                                    </span>
                                    <Icon name="expand" size={18} />
                                </button>
                            ) : (
                                <div className="note">
                                    No KHQR image yet.{' '}
                                    {auth.user.role === 'owner' ? <Link href="/settings">Upload it in Settings</Link> : 'Ask the owner to upload it in Settings.'}
                                </div>
                            ))}
                        {method === 'Card' && <div className="note">Take the payment on the card terminal, then press Charge once it is approved.</div>}

                        {firstError && <div className="alert">{firstError}</div>}

                        <button type="button" className="charge" onClick={checkout} disabled={!canPay}>
                            {processing ? (
                                <span>Saving…</span>
                            ) : canPay ? (
                                <>
                                    <span>Charge</span>
                                    <span className="charge-amount">
                                        {payAmount} <Icon name="arrow" size={18} stroke={2.4} />
                                    </span>
                                </>
                            ) : (
                                <span>{payHint}</span>
                            )}
                        </button>
                    </div>
                </aside>
            </div>

            {/* ---------- KHQR full screen (turn the screen to the customer) ---------- */}
            {showQr && pos.khqrImage && (
                <div className="qr-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setShowQr(false)}>
                    <div className="qr-panel" role="dialog" aria-modal="true" aria-labelledby="qr-title">
                        <button type="button" className="qr-close" onClick={() => setShowQr(false)} aria-label="Close KHQR screen">
                            ×
                        </button>

                        <div className="qr-code">
                            <img src={pos.khqrImage} alt="Shop KHQR code" />
                        </div>

                        <div className="qr-info">
                            <div className="qr-badge">
                                <Icon name="qr" size={16} /> KHQR payment
                            </div>
                            <h2 id="qr-title" className="qr-title">
                                Scan to pay
                            </h2>
                            <div className="qr-shop">{pos.shopName}</div>

                            <div className="qr-total">
                                <span className="qr-total-label">Amount to pay</span>
                                <span className="qr-amount">{money(total)}</span>
                                <span className="qr-riel">{riel(totalKhr)}</span>
                            </div>

                            <ul className="qr-lines">
                                {lines.slice(0, 4).map(({ product, qty }) => (
                                    <li key={product.id}>
                                        <span>
                                            {qty} × {product.name}
                                        </span>
                                        <span>{money((toCents(product.price) * qty) / 100)}</span>
                                    </li>
                                ))}
                                {lines.length > 4 && <li className="qr-more">+ {lines.length - 4} more</li>}
                                {discountC > 0 && (
                                    <li>
                                        <span>Discount</span>
                                        <span>−{money(discountC / 100)}</span>
                                    </li>
                                )}
                                <li>
                                    <span>VAT {pos.taxRate}%</span>
                                    <span>{money(taxC / 100)}</span>
                                </li>
                            </ul>

                            <p className="qr-note">Open your bank app, scan the code and enter the amount above.</p>

                            <div className="qr-actions">
                                <button
                                    type="button"
                                    className="btn btn-primary btn-lg"
                                    disabled={!canPay}
                                    onClick={() => {
                                        setShowQr(false);
                                        checkout();
                                    }}
                                >
                                    <Icon name="check" size={18} /> Payment received
                                </button>
                                <button type="button" className="btn btn-lg" onClick={() => setShowQr(false)}>
                                    Back to sale
                                </button>
                            </div>
                            <div className="qr-hint">Press Esc to go back</div>
                        </div>
                    </div>
                </div>
            )}

            {/* ---------- Floating cart bar (tablet & phone) ---------- */}
            {lines.length > 0 && (
                <div className={'cart-bar' + (checkoutVisible ? ' hidden' : '')}>
                    <span className="cart-bar-count">
                        <Icon name="cart" size={20} />
                        <b>{itemCount}</b>
                    </span>
                    <span className="cart-bar-info">
                        <span>
                            {itemCount} {itemCount === 1 ? 'item' : 'items'} · {riel(totalKhr)}
                        </span>
                        <strong>{money(total)}</strong>
                    </span>
                    <button type="button" onClick={() => checkoutRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                        Checkout <Icon name="arrow" size={16} stroke={2.4} />
                    </button>
                </div>
            )}

            {/* ---------- Hold this sale ---------- */}
            {holdOpen && (
                <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && setHoldOpen(false)}>
                    <form
                        className="modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="hold-title"
                        onSubmit={(e) => {
                            e.preventDefault();
                            holdSale();
                        }}
                    >
                        <h2 className="modal-title" id="hold-title">
                            Hold this sale
                        </h2>
                        <p style={{ margin: '-6px 0 14px', color: 'var(--muted)' }}>
                            {itemCount} {itemCount === 1 ? 'item' : 'items'} · {money(total)}. Serve the next customer and resume it later.
                        </p>
                        <div className="field">
                            <label htmlFor="hold-note">Note (optional)</label>
                            <input
                                id="hold-note"
                                className="input"
                                maxLength={80}
                                placeholder="e.g. Lady in red shirt, went to get money"
                                value={holdNote}
                                onChange={(e) => setHoldNote(e.target.value)}
                                autoFocus
                            />
                        </div>
                        <div className="modal-actions" style={{ marginTop: 20 }}>
                            <button type="button" className="btn" onClick={() => setHoldOpen(false)}>
                                Cancel
                            </button>
                            <button type="submit" className="btn btn-primary">
                                <Icon name="pause" size={16} /> Hold sale
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* ---------- Held sales list ---------- */}
            {heldOpen && (
                <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && setHeldOpen(false)}>
                    <div className="modal held-modal" role="dialog" aria-modal="true" aria-labelledby="held-title">
                        <h2 className="modal-title" id="held-title">
                            Held sales ({held.length})
                        </h2>
                        {lines.length > 0 && <div className="note" style={{ marginBottom: 12 }}>Finish, hold or clear the current sale before resuming another one.</div>}
                        {held.length === 0 ? (
                            <div className="empty">No held sales.</div>
                        ) : (
                            <ul className="held-list">
                                {held.map((h) => (
                                    <li key={h.id}>
                                        <div className="held-info">
                                            <strong>{h.note || 'Held sale'}</strong>
                                            <span>
                                                {heldCount(h)} {heldCount(h) === 1 ? 'item' : 'items'} · {money(heldTotal(h))} · {h.time} ({h.ago}) by {h.held_by}
                                            </span>
                                            <span className="held-items">
                                                {h.items
                                                    .map((i) => (byId[i.product_id] ? `${i.quantity}× ${byId[i.product_id].name}` : null))
                                                    .filter(Boolean)
                                                    .join(', ')}
                                            </span>
                                        </div>
                                        <div className="held-actions">
                                            <button type="button" className="btn btn-sm btn-primary" onClick={() => resumeSale(h)} disabled={lines.length > 0}>
                                                <Icon name="play" size={14} /> Resume
                                            </button>
                                            <button type="button" className="btn btn-sm btn-danger" onClick={() => deleteHeld(h)} aria-label="Delete held sale">
                                                <Icon name="trash" size={14} />
                                            </button>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
                            <button type="button" className="btn" onClick={() => setHeldOpen(false)}>
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ---------- Sale complete ---------- */}
            {receipt && (
                <div className="overlay">
                    <div className="modal modal-center" role="dialog" aria-modal="true" aria-label="Sale completed">
                        <div className="done-icon">
                            <Icon name="check" size={24} stroke={2.6} />
                        </div>
                        <div style={{ textAlign: 'center' }}>
                            <div style={{ fontSize: 18, fontWeight: 700 }}>Sale completed</div>
                            <div style={{ color: 'var(--muted)', marginTop: 4 }}>
                                {receipt.payment_method === 'Cash' && receipt.cash_currency === 'KHR'
                                    ? `${riel(receipt.total_khr)} paid in riel · Change ${riel(receipt.change_khr)}`
                                    : `${money(receipt.total)} paid by ${receipt.payment_method}` +
                                      (receipt.payment_method === 'Cash' ? ` · Change ${money(receipt.change)} (or ${riel(receipt.change_khr)})` : '')}
                            </div>
                        </div>
                        <Receipt sale={receipt} />
                        <div className="modal-actions">
                            <button type="button" className="btn" onClick={() => window.print()}>
                                <Icon name="print" size={18} /> Print receipt
                            </button>
                            <button
                                type="button"
                                className="btn btn-primary"
                                onClick={() => {
                                    setReceipt(null);
                                    searchRef.current?.focus();
                                }}
                            >
                                New sale
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
