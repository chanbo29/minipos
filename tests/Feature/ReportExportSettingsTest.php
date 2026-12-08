<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use Database\Seeders\ProductSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ReportExportSettingsTest extends TestCase
{
    use RefreshDatabase;

    private array $base = ['shop_name' => 'Shop', 'tax_rate' => 10, 'khr_rate' => 4100];

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed(ProductSeeder::class);
        $this->actingAs(User::create(['name' => 'Owner', 'username' => 'owner', 'password' => 'password', 'role' => 'owner']));
    }

    public function test_report_export_has_profit_riel_and_default_choices(): void
    {
        $rice = Product::where('name', 'Jasmine Rice 5kg')->first(); // buy 5.20, sell 6.50
        $this->post('/sales', [
            'items' => [['product_id' => $rice->id, 'quantity' => 2]],   // subtotal 13.00, cost 10.40
            'discount_type' => 'amount',
            'discount_value' => 1,                                       // net 12.00 → profit 1.60
            'payment_method' => 'Cash',
            'cash_currency' => 'USD',
            'cash_received' => 20,
        ])->assertSessionHasNoErrors();

        $this->getJson('/reports/export?period=today')
            ->assertOk()
            ->assertJsonPath('sheets', ['summary', 'by_day', 'top_products', 'sales'])
            ->assertJsonPath('columns', ['invoice_no', 'date', 'cashier', 'items', 'payment_method', 'subtotal', 'discount', 'tax', 'total', 'total_khr', 'profit'])
            ->assertJsonPath('sales.0.profit', 1.6)
            ->assertJsonPath('sales.0.cash_currency', 'USD')
            ->assertJsonStructure(['sales' => [['total_khr']]]);
    }

    public function test_owner_chooses_report_sheets_and_columns_separately_from_products(): void
    {
        $this->post('/settings', [...$this->base,
            'report_export_sheets' => ['sales', 'summary'],
            'report_export_columns' => ['total', 'date'],
        ])->assertSessionHasNoErrors();

        // Standard order, "Invoice" always added.
        $this->getJson('/reports/export?period=today')
            ->assertJsonPath('sheets', ['summary', 'sales'])
            ->assertJsonPath('columns', ['invoice_no', 'date', 'total']);

        // Products columns are untouched.
        $this->getJson('/products/export?all=1')->assertJsonCount(14, 'columns');

        $this->get('/settings')->assertInertia(fn ($page) => $page
            ->where('settings.report_export_sheets', ['summary', 'sales'])
            ->where('settings.report_export_columns', ['invoice_no', 'date', 'total'])
            ->has('reportSheetOptions', 4)
            ->has('reportColumnOptions', 12));

        // Unknown names are refused; saving without the fields keeps the choice.
        $this->post('/settings', [...$this->base, 'report_export_sheets' => ['users']])->assertSessionHasErrors('report_export_sheets.0');
        $this->post('/settings', [...$this->base, 'report_export_columns' => ['password']])->assertSessionHasErrors('report_export_columns.0');
        $this->post('/settings', $this->base)->assertSessionHasNoErrors();
        $this->getJson('/reports/export?period=today')->assertJsonPath('sheets', ['summary', 'sales']);
    }
}
