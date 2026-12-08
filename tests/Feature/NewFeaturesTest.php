<?php

namespace Tests\Feature;

use App\Models\HeldSale;
use App\Models\Product;
use App\Models\Sale;
use App\Models\User;
use Database\Seeders\ProductSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class NewFeaturesTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed(ProductSeeder::class);
        $this->owner = User::create(['name' => 'Owner', 'username' => 'owner', 'password' => 'password', 'role' => 'owner']);
        $this->actingAs($this->owner);
    }

    private function product(string $name): Product
    {
        return Product::where('name', $name)->first();
    }

    // ---------- Expiry dates ----------

    public function test_expired_product_cannot_be_sold(): void
    {
        $milk = $this->product('Fresh Milk 1L');
        $milk->update(['expiry_date' => now()->subDay()->toDateString()]);

        $this->post('/sales', ['items' => [['product_id' => $milk->id, 'quantity' => 1]], 'payment_method' => 'Card'])
            ->assertSessionHasErrors('items');
        $this->assertSame(0, Sale::count());
    }

    public function test_product_form_saves_expiry_and_reports_list_it(): void
    {
        $this->post('/products', [
            'name' => 'Yogurt', 'category_id' => 1, 'cost_price' => 0.5, 'price' => 0.9, 'stock' => 10,
            'expiry_date' => now()->addDays(3)->toDateString(),
        ])->assertSessionHasNoErrors();

        $this->assertSame(3, $this->product('Yogurt')->daysToExpiry());

        $this->get('/reports')->assertInertia(fn ($page) => $page
            ->where('expiring', fn ($list) => collect($list)->contains(fn ($p) => $p['name'] === 'Yogurt' && $p['days'] === 3)));
    }

    // ---------- Reports: period + export ----------

    public function test_report_periods_and_export_data(): void
    {
        $rice = $this->product('Jasmine Rice 5kg');
        $this->post('/sales', ['items' => [['product_id' => $rice->id, 'quantity' => 1]], 'payment_method' => 'Card']);
        // An older sale, 20 days ago.
        $this->post('/sales', ['items' => [['product_id' => $rice->id, 'quantity' => 1]], 'payment_method' => 'Card']);
        Sale::latest('id')->first()->forceFill(['created_at' => now()->subDays(20)])->save();

        $this->get('/reports?period=today')->assertInertia(fn ($page) => $page->where('summary.orders', 1)->where('period', 'today'));
        $this->get('/reports?period=custom&from='.now()->subDays(30)->toDateString().'&to='.now()->toDateString())
            ->assertInertia(fn ($page) => $page->where('summary.orders', 2));

        $this->getJson('/reports/export?period=custom&from='.now()->subDays(30)->toDateString().'&to='.now()->toDateString())
            ->assertOk()
            ->assertJsonCount(2, 'sales')
            ->assertJsonPath('summary.orders', 2)
            ->assertJsonStructure(['shop', 'label', 'summary', 'chart', 'topProducts', 'payments', 'sales']);
    }

    public function test_staff_cannot_export_reports(): void
    {
        $this->actingAs(User::create(['name' => 'S', 'username' => 'staff1', 'password' => 'secret123', 'role' => 'staff']));
        $this->getJson('/reports/export')->assertForbidden();
        $this->get('/display')->assertOk(); // but staff can open the customer display
    }

    // ---------- Hold & resume ----------

    public function test_hold_and_resume_sale(): void
    {
        $choc = $this->product('Chocolate Bar');
        $this->post('/held-sales', [
            'note' => 'Red shirt',
            'items' => [['product_id' => $choc->id, 'quantity' => 2]],
            'discount_type' => 'percent',
            'discount_value' => 5,
        ])->assertSessionHasNoErrors();

        $held = HeldSale::first();
        $this->assertSame('Red shirt', $held->note);
        $this->assertSame([['product_id' => $choc->id, 'quantity' => 2]], $held->items);

        $this->get('/')->assertInertia(fn ($page) => $page->has('held', 1)->where('held.0.note', 'Red shirt'));

        // Resume removes it from the list.
        $this->delete("/held-sales/{$held->id}");
        $this->assertSame(0, HeldSale::count());

        $this->post('/held-sales', ['items' => []])->assertSessionHasErrors('items');
    }
}
