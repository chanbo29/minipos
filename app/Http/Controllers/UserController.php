<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Owner only: create and manage Manager and Staff accounts.
 */
class UserController extends Controller
{
    public function index(): Response
    {
        $users = User::withCount('sales')
            ->orderByRaw("CASE role WHEN 'owner' THEN 0 WHEN 'manager' THEN 1 ELSE 2 END")
            ->orderBy('name')
            ->get()
            ->map(fn (User $u) => [
                'id' => $u->id,
                'name' => $u->name,
                'username' => $u->username,
                'email' => $u->email,
                'role' => $u->role,
                'is_active' => $u->is_active,
                'sales_count' => $u->sales_count,
                'created_at' => $u->created_at?->format('d/m/Y'),
            ]);

        return Inertia::render('Users/Index', ['users' => $users]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'username' => ['required', 'string', 'min:3', 'max:40', 'alpha_dash', 'unique:users,username'],
            'email' => ['nullable', 'email', 'max:120', 'unique:users,email'],
            'role' => ['required', Rule::in([User::MANAGER, User::STAFF])],
            'password' => ['required', 'string', 'min:6'],
        ]);

        User::create([...$data, 'is_active' => true]);

        return back()->with('success', 'Account created for '.$data['name'].'.');
    }

    public function update(Request $request, User $user): RedirectResponse
    {
        $isSelf = $request->user()->is($user);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'username' => ['required', 'string', 'min:3', 'max:40', 'alpha_dash', Rule::unique('users', 'username')->ignore($user->id)],
            'email' => ['nullable', 'email', 'max:120', Rule::unique('users', 'email')->ignore($user->id)],
            'role' => ['required', Rule::in([User::MANAGER, User::STAFF, User::OWNER])],
            'is_active' => ['boolean'],
            'password' => ['nullable', 'string', 'min:6'],
        ]);

        // Owner accounts keep the owner role and stay active.
        if ($user->isOwner()) {
            $data['role'] = User::OWNER;
            $data['is_active'] = true;
        } elseif ($data['role'] === User::OWNER) {
            $data['role'] = $user->role; // cannot promote to owner here
        }

        if ($isSelf) {
            $data['is_active'] = true;
        }

        if (empty($data['password'])) {
            unset($data['password']);
        }

        $user->update($data);

        return back()->with('success', 'Account updated.');
    }

    public function destroy(Request $request, User $user): RedirectResponse
    {
        if ($user->isOwner() || $request->user()->is($user)) {
            return back()->with('success', 'The owner account cannot be deleted.');
        }

        // Keep accounts that made sales (for sales history) — just disable them.
        if ($user->sales()->exists()) {
            $user->update(['is_active' => false]);

            return back()->with('success', $user->name.' has sales history, so the account was disabled instead of deleted.');
        }

        $user->delete();

        return back()->with('success', 'Account deleted.');
    }
}
