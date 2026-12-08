<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Product extends Model
{
    protected $fillable = ['category_id', 'name', 'barcode', 'cost_price', 'price', 'stock', 'expiry_date', 'image', 'is_active'];

    protected function casts(): array
    {
        return [
            'price' => 'float',
            'cost_price' => 'float',
            'stock' => 'integer',
            'is_active' => 'boolean',
            'expiry_date' => 'date',
        ];
    }

    /** Days until expiry (negative = already expired), or null when no date. */
    public function daysToExpiry(): ?int
    {
        return $this->expiry_date ? (int) now()->startOfDay()->diffInDays($this->expiry_date->copy()->startOfDay(), false) : null;
    }

    public function isExpired(): bool
    {
        return $this->expiry_date !== null && $this->daysToExpiry() < 0;
    }

    /** Public URL of the product photo, or null. */
    public function imageUrl(): ?string
    {
        return $this->image ? '/'.ltrim($this->image, '/') : null;
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function saleItems(): HasMany
    {
        return $this->hasMany(SaleItem::class);
    }
}
