<?php

namespace App\Http\Controllers;

use App\Models\Category;
use App\Models\HeldSale;
use App\Models\Product;
use Inertia\Inertia;
use Inertia\Response;

class PosController extends Controller
{
    /**
     * The cashier "New sale" screen.
     */
    public function index(): Response
    {
        $products = Product::with('category:id,name')
            ->where('is_active', true)
            ->orderBy('name')
            ->get()
            ->map(fn (Product $p) => [
                'id' => $p->id,
                'name' => $p->name,
                'barcode' => $p->barcode,
                'price' => $p->price,
                'stock' => $p->stock,
                'image' => $p->imageUrl(),
                'expiry_date' => $p->expiry_date?->format('d/m/Y'),
                'expiry_days' => $p->daysToExpiry(),
                'category' => $p->category?->name,
            ]);

        $held = HeldSale::with('user:id,name')->latest()->get()->map(fn (HeldSale $h) => [
            'id' => $h->id,
            'note' => $h->note,
            'items' => $h->items,
            'discount_type' => $h->discount_type,
            'discount_value' => $h->discount_value,
            'held_by' => $h->user?->name,
            'time' => $h->created_at->format('H:i'),
            'ago' => $h->created_at->diffForHumans(short: true),
        ]);

        return Inertia::render('Pos/Index', [
            'products' => $products,
            'held' => $held,
            'categories' => Category::orderBy('name')->pluck('name'),
        ]);
    }
}
