<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use Database\Seeders\ProductSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProductBulkTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed(ProductSeeder::class); // 16 products
        $this->actingAs(User::create(['name' => 'Owner', 'username' => 'owner', 'password' => 'password', 'role' => 'owner']));
    }

    private function ids(string ...$names): array
    {
        return Product::whereIn('name', $names)->pluck('id')->all();
    }

    public function test_export_selected_or_all_matching(): void
    {
        $this->getJson('/products/export?'.http_build_query(['ids' => $this->ids('Chocolate Bar', 'Toothpaste')]))
            ->assertOk()
            ->assertJsonCount(2, 'products')
            ->assertJsonPath('products.0.name', 'Chocolate Bar')
            ->assertJsonStructure(['shop', 'generated', 'products' => [['name', 'category', 'barcode', 'cost_price', 'price', 'stock', 'expiry_date', 'is_active']]]);

        $this->getJson('/products/export?all=1')->assertJsonCount(16, 'products');
        $this->getJson('/products/export?all=1&search=snacks')->assertJsonCount(3, 'products');
    }

    public function test_bulk_hide_show_and_delete(): void
    {
        $ids = $this->ids('Chocolate Bar', 'Toothpaste');

        $this->post('/products/bulk', ['action' => 'hide', 'ids' => $ids])->assertSessionHasNoErrors();
        $this->assertSame(0, Product::whereIn('id', $ids)->where('is_active', true)->count());

        $this->post('/products/bulk', ['action' => 'show', 'ids' => $ids]);
        $this->assertSame(2, Product::whereIn('id', $ids)->where('is_active', true)->count());

        // Chocolate Bar has a sale → hidden, Toothpaste → deleted.
        $choc = Product::where('name', 'Chocolate Bar')->first();
        $this->post('/sales', ['items' => [['product_id' => $choc->id, 'quantity' => 1]], 'payment_method' => 'Card']);
        $this->post('/products/bulk', ['action' => 'delete', 'ids' => $ids])->assertSessionHas('success');

        $this->assertFalse($choc->fresh()->is_active);
        $this->assertNull(Product::where('name', 'Toothpaste')->first());
    }

    public function test_settings_choose_excel_columns(): void
    {
        $base = ['shop_name' => 'Shop', 'tax_rate' => 10, 'khr_rate' => 4100];

        // Default: every column.
        $this->getJson('/products/export?all=1')->assertJsonCount(14, 'columns');

        // Owner picks a few columns; "name" is always added and order stays standard.
        $this->post('/settings', [...$base, 'product_export_columns' => ['stock', 'barcode', 'price']])->assertSessionHasNoErrors();
        $this->getJson('/products/export?all=1')->assertJsonPath('columns', ['name', 'barcode', 'price', 'stock']);
        $this->get('/settings')->assertInertia(fn ($page) => $page
            ->where('settings.product_export_columns', ['name', 'barcode', 'price', 'stock'])
            ->has('exportColumnOptions', 14));

        // Unknown column names are refused.
        $this->post('/settings', [...$base, 'product_export_columns' => ['password']])->assertSessionHasErrors('product_export_columns.0');

        // Saving other settings without the field keeps the chosen columns.
        $this->post('/settings', $base)->assertSessionHasNoErrors();
        $this->getJson('/products/export?all=1')->assertJsonPath('columns', ['name', 'barcode', 'price', 'stock']);
    }

    public function test_staff_cannot_use_bulk_or_export(): void
    {
        $this->actingAs(User::create(['name' => 'S', 'username' => 'staff1', 'password' => 'secret123', 'role' => 'staff']));
        $this->getJson('/products/export?all=1')->assertForbidden();
        $this->post('/products/bulk', ['action' => 'delete', 'all' => 1])->assertForbidden();
        $this->assertSame(16, Product::count());
    }
}
