<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Sale;
use App\Models\User;
use Database\Seeders\ProductSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PosTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed(ProductSeeder::class);
        config(['pos.tax_rate' => 10, 'pos.khr_rate' => 4100]);

        $owner = User::create(['name' => 'Owner', 'username' => 'owner', 'password' => 'password', 'role' => 'owner']);
        $this->actingAs($owner);
    }

    public function test_pages_load(): void
    {
        foreach (['/', '/products', '/sales', '/reports', '/users', '/settings', '/account'] as $url) {
            $this->get($url)->assertOk();
        }
    }

    public function test_cash_sale_is_saved_and_stock_is_reduced(): void
    {
        $water = Product::where('name', 'Mineral Water 500ml')->first();
        $rice = Product::where('name', 'Jasmine Rice 5kg')->first();

        $this->post('/sales', [
            'items' => [
                ['product_id' => $water->id, 'quantity' => 2],
                ['product_id' => $rice->id, 'quantity' => 1],
            ],
            'discount_percent' => 10,
            'payment_method' => 'Cash',
            'cash_received' => 10,
        ])->assertRedirect('/')->assertSessionHas('sale');

        $sale = Sale::first();
        $this->assertSame('INV-000001', $sale->invoice_no);
        $this->assertSame('Owner', $sale->cashier);
        $this->assertEquals(7.50, $sale->subtotal);
        $this->assertEquals(0.75, $sale->discount);
        $this->assertEquals(0.68, $sale->tax);
        $this->assertEquals(7.43, $sale->total);
        $this->assertEquals(2.57, $sale->change);
        $this->assertCount(2, $sale->items);
        $this->assertSame(118, $water->fresh()->stock);
        $this->assertSame(14, $rice->fresh()->stock);
    }

    public function test_cash_must_cover_the_total(): void
    {
        $rice = Product::where('name', 'Jasmine Rice 5kg')->first();

        $this->post('/sales', [
            'items' => [['product_id' => $rice->id, 'quantity' => 1]],
            'discount_percent' => 0,
            'payment_method' => 'Cash',
            'cash_received' => 1,
        ])->assertSessionHasErrors('cash_received');

        $this->assertSame(0, Sale::count());
    }

    public function test_cannot_sell_more_than_stock(): void
    {
        $bread = Product::where('name', 'White Bread')->first(); // stock 4

        $this->post('/sales', [
            'items' => [['product_id' => $bread->id, 'quantity' => 9]],
            'discount_percent' => 0,
            'payment_method' => 'Card',
        ])->assertSessionHasErrors('items');

        $this->assertSame(4, $bread->fresh()->stock);
    }
}
