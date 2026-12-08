// Money helpers. All maths is done in cents to avoid floating-point errors.

export const toCents = (n) => Math.round(Number(n || 0) * 100);

export const money = (n) =>
    '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const riel = (n) => Number(n || 0).toLocaleString('en-US') + ' ៛';

// USD → KHR, rounded to the nearest 100 riel (same rule as the server).
export const toKhr = (usd, rate) => Math.round((Number(usd || 0) * rate) / 100) * 100;

export const initials = (name = '') => {
    const words = name.split(' ').filter(Boolean);
    return ((words[0]?.[0] || '') + (words[1]?.[0] || '')).toUpperCase();
};
