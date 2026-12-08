<?php

namespace App\Http\Middleware;

use App\Models\Setting;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that is loaded on the first page visit.
     */
    protected $rootView = 'app';

    /**
     * Props shared with every React page.
     */
    public function share(Request $request): array
    {
        $user = $request->user();
        $s = Setting::allValues();

        return [
            ...parent::share($request),
            'auth' => [
                'user' => $user ? [
                    'id' => $user->id,
                    'name' => $user->name,
                    'username' => $user->username,
                    'role' => $user->role,
                ] : null,
            ],
            'pos' => [
                'shopName' => $s['shop_name'],
                'shopAddress' => $s['shop_address'],
                'shopPhone' => $s['shop_phone'],
                'receiptFooter' => $s['receipt_footer'],
                'receiptShowKhr' => $s['receipt_show_khr'] === '1',
                'taxRate' => (float) $s['tax_rate'],
                'khrRate' => (int) $s['khr_rate'],
                'khqrImage' => $s['khqr_image'] ? '/'.ltrim($s['khqr_image'], '/') : null,
                'lowStock' => (int) config('pos.low_stock'),
            ],
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'sale' => fn () => $request->session()->get('sale'),
            ],
        ];
    }
}
