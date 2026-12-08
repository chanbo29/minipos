<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Sale extends Model
{
    protected $fillable = [
        'invoice_no', 'user_id', 'cashier', 'subtotal', 'discount_type', 'discount_percent', 'discount',
        'tax_rate', 'tax', 'total', 'total_khr', 'payment_method',
        'cash_currency', 'cash_received', 'cash_received_khr', 'change', 'change_khr',
    ];

    protected function casts(): array
    {
        return [
            'subtotal' => 'float',
            'discount_percent' => 'float',
            'discount' => 'float',
            'tax_rate' => 'float',
            'tax' => 'float',
            'total' => 'float',
            'total_khr' => 'integer',
            'cash_received' => 'float',
            'change' => 'float',
            'cash_received_khr' => 'integer',
            'change_khr' => 'integer',
        ];
    }

    public function items(): HasMany
    {
        return $this->hasMany(SaleItem::class);
    }

    /**
     * Receipt data used by the React receipt component.
     */
    public function toReceipt(): array
    {
        $this->loadMissing('items');

        return [
            'id' => $this->id,
            'invoice_no' => $this->invoice_no,
            'cashier' => $this->cashier,
            'date' => $this->created_at->format('d/m/Y H:i'),
            'subtotal' => $this->subtotal,
            'discount_type' => $this->discount_type,
            'discount_percent' => $this->discount_percent,
            'discount' => $this->discount,
            'tax_rate' => $this->tax_rate,
            'tax' => $this->tax,
            'total' => $this->total,
            'total_khr' => $this->total_khr,
            'payment_method' => $this->payment_method,
            'cash_currency' => $this->cash_currency,
            'cash_received' => $this->cash_received,
            'cash_received_khr' => $this->cash_received_khr,
            'change' => $this->change,
            'change_khr' => $this->change_khr,
            'items' => $this->items->map(fn (SaleItem $item) => [
                'name' => $item->product_name,
                'unit_price' => $item->unit_price,
                'quantity' => $item->quantity,
                'line_total' => $item->line_total,
            ])->values(),
        ];
    }
}
