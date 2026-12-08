<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Sale;
use App\Models\User;
use Database\Seeders\ProductSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CashCurrencyTest extends TestCase
{
    use RefreshDatabase;

    private Product $rice; // $6.50 → with 10% VAT = $7.15 → 29,300 ៛ (7.15 × 4100 = 29,315, rounded to 100)

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed(ProductSeeder::class);
        config(['pos.tax_rate' => 10, 'pos.khr_rate' => 4100]);
        $this->actingAs(User::create(['name' => 'Owner', 'username' => 'owner', 'password' => 'password', 'role' => 'owner']));
        $this->rice = Product::where('name', 'Jasmine Rice 5kg')->first();
    }

    private function payCash(array $cash)
    {
        return $this->post('/sales', [
            'items' => [['product_id' => $this->rice->id, 'quantity' => 1]],
            'payment_method' => 'Cash',
            ...$cash,
        ]);
    }

    public function test_pay_in_riel(): void
    {
        $this->payCash(['cash_currency' => 'KHR', 'cash_received_khr' => 50000])->assertSessionHasNoErrors();

        $sale = Sale::first();
        $this->assertSame('KHR', $sale->cash_currency);
        $this->assertSame(29300, $sale->total_khr);
        $this->assertSame(50000, $sale->cash_received_khr);
        $this->assertSame(20700, $sale->change_khr);
        $this->assertEquals(5.05, $sale->change);        // 20,700 ÷ 4,100
        $this->assertEquals(12.20, $sale->cash_received); // 50,000 ÷ 4,100
    }

    public function test_riel_must_cover_the_total(): void
    {
        $this->payCash(['cash_currency' => 'KHR', 'cash_received_khr' => 20000])->assertSessionHasErrors('cash_received_khr');
        $this->payCash(['cash_currency' => 'KHR'])->assertSessionHasErrors('cash_received_khr');
        $this->assertSame(0, Sale::count());
    }

    public function test_pay_in_usd_shows_change_in_riel_too(): void
    {
        $this->payCash(['cash_currency' => 'USD', 'cash_received' => 10])->assertSessionHasNoErrors();

        $sale = Sale::first();
        $this->assertSame('USD', $sale->cash_currency);
        $this->assertEquals(2.85, $sale->change);
        $this->assertSame(11700, $sale->change_khr); // 2.85 × 4100 = 11,685 → 11,700
    }
}
