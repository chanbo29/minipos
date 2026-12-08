<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Sale;
use App\Models\User;
use Database\Seeders\ProductSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Tests\TestCase;

class DiscountAndImageTest extends TestCase
{
    use RefreshDatabase;

    private Product $rice; // $6.50

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed(ProductSeeder::class);
        config(['pos.tax_rate' => 10]);
        $this->actingAs(User::create(['name' => 'Owner', 'username' => 'owner', 'password' => 'password', 'role' => 'owner']));
        $this->rice = Product::where('name', 'Jasmine Rice 5kg')->first();
    }

    private function sell(array $discount): \Illuminate\Testing\TestResponse
    {
        return $this->post('/sales', [
            'items' => [['product_id' => $this->rice->id, 'quantity' => 2]], // subtotal 13.00
            'payment_method' => 'Card',
            ...$discount,
        ]);
    }

    public function test_typed_percent_discount(): void
    {
        $this->sell(['discount_type' => 'percent', 'discount_value' => 7.5])->assertSessionHasNoErrors();
        $sale = Sale::first();
        $this->assertEquals(0.98, $sale->discount);       // 13.00 * 7.5% = 0.975 -> 0.98
        $this->assertEquals(1.20, $sale->tax);            // (13.00 - 0.98) * 10% = 1.202 -> 1.20
        $this->assertEquals(13.22, $sale->total);
        $this->assertEquals(7.5, $sale->discount_percent);
        $this->assertSame('percent', $sale->discount_type);
    }

    public function test_typed_amount_discount(): void
    {
        $this->sell(['discount_type' => 'amount', 'discount_value' => 2])->assertSessionHasNoErrors();
        $sale = Sale::first();
        $this->assertEquals(2.00, $sale->discount);
        $this->assertEquals(1.10, $sale->tax);            // (13 - 2) * 10%
        $this->assertEquals(12.10, $sale->total);
        $this->assertSame('amount', $sale->discount_type);
    }

    public function test_discount_cannot_be_too_big(): void
    {
        $this->sell(['discount_type' => 'amount', 'discount_value' => 20])->assertSessionHasErrors('discount_value');
        $this->sell(['discount_type' => 'percent', 'discount_value' => 150])->assertSessionHasErrors('discount_value');
        $this->assertSame(0, Sale::count());
    }

    public function test_product_image_upload_replace_and_remove(): void
    {
        $png = fn ($name) => UploadedFile::fake()->createWithContent($name, base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='));

        $this->post('/products', ['name' => 'Photo Test', 'category_id' => 1, 'cost_price' => 0.5, 'price' => 1, 'stock' => 3, 'image' => $png('a.png')])->assertSessionHasNoErrors();
        $product = Product::where('name', 'Photo Test')->first();
        $first = $product->image;
        $this->assertStringStartsWith('uploads/products/photo-test-', $first);
        $this->assertFileExists(public_path($first));

        // Edit without a new photo keeps it.
        $this->put("/products/{$product->id}", ['name' => 'Photo Test', 'category_id' => 1, 'cost_price' => 0.5, 'price' => 2, 'stock' => 3])->assertSessionHasNoErrors();
        $this->assertSame($first, $product->fresh()->image);

        // Remove it.
        $this->put("/products/{$product->id}", ['name' => 'Photo Test', 'category_id' => 1, 'cost_price' => 0.5, 'price' => 2, 'stock' => 3, 'remove_image' => 1])->assertSessionHasNoErrors();
        $this->assertNull($product->fresh()->image);
        $this->assertFileDoesNotExist(public_path($first));
    }
}
