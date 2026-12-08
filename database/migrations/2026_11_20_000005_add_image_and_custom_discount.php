<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * - products.image: optional product photo (saved in public/uploads/products)
 * - sales.discount_type: "percent" or "amount" (typed discount on the New sale screen)
 * - sales.discount_percent: now allows decimals, e.g. 7.5 %
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->string('image')->nullable()->after('stock');
        });

        Schema::table('sales', function (Blueprint $table) {
            $table->string('discount_type')->default('percent')->after('subtotal');
            $table->decimal('discount_percent', 5, 2)->default(0)->change();
        });
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn('image');
        });

        Schema::table('sales', function (Blueprint $table) {
            $table->dropColumn('discount_type');
        });
    }
};
