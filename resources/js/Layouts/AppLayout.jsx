import { Head, Link, router, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import Icon from '../Components/Icon';
import { initials } from '../lib/format';

// Which roles can see each menu item (the server checks this too).
const NAV = [
    { href: '/', label: 'New sale', roles: ['owner', 'manager', 'staff'], match: (u) => u === '/' },
    { href: '/products', label: 'Products', roles: ['owner', 'manager'], match: (u) => u.startsWith('/products') },
    { href: '/sales', label: 'Sales history', roles: ['owner', 'manager', 'staff'], match: (u) => u.startsWith('/sales') },
    { href: '/reports', label: 'Reports', roles: ['owner', 'manager'], match: (u) => u.startsWith('/reports') },
    { href: '/users', label: 'Users', roles: ['owner'], match: (u) => u.startsWith('/users') },
    { href: '/settings', label: 'Settings', roles: ['owner'], match: (u) => u.startsWith('/settings') },
];

export const ROLE_LABEL = { owner: 'Owner', manager: 'Manager', staff: 'Staff' };

export default function AppLayout({ title, children }) {
    const { url, props } = usePage();
    const { auth, flash } = props;
    const user = auth.user;
    const path = url.split('?')[0];
    const [toast, setToast] = useState(null);
    const [today, setToday] = useState('');
    const [menuOpen, setMenuOpen] = useState(false);
    const [navOpen, setNavOpen] = useState(false); // ☰ menu on small screens

    // Close the small-screen menu after moving to another page.
    useEffect(() => setNavOpen(false), [path]);
    const menuRef = useRef(null);

    useEffect(() => {
        setToday(new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }));
    }, []);

    useEffect(() => {
        if (!flash?.success) return;
        setToast(flash.success);
        const t = setTimeout(() => setToast(null), 3000);
        return () => clearTimeout(t);
    }, [flash?.success]);

    // Close the user menu when clicking outside it.
    useEffect(() => {
        if (!menuOpen) return;
        const close = (e) => menuRef.current && !menuRef.current.contains(e.target) && setMenuOpen(false);
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, [menuOpen]);

    return (
        <div className="app">
            <Head title={title} />
            <header className="topbar">
                <Link href="/" className="brand">
                    <img src="/images/minipos-logo-160.png" alt="" className="brand-logo" width="44" height="44" />
                    <span className="brand-name">MiniPOS</span>
                </Link>
                <button
                    type="button"
                    className="nav-toggle"
                    aria-label={navOpen ? 'Close menu' : 'Open menu'}
                    aria-expanded={navOpen}
                    aria-controls="main-nav"
                    onClick={() => setNavOpen((o) => !o)}
                >
                    <Icon name={navOpen ? 'close' : 'menu'} size={22} />
                </button>
                <nav id="main-nav" className={'nav' + (navOpen ? ' open' : '')} aria-label="Main">
                    {NAV.filter((item) => item.roles.includes(user.role)).map((item) => {
                        const active = item.match(path);
                        return (
                            <Link key={item.href} href={item.href} className={active ? 'active' : ''} aria-current={active ? 'page' : undefined}>
                                {item.label}
                            </Link>
                        );
                    })}
                </nav>
                <div className="user">
                    <span className="today">{today}</span>
                    <span className="divider" />
                    <div className="user-menu" ref={menuRef}>
                        <button type="button" className="user-button" aria-expanded={menuOpen} aria-haspopup="menu" onClick={() => setMenuOpen((o) => !o)}>
                            <span className="avatar">{initials(user.name)}</span>
                            <span className="user-text">
                                <span className="user-name">{user.name}</span>
                                <span className="user-role">{ROLE_LABEL[user.role]}</span>
                            </span>
                            <Icon name="chevron" size={16} />
                        </button>
                        {menuOpen && (
                            <div className="menu" role="menu">
                                <div className="menu-head">
                                    Signed in as <strong>{user.username}</strong>
                                </div>
                                <Link href="/account" className="menu-item" role="menuitem" onClick={() => setMenuOpen(false)}>
                                    <Icon name="key" size={16} /> Change password
                                </Link>
                                <button type="button" className="menu-item danger" role="menuitem" onClick={() => router.post('/logout')}>
                                    <Icon name="logout" size={16} /> Log out
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </header>
            <main className="page">{children}</main>
            {toast && (
                <div className="toast" role="status">
                    {toast}
                </div>
            )}
        </div>
    );
}
