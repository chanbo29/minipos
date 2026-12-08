import { useForm, usePage } from '@inertiajs/react';
import AppLayout, { ROLE_LABEL } from '../../Layouts/AppLayout';

export default function AccountEdit() {
    const { auth } = usePage().props;
    const form = useForm({ current_password: '', password: '', password_confirmation: '' });

    const submit = (e) => {
        e.preventDefault();
        form.put('/account/password', { preserveScroll: true, onSuccess: () => form.reset() });
    };

    return (
        <AppLayout title="My account">
            <div className="page-head">
                <div>
                    <h1 className="page-title">My account</h1>
                    <p className="page-sub">
                        {auth.user.name} · @{auth.user.username} · {ROLE_LABEL[auth.user.role]}
                    </p>
                </div>
            </div>

            <form className="card" style={{ maxWidth: 480, padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }} onSubmit={submit}>
                <h2 style={{ margin: 0, fontSize: 17 }}>Change password</h2>
                <div className="field">
                    <label htmlFor="current_password">Current password</label>
                    <input id="current_password" className="input" type="password" autoComplete="current-password" value={form.data.current_password} onChange={(e) => form.setData('current_password', e.target.value)} />
                    {form.errors.current_password && <span className="error">{form.errors.current_password}</span>}
                </div>
                <div className="field">
                    <label htmlFor="password">New password (at least 6 characters)</label>
                    <input id="password" className="input" type="password" autoComplete="new-password" value={form.data.password} onChange={(e) => form.setData('password', e.target.value)} />
                    {form.errors.password && <span className="error">{form.errors.password}</span>}
                </div>
                <div className="field">
                    <label htmlFor="password_confirmation">Confirm new password</label>
                    <input id="password_confirmation" className="input" type="password" autoComplete="new-password" value={form.data.password_confirmation} onChange={(e) => form.setData('password_confirmation', e.target.value)} />
                </div>
                <div>
                    <button type="submit" className="btn btn-primary" disabled={form.processing}>
                        {form.processing ? 'Saving…' : 'Change password'}
                    </button>
                </div>
            </form>
        </AppLayout>
    );
}
