import { createInertiaApp } from '@inertiajs/react';
import { createRoot } from 'react-dom/client';
import PageLoader from './Components/PageLoader';

createInertiaApp({
    title: (title) => (title ? `${title} · MiniPOS` : 'MiniPOS'),
    resolve: (name) => {
        const pages = import.meta.glob('./Pages/**/*.jsx', { eager: true });
        return pages[`./Pages/${name}.jsx`];
    },
    setup({ el, App, props }) {
        createRoot(el).render(
            <>
                <App {...props} />
                <PageLoader />
            </>,
        );
        // Fade out the first-load splash (from app.blade.php) once the page is on screen.
        const splash = document.getElementById('boot-splash');
        if (splash) {
            const started = Number(splash.dataset.start || Date.now());
            setTimeout(() => {
                splash.classList.add('is-done');
                setTimeout(() => splash.remove(), 400);
            }, Math.max(0, 600 - (Date.now() - started))); // show the logo at least 0.6 s
        }
    },
    progress: false, // the logo loader (PageLoader) replaces the thin top bar
});
