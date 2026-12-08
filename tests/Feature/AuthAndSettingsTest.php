<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\Setting;
use App\Models\User;
use Database\Seeders\ProductSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

class AuthAndSettingsTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed(ProductSeeder::class);
        $this->owner = User::create(['name' => 'Owner', 'username' => 'owner', 'password' => 'password', 'role' => 'owner']);
    }

    private function makeUser(string $role, bool $active = true): User
    {
        return User::create(['name' => ucfirst($role), 'username' => $role.'1', 'password' => 'secret123', 'role' => $role, 'is_active' => $active]);
    }

    public function test_guests_are_sent_to_login(): void
    {
        $this->get('/')->assertRedirect('/login');
        $this->get('/login')->assertOk();
    }

    public function test_login_and_logout(): void
    {
        $this->post('/login', ['username' => 'owner', 'password' => 'wrong'])->assertSessionHasErrors('username');
        $this->assertGuest();

        $this->post('/login', ['username' => 'owner', 'password' => 'password'])->assertRedirect('/');
        $this->assertAuthenticatedAs($this->owner);

        $this->post('/logout')->assertRedirect('/login');
        $this->assertGuest();
    }

    public function test_disabled_account_cannot_log_in(): void
    {
        $this->makeUser('staff', active: false);
        $this->post('/login', ['username' => 'staff1', 'password' => 'secret123'])->assertSessionHasErrors('username');
        $this->assertGuest();
    }

    public function test_role_permissions(): void
    {
        $staff = $this->makeUser('staff');
        $this->actingAs($staff);
        $this->get('/')->assertOk();
        $this->get('/sales')->assertOk();
        $this->get('/products')->assertForbidden();
        $this->get('/reports')->assertForbidden();
        $this->get('/users')->assertForbidden();
        $this->get('/settings')->assertForbidden();

        $manager = User::create(['name' => 'M', 'username' => 'manager1', 'password' => 'secret123', 'role' => 'manager']);
        $this->actingAs($manager);
        $this->get('/products')->assertOk();
        $this->get('/reports')->assertOk();
        $this->get('/users')->assertForbidden();
        $this->get('/settings')->assertForbidden();
    }

    public function test_owner_creates_manager_and_staff_accounts(): void
    {
        $this->actingAs($this->owner);

        $this->post('/users', ['name' => 'Sokha', 'username' => 'sokha', 'role' => 'staff', 'password' => 'secret123'])->assertSessionHasNoErrors();
        $this->post('/users', ['name' => 'Dara', 'username' => 'dara', 'role' => 'manager', 'password' => 'secret123'])->assertSessionHasNoErrors();
        $this->post('/users', ['name' => 'Bad', 'username' => 'bad', 'role' => 'owner', 'password' => 'secret123'])->assertSessionHasErrors('role');
        $this->post('/users', ['name' => 'Dup', 'username' => 'sokha', 'role' => 'staff', 'password' => 'secret123'])->assertSessionHasErrors('username');

        $this->assertSame('staff', User::where('username', 'sokha')->value('role'));
        $this->assertSame('manager', User::where('username', 'dara')->value('role'));

        // The new account can log in.
        $this->post('/logout');
        $this->post('/login', ['username' => 'sokha', 'password' => 'secret123'])->assertRedirect('/');
    }

    public function test_owner_cannot_be_deleted_or_demoted(): void
    {
        $this->actingAs($this->owner);
        $this->delete('/users/'.$this->owner->id);
        $this->put('/users/'.$this->owner->id, ['name' => 'Owner', 'username' => 'owner', 'role' => 'staff', 'is_active' => false]);
        $this->owner->refresh();
        $this->assertSame('owner', $this->owner->role);
        $this->assertTrue($this->owner->is_active);
    }

    public function test_settings_change_tax_and_receipt(): void
    {
        $this->actingAs($this->owner);
        $this->post('/settings', [
            'shop_name' => 'Chheng Mart',
            'shop_address' => 'Phnom Penh',
            'shop_phone' => '012 345 678',
            'receipt_footer' => 'See you again',
            'receipt_show_khr' => '0',
            'tax_rate' => 0,
            'khr_rate' => 4000,
        ])->assertSessionHasNoErrors();

        $this->assertSame('Chheng Mart', Setting::get('shop_name'));
        $this->assertSame(0.0, Setting::taxRate());

        // A sale now uses 0% VAT and 4000 riel.
        $rice = Product::where('name', 'Jasmine Rice 5kg')->first();
        $this->post('/sales', [
            'items' => [['product_id' => $rice->id, 'quantity' => 1]],
            'discount_percent' => 0,
            'payment_method' => 'KHQR',
        ])->assertSessionHasNoErrors();
        $sale = \App\Models\Sale::first();
        $this->assertEquals(6.50, $sale->total);
        $this->assertSame(26000, $sale->total_khr);
        $this->assertSame($this->owner->id, $sale->user_id);
    }

    public function test_khqr_image_upload_and_remove(): void
    {
        $this->actingAs($this->owner);
        $base = ['shop_name' => 'Shop', 'tax_rate' => 10, 'khr_rate' => 4100];

        $this->post('/settings', [...$base, 'khqr_image' => UploadedFile::fake()->createWithContent('qr.png', base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='))])
            ->assertSessionHasNoErrors();

        $path = Setting::get('khqr_image');
        $this->assertStringStartsWith('uploads/khqr-', $path);
        $this->assertFileExists(public_path($path));

        $this->post('/settings', [...$base, 'remove_khqr' => true])->assertSessionHasNoErrors();
        $this->assertNull(Setting::get('khqr_image'));
        $this->assertFileDoesNotExist(public_path($path));
    }

    public function test_product_with_new_category(): void
    {
        $this->actingAs($this->owner);
        $this->post('/products', ['name' => 'Ice Cream', 'new_category' => 'Frozen Food', 'cost_price' => 0.5, 'price' => 1.5, 'stock' => 10])->assertSessionHasNoErrors();
        $this->post('/products', ['name' => 'Frozen Dumplings', 'new_category' => 'frozen food', 'cost_price' => 0.5, 'price' => 3, 'stock' => 5])->assertSessionHasNoErrors();

        $this->assertSame(1, Category::where('name', 'Frozen Food')->count());
        $this->assertSame(2, Category::where('name', 'Frozen Food')->first()->products()->count());

        $this->post('/products', ['name' => 'No category', 'cost_price' => 0.5, 'price' => 1, 'stock' => 1])->assertSessionHasErrors('category_id');
    }
}
