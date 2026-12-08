<?php

namespace App\Http\Controllers;

use App\Models\HeldSale;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Hold the current cart and resume it later (e.g. a customer forgot their wallet).
 */
class HeldSaleController extends Controller
{
    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'note' => ['nullable', 'string', 'max:80'],
            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.product_id' => ['required', 'integer', 'exists:products,id'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:9999'],
            'discount_type' => ['nullable', Rule::in(['percent', 'amount'])],
            'discount_value' => ['nullable', 'numeric', 'min:0', 'max:99999'],
        ]);

        HeldSale::create([
            'user_id' => $request->user()->id,
            'note' => $data['note'] ?? null,
            'items' => collect($data['items'])->map(fn ($i) => [
                'product_id' => (int) $i['product_id'],
                'quantity' => (int) $i['quantity'],
            ])->values()->all(),
            'discount_type' => $data['discount_type'] ?? 'percent',
            'discount_value' => $data['discount_value'] ?? 0,
        ]);

        return back()->with('success', 'Sale put on hold.');
    }

    /** Resume = the screen loads the items, then the held sale is removed. */
    public function destroy(HeldSale $heldSale): RedirectResponse
    {
        $heldSale->delete();

        return back();
    }
}
