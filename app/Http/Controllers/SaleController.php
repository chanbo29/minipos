<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Models\Sale;
use App\Models\Setting;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class SaleController extends Controller
{
    /**
     * Sales history with search and date filter.
     */
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $date = $request->query('date');

        $sales = Sale::withCount('items')
            ->withSum('items', 'quantity')
            // Search by invoice number, or find sales that contain a product (by barcode or name).
            ->when($search !== '', fn ($q) => $q->where(fn ($w) => $w
                ->where('invoice_no', 'like', "%{$search}%")
                ->orWhereHas('items', fn ($i) => $i
                    ->where('product_name', 'like', "%{$search}%")
                    ->orWhereHas('product', fn ($p) => $p->where('barcode', $search)))))
            ->when($date, fn ($q) => $q->whereDate('created_at', $date))
            ->latest('id')
            ->paginate(15)
            ->withQueryString()
            ->through(fn (Sale $s) => [
                'id' => $s->id,
                'invoice_no' => $s->invoice_no,
                'date' => $s->created_at->format('d/m/Y H:i'),
                'cashier' => $s->cashier,
                'items' => (int) $s->items_sum_quantity,
                'payment_method' => $s->payment_method,
                'total' => $s->total,
            ]);

        return Inertia::render('Sales/Index', [
            'sales' => $sales,
            'filters' => ['search' => $search, 'date' => $date],
        ]);
    }

    /**
     * One sale's receipt.
     */
    public function show(Sale $sale): Response
    {
        return Inertia::render('Sales/Show', [
            'sale' => $sale->toReceipt(),
        ]);
    }

    /**
     * Checkout: save the sale, its items and reduce stock.
     * Prices and totals are always recalculated on the server.
     */
    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', 'integer', 'exists:products,id'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:9999'],
            // Discount typed by the cashier: a percent (0-100) or a $ amount.
            'discount_type' => ['nullable', Rule::in(['percent', 'amount'])],
            'discount_value' => ['nullable', 'numeric', 'min:0', 'max:99999'],
            'discount_percent' => ['nullable', 'numeric', 'min:0', 'max:100'], // older clients
            'payment_method' => ['required', Rule::in(['Cash', 'KHQR', 'Card'])],
            // Cash in USD (cash_received) or Khmer riel (cash_received_khr).
            'cash_currency' => ['nullable', Rule::in(['USD', 'KHR'])],
            'cash_received' => ['nullable', 'numeric', 'min:0', 'max:999999'],
            'cash_received_khr' => ['nullable', 'integer', 'min:0', 'max:4000000000'],
        ]);

        $user = $request->user();

        $sale = DB::transaction(function () use ($data, $user) {
            // Merge duplicate lines of the same product.
            $quantities = [];
            foreach ($data['items'] as $line) {
                $quantities[$line['product_id']] = ($quantities[$line['product_id']] ?? 0) + $line['quantity'];
            }

            $products = Product::whereIn('id', array_keys($quantities))->lockForUpdate()->get()->keyBy('id');

            $lines = [];
            $subtotalCents = 0;

            foreach ($quantities as $productId => $qty) {
                $product = $products[$productId];

                if (! $product->is_active) {
                    throw ValidationException::withMessages(['items' => "{$product->name} is no longer sold."]);
                }
                if ($product->isExpired()) {
                    throw ValidationException::withMessages(['items' => "{$product->name} is expired and cannot be sold."]);
                }
                if ($product->stock < $qty) {
                    throw ValidationException::withMessages([
                        'items' => "Not enough stock for {$product->name}. Only {$product->stock} left.",
                    ]);
                }

                $priceCents = (int) round($product->price * 100);
                $lineCents = $priceCents * $qty;
                $subtotalCents += $lineCents;

                $lines[] = [
                    'product' => $product,
                    'quantity' => $qty,
                    'unit_price' => $priceCents / 100,
                    'unit_cost' => round((float) $product->cost_price, 2),
                    'line_total' => $lineCents / 100,
                ];
            }

            $taxRate = Setting::taxRate();
            $discountType = $data['discount_type'] ?? 'percent';
            $discountValue = (float) ($data['discount_value'] ?? $data['discount_percent'] ?? 0);

            if ($discountType === 'percent') {
                if ($discountValue > 100) {
                    throw ValidationException::withMessages(['discount_value' => 'Discount cannot be more than 100%.']);
                }
                $discountPercent = round($discountValue, 2);
                $discountCents = (int) round($subtotalCents * $discountPercent / 100);
            } else {
                $discountCents = (int) round($discountValue * 100);
                if ($discountCents > $subtotalCents) {
                    throw ValidationException::withMessages(['discount_value' => 'Discount cannot be more than the subtotal ($'.number_format($subtotalCents / 100, 2).').']);
                }
                $discountPercent = $subtotalCents > 0 ? round($discountCents * 100 / $subtotalCents, 2) : 0;
            }

            $taxCents = (int) round(($subtotalCents - $discountCents) * $taxRate / 100);
            $totalCents = $subtotalCents - $discountCents + $taxCents;
            $total = $totalCents / 100;

            $khrRate = Setting::khrRate();
            $totalKhr = (int) (round($total * $khrRate / 100) * 100); // rounded to 100 ៛
            $cashCurrency = 'USD';
            $cash = null;
            $cashKhr = null;
            $change = 0;
            $changeKhr = 0;

            if ($data['payment_method'] === 'Cash') {
                $cashCurrency = $data['cash_currency'] ?? 'USD';

                if ($cashCurrency === 'KHR') {
                    if (! isset($data['cash_received_khr'])) {
                        throw ValidationException::withMessages(['cash_received_khr' => 'Enter the riel the customer gave.']);
                    }
                    $cashKhr = (int) $data['cash_received_khr'];
                    if ($cashKhr < $totalKhr) {
                        throw ValidationException::withMessages([
                            'cash_received_khr' => 'Cash received is less than the total ('.number_format($totalKhr).' ៛).',
                        ]);
                    }
                    $changeKhr = $cashKhr - $totalKhr;
                    $cash = round($cashKhr / $khrRate, 2);       // USD value, for reports
                    $change = round($changeKhr / $khrRate, 2);
                } else {
                    if (! isset($data['cash_received'])) {
                        throw ValidationException::withMessages(['cash_received' => 'Enter the cash received.']);
                    }
                    $cash = round((float) $data['cash_received'], 2);
                    if ((int) round($cash * 100) < $totalCents) {
                        throw ValidationException::withMessages([
                            'cash_received' => 'Cash received is less than the total ($'.number_format($total, 2).').',
                        ]);
                    }
                    $change = ((int) round($cash * 100) - $totalCents) / 100;
                    $changeKhr = (int) (round($change * $khrRate / 100) * 100); // same change in riel
                }
            }

            $nextId = (int) (Sale::max('id') ?? 0) + 1;

            $sale = Sale::create([
                'invoice_no' => 'INV-'.str_pad((string) $nextId, 6, '0', STR_PAD_LEFT),
                'user_id' => $user->id,
                'cashier' => $user->name,
                'subtotal' => $subtotalCents / 100,
                'discount_type' => $discountType,
                'discount_percent' => $discountPercent,
                'discount' => $discountCents / 100,
                'tax_rate' => $taxRate,
                'tax' => $taxCents / 100,
                'total' => $total,
                'total_khr' => $totalKhr,
                'payment_method' => $data['payment_method'],
                'cash_currency' => $cashCurrency,
                'cash_received' => $cash,
                'cash_received_khr' => $cashKhr,
                'change' => $change,
                'change_khr' => $changeKhr,
            ]);

            foreach ($lines as $line) {
                $sale->items()->create([
                    'product_id' => $line['product']->id,
                    'product_name' => $line['product']->name,
                    'unit_price' => $line['unit_price'],
                    'unit_cost' => $line['unit_cost'],
                    'quantity' => $line['quantity'],
                    'line_total' => $line['line_total'],
                ]);

                $line['product']->decrement('stock', $line['quantity']);
            }

            return $sale;
        });

        return redirect()->route('pos')->with('sale', $sale->toReceipt());
    }
}
