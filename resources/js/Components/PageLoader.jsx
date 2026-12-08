import { router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';

/**
 * Full-page loading screen with the MiniPOS logo.
 * Shows when you open another page (menu links, pagination, back/forward).
 * Fast pages (under ~180 ms) never show it, so there is no flicker.
 * Live search / filters that stay on the same page do not show it.
 */
export default function PageLoader() {
    const [visible, setVisible] = useState(false);
    const showTimer = useRef(null);
    const shownAt = useRef(0);

    useEffect(() => {
        const isPageChange = (visit) => visit.method === 'get' && !visit.preserveState && !(visit.only && visit.only.length) && !visit.prefetch;

        const offStart = router.on('start', (e) => {
            if (!isPageChange(e.detail.visit)) return;
            clearTimeout(showTimer.current);
            showTimer.current = setTimeout(() => {
                shownAt.current = Date.now();
                setVisible(true);
            }, 180);
        });
        const offFinish = router.on('finish', () => {
            clearTimeout(showTimer.current);
            if (!shownAt.current) return;
            // Once visible, stay at least 450 ms so the animation doesn't blink.
            const wait = Math.max(0, 450 - (Date.now() - shownAt.current));
            showTimer.current = setTimeout(() => {
                shownAt.current = 0;
                setVisible(false);
            }, wait);
        });
        return () => {
            offStart();
            offFinish();
            clearTimeout(showTimer.current);
        };
    }, []);

    return (
        <div className={'page-loader' + (visible ? ' is-on' : '')} aria-hidden={!visible} role="status" aria-live="polite">
            <LogoSpinner label={visible ? 'Loading…' : ''} />
        </div>
    );
}

export function LogoSpinner({ label = 'Loading…' }) {
    return (
        <div className="logo-spinner">
            <div className="logo-spinner-mark">
                <svg className="logo-spinner-ring" viewBox="0 0 120 120" aria-hidden="true">
                    <defs>
                        <linearGradient id="ls-grad" x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor="#2563eb" />
                            <stop offset="55%" stopColor="#60a5fa" />
                            <stop offset="100%" stopColor="#facc15" />
                        </linearGradient>
                    </defs>
                    <circle cx="60" cy="60" r="54" className="ls-track" />
                    <circle cx="60" cy="60" r="54" className="ls-arc" stroke="url(#ls-grad)" />
                </svg>
                <span className="logo-spinner-pulse" />
                <img src="/images/minipos-logo-160.png" alt="" width="80" height="80" />
            </div>
            <div className="logo-spinner-text">
                <strong>
                    Mini<span>POS</span>
                </strong>
                <span className="logo-spinner-label">
                    {label}
                    <i />
                    <i />
                    <i />
                </span>
            </div>
        </div>
    );
}
