import { Link } from '@inertiajs/react';

// Renders Laravel paginator links.
export default function Pagination({ links }) {
    if (!links || links.length <= 3) return null;

    return (
        <nav className="pagination" aria-label="Pagination">
            {links.map((link, i) => {
                const label = link.label.replace('&laquo;', '«').replace('&raquo;', '»');
                if (!link.url) {
                    return (
                        <span key={i} className="disabled">
                            {label}
                        </span>
                    );
                }
                return (
                    <Link key={i} href={link.url} className={link.active ? 'current' : ''} preserveScroll>
                        {label}
                    </Link>
                );
            })}
        </nav>
    );
}
