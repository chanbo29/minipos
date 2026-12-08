<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cash can be paid in USD or Khmer riel (KHR).
 * - cash_currency: "USD" or "KHR"
 * - cash_received_khr: riel the customer gave (when paying in KHR)
 * - change_khr: change in riel (rounded to 100 ៛)
 * cash_received / change stay in USD so reports keep working.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sales', function (Blueprint $table) {
            $table->string('cash_currency', 3)->default('USD')->after('payment_method');
            $table->unsignedInteger('cash_received_khr')->nullable()->after('cash_received');
            $table->unsignedInteger('change_khr')->default(0)->after('change');
        });
    }

    public function down(): void
    {
        Schema::table('sales', function (Blueprint $table) {
            $table->dropColumn(['cash_currency', 'cash_received_khr', 'change_khr']);
        });
    }
};
