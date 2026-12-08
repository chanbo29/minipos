import { Head, useForm, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import Icon from '../../Components/Icon';

const FEATURES = [
    { icon: 'zap', title: 'Fast checkout', text: 'Tap products or scan barcodes, discounts in one click.' },
    { icon: 'qr', title: 'KHQR, cash in USD or riel', text: 'Change shown in both currencies automatically.' },
    { icon: 'chart', title: 'Stock & profit reports', text: 'Low-stock alerts and daily profit at a glance.' },
];

export default function Login() {
    const { pos } = usePage().props;
    const [show, setShow] = useState(false);
    const [now, setNow] = useState(null);
    const form = useForm({ username: '', password: '', remember: true });

    // Live clock on the brand panel.
    useEffect(() => {
        setNow(new Date());
        const t = setInterval(() => setNow(new Date()), 30000);
        return () => clearInterval(t);
    }, []);

    const submit = (e) => {
        e.preventDefault();
        form.post('/login', { onFinish: () => form.reset('password') });
    };

    const error = form.errors.username || form.errors.password;

    return (
        <div className="login">
            <Head title="Log in" />

            {/* ---------- Brand panel ---------- */}
            <section className="login-brand" aria-label={pos.shopName}>
                <div className="login-brand-top">
                    <img src="/images/minipos-logo.webp" alt="MiniPOS System — Simple, Fast, Smart" className="login-badge" width="168" height="168" />
                    <span className="login-shop-chip">{pos.shopName}</span>
                </div>

                <div className="login-brand-body">
                    <h1 className="login-headline">Sell faster at the counter.</h1>
                    <p className="login-lead">Everything your mini mart needs — sales, stock and receipts in one place.</p>
                    <ul className="login-features">
                        {FEATURES.map((f) => (
                            <li key={f.title}>
                                <span className="login-feature-icon">
                                    <Icon name={f.icon} size={18} />
                                </span>
                                <div>
                                    <strong>{f.title}</strong>
                                    <span>{f.text}</span>
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>

                <div className="login-brand-foot">
                    {now && (
                        <>
                            <span className="login-time">{now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
                            <span>{now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
                        </>
                    )}
                </div>
            </section>

            {/* ---------- Form ---------- */}
            <main className="login-main">
                <form className="login-form" onSubmit={submit} noValidate>
                    <div className="login-mobile-brand">
                        <img src="/images/minipos-logo.webp" alt="MiniPOS System" width="112" height="112" />
                    </div>

                    <h2 className="login-title">Welcome back</h2>
                    <p className="login-sub">Log in to start selling at {pos.shopName}.</p>

                    {error && (
                        <div className="login-error" role="alert">
                            <Icon name="alert" size={18} />
                            <span>{error}</span>
                        </div>
                    )}

                    <div className="field">
                        <label htmlFor="username">Username</label>
                        <div className={'login-input' + (error ? ' invalid' : '')}>
                            <Icon name="user" size={18} />
                            <input
                                id="username"
                                autoComplete="username"
                                autoFocus
                                placeholder="e.g. owner"
                                value={form.data.username}
                                onChange={(e) => form.setData('username', e.target.value.trim())}
                            />
                        </div>
                    </div>

                    <div className="field">
                        <label htmlFor="password">Password</label>
                        <div className={'login-input' + (error ? ' invalid' : '')}>
                            <Icon name="lock" size={18} />
                            <input
                                id="password"
                                type={show ? 'text' : 'password'}
                                autoComplete="current-password"
                                placeholder="Your password"
                                value={form.data.password}
                                onChange={(e) => form.setData('password', e.target.value)}
                            />
                            <button type="button" className="login-eye" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>
                                <Icon name={show ? 'eyeOff' : 'eye'} size={18} />
                            </button>
                        </div>
                    </div>

                    <label className="check">
                        <input type="checkbox" checked={form.data.remember} onChange={(e) => form.setData('remember', e.target.checked)} />
                        Keep me logged in on this computer
                    </label>

                    <button type="submit" className="login-submit" disabled={form.processing}>
                        {form.processing ? (
                            'Logging in…'
                        ) : (
                            <>
                                Log in <Icon name="arrow" size={18} stroke={2.4} />
                            </>
                        )}
                    </button>

                    <p className="login-help">
                        Forgot your password? Ask the shop owner to reset it on the <strong>Users</strong> page.
                    </p>
                </form>
                <footer className="login-footer">© {new Date().getFullYear()} {pos.shopName} · MiniPOS</footer>
            </main>
        </div>
    );
}
