<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A cart put on hold at the New sale screen. */
class HeldSale extends Model
{
    protected $fillable = ['user_id', 'note', 'items', 'discount_type', 'discount_value'];

    protected function casts(): array
    {
        return [
            'items' => 'array',
            'discount_value' => 'float',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
