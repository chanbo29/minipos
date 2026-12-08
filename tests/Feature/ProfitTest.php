<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\SaleItem;
use App\Models\User;
use Database\Seeders\ProductSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProfitTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed(ProductSeeder::class);
        config(['pos.tax_rate' => 10]);
        $this->actingAs(User::create(['name' => 'Owner', 'username' => 'owner', 'password' => 'password', 'role' => 'owner']));
    }

    public function test_product_needs_buy_and_sell_price(): void
    {
        $this->post('/products', ['name' => 'Soda', 'category_id' => 1, 'price' => 1, 'stock' => 5])->assertSessionHasErrors('cost_price');

        $this->post('/products', ['name' => 'Soda', 'category_id' => 1, 'cost_price' => 0.6, 'price' => 1, 'stock' => 5])->assertSessionHasNoErrors();
        $soda = Product::where('name', 'Soda')->first();
        $this->assertEquals(0.6, $soda->cost_price);
        $this->assertEquals(1.0, $soda->price);
    }

    public function test_sale_keeps_buy_price_and_report_shows_profit(): void
    {
        $rice = Product::where('name', 'Jasmine Rice 5kg')->first(); // buy 5.20, sell 6.50

        $this->post('/sales', [
            'items' => [['product_id' => $rice->id, 'quantity' => 2]], // subtotal 13.00, cost 10.40
            'discount_type' => 'amount',
            'discount_value' => 1,                                     // net 12.00
            'payment_method' => 'Card',
        ])->assertSessionHasNoErrors();

        $this->assertEquals(5.20, SaleItem::first()->unit_cost);

        // Changing the buy price later does not change old sales.
        $rice->update(['cost_price' => 9]);
        $this->assertEquals(5.20, SaleItem::first()->fresh()->unit_cost);

        $this->get('/reports')->assertOk()->assertInertia(fn ($page) => $page
            ->where('summary.profit', 1.6)      // 12.00 − 10.40
            ->where('topProducts.0.profit', 2.6) // 13.00 − 10.40 (before discount)
        );
    }
}
