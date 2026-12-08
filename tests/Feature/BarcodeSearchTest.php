<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use Database\Seeders\ProductSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class BarcodeSearchTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed(ProductSeeder::class);
        $this->actingAs(User::create(['name' => 'Owner', 'username' => 'owner', 'password' => 'password', 'role' => 'owner']));
    }

    private function sell(string $name): void
    {
        $product = Product::where('name', $name)->first();
        $this->post('/sales', ['items' => [['product_id' => $product->id, 'quantity' => 1]], 'payment_method' => 'Card'])->assertSessionHasNoErrors();
    }

    public function test_sales_history_can_be_searched_by_barcode_and_product(): void
    {
        $this->sell('Chocolate Bar');   // INV-000001, barcode 8850003000026
        $this->sell('Jasmine Rice 5kg'); // INV-000002

        $this->get('/sales?search=8850003000026')->assertInertia(fn ($page) => $page
            ->where('sales.total', 1)
            ->where('sales.data.0.invoice_no', 'INV-000001'));

        $this->get('/sales?search=rice')->assertInertia(fn ($page) => $page
            ->where('sales.total', 1)
            ->where('sales.data.0.invoice_no', 'INV-000002'));

        $this->get('/sales?search=INV-00000')->assertInertia(fn ($page) => $page->where('sales.total', 2));
    }

    public function test_pos_gets_barcodes(): void
    {
        $this->get('/')->assertInertia(fn ($page) => $page->where('products.0.barcode', fn ($b) => ! empty($b)));
    }
}
