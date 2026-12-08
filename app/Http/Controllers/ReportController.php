<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\Setting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Reports for a period: today, last 7 days, this month or a custom date range.
 * The page can download the same report as Excel or PDF (built in the browser
 * from export()).
 */
class ReportController extends Controller
{
    public function index(Request $request): Response
    {
        [$from, $to, $period] = $this->range($request);

        return Inertia::render('Reports/Index', [
            'period' => $period,
            'from' => $from->toDateString(),
            'to' => $to->toDateString(),
            'label' => $this->label($from, $to, $period),
            ...$this->report($from, $to),
            'lowStock' => Product::where('is_active', true)
                ->where('stock', '<', config('pos.low_stock'))
                ->orderBy('stock')
                ->get(['id', 'name', 'stock']),
            'expiring' => $this->expiring(),
        ]);
    }

    /** Everything needed for the Excel / PDF file, including every sale in the period. */
    public function export(Request $request): JsonResponse
    {
        [$from, $to, $period] = $this->range($request);

        $sales = Sale::with('items:id,sale_id,quantity,unit_cost')
            ->whereBetween('created_at', [$from, $to])
            ->orderBy('id')
            ->get()
            ->map(fn (Sale $s) => [
                'invoice_no' => $s->invoice_no,
                'date' => $s->created_at->format('d/m/Y H:i'),
                'cashier' => $s->cashier,
                'items' => (int) $s->items->sum('quantity'),
                'payment_method' => $s->payment_method,
                'cash_currency' => $s->payment_method === 'Cash' ? $s->cash_currency : '',
                'subtotal' => $s->subtotal,
                'discount' => $s->discount,
                'tax' => $s->tax,
                'total' => $s->total,
                'total_khr' => $s->total_khr,
                // Profit = paid before VAT (subtotal − discount) − buy price of the items.
                'profit' => round($s->subtotal - $s->discount - $s->items->sum(fn ($i) => $i->unit_cost * $i->quantity), 2),
            ]);

        return response()->json([
            'shop' => Setting::get('shop_name'),
            'label' => $this->label($from, $to, $period),
            'from' => $from->toDateString(),
            'to' => $to->toDateString(),
            'generated' => now()->format('d/m/Y H:i'),
            'generated_by' => $request->user()->name,
            'sheets' => Setting::reportExportSheets(),   // chosen in Settings → Excel export · Reports
            'columns' => Setting::reportExportColumns(),
            ...$this->report($from, $to),
            'sales' => $sales,
        ]);
    }

