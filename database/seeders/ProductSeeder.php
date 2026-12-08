<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Product;
use Illuminate\Database\Seeder;

class ProductSeeder extends Seeder
{
    public function run(): void
    {
        // Sample data: [name, barcode, sell price, stock, buy price].
        // Edit prices and stock from the Products page.
        $data = [
            'Drinks' => [
                ['Mineral Water 500ml', '8850001000011', 0.50, 120, 0.30],
                ['Iced Coffee Can', '8850001000028', 0.90, 64, 0.60],
                ['Green Tea 500ml', '8850001000035', 0.80, 48, 0.50],
                ['Orange Juice 1L', '8850001000042', 2.60, 6, 1.90],
                ['Fresh Milk 1L', '8850001000059', 2.20, 22, 1.70],
            ],
            'Food' => [
                ['Jasmine Rice 5kg', '8850002000010', 6.50, 15, 5.20],
                ['Instant Noodles', '8850002000027', 0.45, 200, 0.30],
                ['White Bread', '8850002000034', 1.30, 4, 0.90],
                ['Eggs (10 pack)', '8850002000041', 1.60, 30, 1.20],
                ['Cooking Oil 1L', '8850002000058', 2.40, 26, 1.90],
            ],
            'Snacks' => [
                ['Potato Chips', '8850003000019', 1.10, 55, 0.75],
                ['Chocolate Bar', '8850003000026', 1.00, 70, 0.65],
                ['Butter Biscuits', '8850003000033', 0.95, 40, 0.60],
            ],
            'Household' => [
                ['Dish Soap 500ml', '8850004000018', 1.75, 20, 1.20],
                ['Toothpaste', '8850004000025', 1.50, 34, 1.05],
                ['Shampoo 180ml', '8850004000032', 3.20, 8, 2.40],
            ],
        ];

        // Sample expiry dates, in days from today (others have none).
        $expiry = [
            'Fresh Milk 1L' => 5,
            'White Bread' => 2,
            'Eggs (10 pack)' => 12,
            'Orange Juice 1L' => 20,
            'Potato Chips' => 60,
            'Chocolate Bar' => 90,
            'Butter Biscuits' => 120,
        ];

        foreach ($data as $categoryName => $products) {
            $category = Category::firstOrCreate(['name' => $categoryName]);

            foreach ($products as [$name, $barcode, $price, $stock, $cost]) {
                Product::updateOrCreate(
                    ['barcode' => $barcode],
                    [
                        'category_id' => $category->id, 'name' => $name, 'cost_price' => $cost, 'price' => $price, 'stock' => $stock,
                        'expiry_date' => isset($expiry[$name]) ? now()->addDays($expiry[$name])->toDateString() : null,
                    ],
                );
            }
        }
    }
}
