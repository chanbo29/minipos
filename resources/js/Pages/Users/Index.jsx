import { router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import AppLayout, { ROLE_LABEL } from '../../Layouts/AppLayout';
import Icon from '../../Components/Icon';
import { initials } from '../../lib/format';

const EMPTY = { name: '', username: '', email: '', role: 'staff', password: '', is_active: true };

const ROLE_HELP = {
    manager: 'Manager: New sale, Products, Sales history, Reports',
    staff: 'Staff: New sale and Sales history only',
};

export default function UsersIndex({ users }) {
    const { auth } = usePage().props;
    const [editing, setEditing] = useState(null); // null closed, {} new, user = edit
    const form = useForm(EMPTY);

    const openNew = () => {
        form.clearErrors();
        form.setData(EMPTY);
        setEditing({});
    };

    const openEdit = (u) => {
        form.clearErrors();
        form.setData({ name: u.name, username: u.username, email: u.email || '', role: u.role, password: '', is_active: u.is_active });
        setEditing(u);
    };

    const close = () => setEditing(null);

    const submit = (e) => {
        e.preventDefault();
        const options = { preserveScroll: true, onSuccess: close };
        if (editing?.id) form.put(`/users/${editing.id}`, options);
        else form.post('/users', options);
    };

    const remove = (u) => {
        if (!window.confirm(`Delete the account "${u.username}"?`)) return;
        router.delete(`/users/${u.id}`, { preserveScroll: true });
    };

    const isOwnerRow = editing?.role === 'owner';

    return (
        <AppLayout title="Users">
            <div className="page-head">
                <div>
                    <h1 className="page-title">Users</h1>
                    <p className="page-sub">Create login accounts for your managers and staff.</p>
                </div>
                <button type="button" className="btn btn-primary" onClick={openNew}>
                    <Icon name="plus" size={18} /> New account
                </button>
            </div>

            <div className="card">
                <div className="table-wrap">
                    <table className="table">
                        <thead>
                            <tr>
                                <th scope="col">Name</th>
                                <th scope="col">Username</th>
                                <th scope="col">Role</th>
                                <th scope="col">Status</th>
                                <th scope="col" className="num">
                                    Sales
                                </th>
                                <th scope="col">Created</th>
                                <th scope="col" className="num">
                                    <span className="sr-only">Actions</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {users.map((u) => (
                                <tr key={u.id}>
                                    <td>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                            <span className="avatar">{initials(u.name)}</span>
                                            <div>
                                                <div style={{ fontWeight: 600 }}>
                                                    {u.name} {u.id === auth.user.id && <span style={{ color: 'var(--muted-2)', fontWeight: 400 }}>(you)</span>}
                                                </div>
                                                {u.email && <div style={{ fontSize: 12, color: 'var(--muted-2)' }}>{u.email}</div>}
                                            </div>
                                        </div>
                                    </td>
                                    <td className="mono">{u.username}</td>
                                    <td>
                                        <span className={'badge ' + (u.role === 'owner' ? 'badge-dark' : u.role === 'manager' ? 'badge-blue' : '')}>{ROLE_LABEL[u.role]}</span>
                                    </td>
                                    <td>{u.is_active ? <span className="badge badge-green">Active</span> : <span className="badge badge-gray">Disabled</span>}</td>
                                    <td className="num">{u.sales_count}</td>
                                    <td>{u.created_at}</td>
                                    <td className="num" style={{ whiteSpace: 'nowrap' }}>
                                        <button type="button" className="btn btn-sm" onClick={() => openEdit(u)} aria-label={`Edit ${u.name}`}>
                                            <Icon name="edit" size={16} /> Edit
                                        </button>{' '}
                                        {u.role !== 'owner' && (
                                            <button type="button" className="btn btn-sm btn-danger" onClick={() => remove(u)} aria-label={`Delete ${u.name}`}>
                                                <Icon name="trash" size={16} />
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {editing && (
                <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && close()}>
                    <form className="modal" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="user-form-title">
                        <h2 className="modal-title" id="user-form-title">
                            {editing.id ? `Edit ${editing.name}` : 'New account'}
                        </h2>
                        <div className="form-grid">
                            <div className="field full">
                                <label htmlFor="u-name">Full name</label>
                                <input id="u-name" className="input" value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} autoFocus />
                                {form.errors.name && <span className="error">{form.errors.name}</span>}
                            </div>
                            <div className="field">
                                <label htmlFor="u-username">Username (for login)</label>
                                <input id="u-username" className="input mono" autoComplete="off" value={form.data.username} onChange={(e) => form.setData('username', e.target.value.toLowerCase().replace(/\s/g, ''))} />
                                {form.errors.username && <span className="error">{form.errors.username}</span>}
                            </div>
                            <div className="field">
                                <label htmlFor="u-email">Email (optional)</label>
                                <input id="u-email" className="input" type="email" value={form.data.email} onChange={(e) => form.setData('email', e.target.value)} />
                                {form.errors.email && <span className="error">{form.errors.email}</span>}
                            </div>
                            {!isOwnerRow && (
                                <div className="field full">
                                    <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-2)' }}>Role</span>
                                    <div className="role-picker" role="radiogroup" aria-label="Role">
                                        {['manager', 'staff'].map((r) => (
                                            <label key={r} className={'role-option' + (form.data.role === r ? ' active' : '')}>
                                                <input type="radio" name="role" value={r} checked={form.data.role === r} onChange={() => form.setData('role', r)} />
                                                <span style={{ fontWeight: 600 }}>{ROLE_LABEL[r]}</span>
                                                <span style={{ fontSize: 12, color: 'var(--muted-2)' }}>{ROLE_HELP[r].split(': ')[1]}</span>
                                            </label>
                                        ))}
                                    </div>
                                    {form.errors.role && <span className="error">{form.errors.role}</span>}
                                </div>
                            )}
                            <div className="field full">
                                <label htmlFor="u-password">{editing.id ? 'New password (leave empty to keep the current one)' : 'Password (at least 6 characters)'}</label>
                                <input id="u-password" className="input" type="text" autoComplete="new-password" value={form.data.password} onChange={(e) => form.setData('password', e.target.value)} />
                                {form.errors.password && <span className="error">{form.errors.password}</span>}
                            </div>
                            {editing.id && !isOwnerRow && editing.id !== auth.user.id && (
                                <label className="check full">
                                    <input type="checkbox" checked={!!form.data.is_active} onChange={(e) => form.setData('is_active', e.target.checked)} />
                                    Account is active (can log in)
                                </label>
                            )}
                        </div>
                        <div className="modal-actions" style={{ marginTop: 20 }}>
                            <button type="button" className="btn" onClick={close}>
                                Cancel
                            </button>
                            <button type="submit" className="btn btn-primary" disabled={form.processing}>
                                {form.processing ? 'Saving…' : editing.id ? 'Save changes' : 'Create account'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </AppLayout>
    );
}
