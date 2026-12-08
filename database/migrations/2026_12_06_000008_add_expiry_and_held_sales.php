<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * - products.expiry_date: optional "best before" date (milk, bread, snacks...)
 * - held_sales: carts put on hold at the New sale screen, to resume later
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->date('expiry_date')->nullable()->after('stock');
        });

        Schema::create('held_sales', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('note', 80)->nullable();
            $table->json('items');                       // [{product_id, quantity}]
            $table->string('discount_type')->default('percent');
            $table->decimal('discount_value', 10, 2)->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('held_sales');

        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn('expiry_date');
        });
    }
};