    /** @return array{0: Carbon, 1: Carbon, 2: string} */
    private function range(Request $request): array
    {
        $request->validate([
            'period' => ['nullable', 'in:today,week,month,custom'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
        ]);

        $period = $request->query('period', 'today');
        $today = Carbon::today();

        [$from, $to] = match ($period) {
            'week' => [$today->copy()->subDays(6), $today->copy()],
            'month' => [$today->copy()->startOfMonth(), $today->copy()],
            'custom' => [
                Carbon::parse($request->query('from', $today->toDateString()))->startOfDay(),
                Carbon::parse($request->query('to', $today->toDateString()))->startOfDay(),
            ],
            default => [$today->copy(), $today->copy()],
        };

        if ($from->gt($to)) {
            [$from, $to] = [$to, $from];
        }
        // Keep reports to at most 1 year.
        if ($from->diffInDays($to) > 366) {
            $from = $to->copy()->subDays(366);
        }

        return [$from->startOfDay(), $to->endOfDay(), $period];
    }

    private function label(Carbon $from, Carbon $to, string $period): string
    {
        return match ($period) {
            'today' => 'Today, '.$from->format('d M Y'),
            'week' => 'Last 7 days, '.$from->format('d M').' – '.$to->format('d M Y'),
            'month' => $from->format('F Y'),
            default => $from->isSameDay($to) ? $from->format('d M Y') : $from->format('d M Y').' – '.$to->format('d M Y'),
        };
    }

    private function report(Carbon $from, Carbon $to): array
    {
        $sales = Sale::whereBetween('created_at', [$from, $to]);
        $items = SaleItem::whereHas('sale', fn ($q) => $q->whereBetween('created_at', [$from, $to]));

        $revenue = round((float) (clone $sales)->sum('total'), 2);
        $orders = (clone $sales)->count();
        $discount = round((float) (clone $sales)->sum('discount'), 2);
        $tax = round((float) (clone $sales)->sum('tax'), 2);
        // Profit = what customers paid before VAT (subtotal − discount) − buy price of the items sold.
        $netSales = (float) (clone $sales)->sum('subtotal') - $discount;
        $cost = (float) (clone $items)->sum(DB::raw('unit_cost * quantity'));
        $profit = round($netSales - $cost, 2);

        $summary = [
            'revenue' => $revenue,
            'orders' => $orders,
            'items' => (int) (clone $items)->sum('quantity'),
            'average' => $orders > 0 ? round($revenue / $orders, 2) : 0,
            'profit' => $profit,
            'margin' => $netSales > 0 ? round($profit / $netSales * 100, 1) : 0,
            'discount' => $discount,
            'tax' => $tax,
        ];

        // Revenue per day (per month when the range is longer than 62 days).
        $byMonth = $from->diffInDays($to) > 62;
        $grouped = (clone $sales)->get(['total', 'subtotal', 'discount', 'created_at', 'id'])
            ->groupBy(fn (Sale $s) => $byMonth ? $s->created_at->format('Y-m') : $s->created_at->toDateString());

        $chart = [];
        $cursor = $from->copy()->startOfDay();
        while ($cursor->lte($to)) {
            $key = $byMonth ? $cursor->format('Y-m') : $cursor->toDateString();
            $group = $grouped->get($key, collect());
            $chart[] = [
                'label' => $byMonth ? $cursor->format('M Y') : $cursor->format('D d'),
                'date' => $byMonth ? $cursor->format('M Y') : $cursor->format('d/m/Y'),
                'orders' => $group->count(),
                'total' => round($group->sum('total'), 2),
            ];
            $byMonth ? $cursor->addMonthNoOverflow()->startOfMonth() : $cursor->addDay();
        }

        $topProducts = (clone $items)->select(
            'product_name',
            DB::raw('SUM(quantity) as qty'),
            DB::raw('SUM(line_total) as revenue'),
            DB::raw('SUM(line_total - unit_cost * quantity) as profit'),
        )
            ->groupBy('product_name')
            ->orderByDesc('qty')
            ->limit(10)
            ->get()
            ->map(fn ($row) => [
                'name' => $row->product_name,
                'qty' => (int) $row->qty,
                'revenue' => round((float) $row->revenue, 2),
                'profit' => round((float) $row->profit, 2),
            ]);

        $payments = (clone $sales)->select('payment_method', DB::raw('COUNT(*) as orders'), DB::raw('SUM(total) as total'))
            ->groupBy('payment_method')
            ->get()
            ->map(fn ($row) => [
                'method' => $row->payment_method,
                'orders' => (int) $row->orders,
                'total' => round((float) $row->total, 2),
            ]);

        return [
            'summary' => $summary,
            'chart' => $chart,
            'topProducts' => $topProducts,
            'payments' => $payments,
        ];
    }

    /** Products that expired or expire within 7 days. */
    private function expiring(): array
    {
        return Product::where('is_active', true)
            ->whereNotNull('expiry_date')
            ->whereDate('expiry_date', '<=', Carbon::today()->addDays(7))
            ->orderBy('expiry_date')
            ->get()
            ->map(fn (Product $p) => [
                'id' => $p->id,
                'name' => $p->name,
                'stock' => $p->stock,
                'date' => $p->expiry_date->format('d/m/Y'),
                'days' => $p->daysToExpiry(),
            ])
            ->all();
    }
}
