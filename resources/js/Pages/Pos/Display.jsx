import { Head, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import Icon from '../../Components/Icon';
import { money, riel } from '../../lib/format';

/**
 * Customer display: open it in a second window and drag it to a monitor that faces the customer.
 * It follows the New sale screen live (same browser) using BroadcastChannel + localStorage.
 */
export default function Display() {
    const { pos } = usePage().props;
    const [state, setState] = useState(null);
    const [now, setNow] = useState(new Date());
    const [isFull, setIsFull] = useState(false);
    const [lastId, setLastId] = useState(null); // item that was just added / changed (highlight)
    const [addedId, setAddedId] = useState(null); // brand-new item that slides in on top
    const [spotId, setSpotId] = useState(null); // item shown big in the "Just added" card
    const prevQty = useRef({});
    const listRef = useRef(null);

    useEffect(() => {
        const apply = (s) => s && setState(s);
        try {
            apply(JSON.parse(localStorage.getItem('minipos-display') || 'null'));
        } catch {
            /* ignore */
        }
        let ch;
        try {
            ch = new BroadcastChannel('minipos-display');
            ch.onmessage = (e) => apply(e.data);
        } catch {
            /* fall back to the storage event below */
        }
        const onStorage = (e) => {
            if (e.key === 'minipos-display' && e.newValue) {
                try {
                    apply(JSON.parse(e.newValue));
                } catch {
                    /* ignore */
                }
            }
        };
        window.addEventListener('storage', onStorage);
        const clock = setInterval(() => setNow(new Date()), 15000);
        const onFull = () => setIsFull(!!document.fullscreenElement);
        document.addEventListener('fullscreenchange', onFull);
        return () => {
            ch?.close();
            window.removeEventListener('storage', onStorage);
            clearInterval(clock);
            document.removeEventListener('fullscreenchange', onFull);
        };
    }, []);

    // Highlight the item that was just added and keep it in view.
    useEffect(() => {
        const items = state?.items || [];
        const before = prevQty.current;
        const changed = items.find((i) => (before[i.id] || 0) < i.qty);
        prevQty.current = Object.fromEntries(items.map((i) => [i.id, i.qty]));
        if (!changed) return;
        const isNew = !before[changed.id];
        setLastId(changed.id);
        setSpotId(changed.id);
        if (isNew) {
            setAddedId(changed.id);
            listRef.current?.scrollTo({ top: 0, behavior: 'smooth' }); // newest is on top
        } else {
            const row = listRef.current?.querySelector(`[data-id="${changed.id}"]`);
            row?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        const t = setTimeout(() => {
            setLastId(null);
            setAddedId(null);
        }, 1600);
        return () => clearTimeout(t);
    }, [state?.at]);

    const status = state?.status || 'idle';
    const shop = state?.shopName || pos.shopName;
    const r = state?.receipt;
    const methodLabel = { Cash: 'Cash', KHQR: 'KHQR', Card: 'Card' }[state?.method] || 'Cash';

    return (
        <div className={'cd is-' + status}>
            <Head title="Customer display" />

            <header className="cd-top">
                <div className="cd-brand">
                    <img src="/images/minipos-logo-160.png" alt="" width="56" height="56" />
                    <div>
                        <div className="cd-shop">{shop}</div>
                        {(pos.shopAddress || pos.shopPhone) && <div className="cd-sub">{[pos.shopAddress, pos.shopPhone].filter(Boolean).join(' · ')}</div>}
                    </div>
                </div>
                <div className="cd-clock">
                    <span>{now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
                    <small>{now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</small>
                </div>
                {!isFull && (
                    <button type="button" className="cd-full" onClick={() => document.documentElement.requestFullscreen?.()} aria-label="Full screen">
                        <Icon name="expand" size={18} />
                        <span>Full screen</span>
                    </button>
                )}
            </header>

            {/* ---------- Waiting for a customer ---------- */}
            {status === 'idle' && (
                <main className="cd-idle">
                    <div className="cd-logo-ring">
                        <img src="/images/minipos-logo.webp" alt="" />
                    </div>
                    <h1>
                        Welcome to <span>{shop}</span>
                    </h1>
                    <p className="cd-kh">សូមស្វាគមន៍</p>
                    <p className="cd-tagline">Simple · Fast · Smart</p>
                    <div className="cd-accept">
                        <span>We accept</span>
                        <b>
                            <Icon name="cash" size={18} /> Cash $ / ៛
                        </b>
                        <b>
                            <Icon name="qr" size={18} /> KHQR
                        </b>
                        <b>
                            <Icon name="card" size={18} /> Card
                        </b>
                    </div>
                </main>
            )}

            {/* ---------- Paid ---------- */}
            {status === 'paid' && r && (
                <main className="cd-thanks">
                    <div className="cd-check">
                        <Icon name="check" size={64} stroke={2.6} />
                    </div>
                    <h1>Thank you!</h1>
                    <p className="cd-kh">អរគុណ · Please come again</p>
                    <div className="cd-thanks-cards">
                        <div>
                            <span>Paid by {r.method}</span>
                            <strong>{r.method === 'Cash' && r.currency === 'KHR' ? riel(r.total_khr) : money(r.total)}</strong>
                        </div>
                        {r.method === 'Cash' && (
                            <div className="cd-change-card">
                                <span>Your change</span>
                                <strong>{r.currency === 'KHR' ? riel(r.change_khr) : money(r.change)}</strong>
                                {r.currency !== 'KHR' && r.change_khr > 0 && <small>or {riel(r.change_khr)}</small>}
                            </div>
                        )}
                    </div>
                </main>
            )}

            {/* ---------- Sale in progress ---------- */}
            {status === 'active' && (
                <main className="cd-sale">
                    <section className="cd-list" aria-label="Your items">
                        <div className="cd-list-head">
                            <h2>Your items</h2>
                            <span className="cd-pill">
                                {state.itemCount} {state.itemCount === 1 ? 'item' : 'items'}
                            </span>
                        </div>
                        <ul ref={listRef}>
                            {state.items.map((i, idx) => (
                                <li key={i.id} data-id={i.id} className={(lastId === i.id ? 'is-new' : '') + (addedId === i.id ? ' is-added' : '')}>
                                    <span className="cd-no">{state.items.length - idx}</span>
                                    <span className="cd-thumb">{i.image ? <img src={i.image} alt="" /> : <Icon name={i.category} size={26} stroke={1.6} />}</span>
                                    <div className="cd-item">
                                        <strong>{i.name}</strong>
                                        <span>
                                            {i.qty} × {money(i.price)}
                                        </span>
                                    </div>
                                    <span className="cd-item-total">{money(i.total)}</span>
                                </li>
                            ))}
                        </ul>
                    </section>

                    <aside className="cd-side">
                        {state.khqrImage ? (
                            <div className="cd-qr">
                                <div className="cd-qr-head">
                                    <span className="cd-qr-badge">
                                        <Icon name="qr" size={16} /> KHQR
                                    </span>
                                    Scan to pay
                                </div>
                                <img src={state.khqrImage} alt="Shop KHQR code" />
                                <p>Open your banking app and scan this code</p>
                            </div>
                        ) : (
                            (() => {
                                const spot = state.items.find((i) => i.id === spotId) || state.items[state.items.length - 1];
                                return (
                                    spot && (
                                        <div className="cd-spot" key={spot.id + '-' + spot.qty}>
                                            <span className="cd-spot-label">Just added</span>
                                            <div className="cd-spot-img">{spot.image ? <img src={spot.image} alt="" /> : <Icon name={spot.category} size={56} stroke={1.4} />}</div>
                                            <div className="cd-spot-name">{spot.name}</div>
                                            <div className="cd-spot-price">
                                                {spot.qty} × {money(spot.price)} = <b>{money(spot.total)}</b>
                                            </div>
                                        </div>
                                    )
                                );
                            })()
                        )}

                        <div className="cd-pay">
                            <div className="cd-summary">
                                <div>
                                    <span>Subtotal</span>
                                    <span>{money(state.subtotal)}</span>
                                </div>
                                {state.discount > 0 && (
                                    <div className="cd-save">
                                        <span>You save</span>
                                        <span>−{money(state.discount)}</span>
                                    </div>
                                )}
                                <div>
                                    <span>VAT {state.taxRate}%</span>
                                    <span>{money(state.tax)}</span>
                                </div>
                            </div>
                            <div className="cd-total">
                                <div className="cd-total-top">
                                    <span>Total to pay</span>
                                    <span className="cd-method">
                                        <Icon name={state.method === 'KHQR' ? 'qr' : state.method === 'Card' ? 'card' : 'cash'} size={15} /> {methodLabel}
                                    </span>
                                </div>
                                <div className="cd-total-amounts">
                                    <strong>{money(state.total)}</strong>
                                    <em>{riel(state.totalKhr)}</em>
                                </div>
                            </div>
                        </div>
                    </aside>
                </main>
            )}

            {/* ---------- KHQR full screen (opens together with the cashier's KHQR screen) ---------- */}
            {status === 'active' && state.qrOpen && state.khqrImage && (
                <div className="cdq" role="dialog" aria-modal="true" aria-label="Scan to pay with KHQR">
                    <div className="cdq-card">
                        <div className="cdq-code">
                            <div className="cdq-code-head">
                                <span className="cdq-khqr">KHQR</span>
                                <span>{shop}</span>
                            </div>
                            <img src={state.khqrImage} alt="Shop KHQR code" />
                        </div>

                        <div className="cdq-info">
                            <span className="cdq-badge">
                                <Icon name="qr" size={16} /> KHQR payment
                            </span>
                            <h1>Scan to pay</h1>
                            <p className="cdq-kh">សូមស្កេនដើម្បីបង់ប្រាក់</p>

                            <div className="cdq-amount">
                                <span>Amount to pay</span>
                                <strong>{money(state.total)}</strong>
                                <em>{riel(state.totalKhr)}</em>
                            </div>

                            <ol className="cdq-steps">
                                <li>
                                    <b>1</b> Open your bank app (ABA, ACLEDA, Wing…)
                                </li>
                                <li>
                                    <b>2</b> Scan this QR code
                                </li>
                                <li>
                                    <b>3</b> Enter <strong>{money(state.total)}</strong> and confirm
                                </li>
                            </ol>

                            <div className="cdq-wait">
                                <span className="cdq-dot" /> Waiting for payment… · {state.itemCount} {state.itemCount === 1 ? 'item' : 'items'}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <footer className="cd-foot">Thank you for shopping with us · អរគុណដែលបានទិញទំនិញជាមួយយើង</footer>
        </div>
    );
}
