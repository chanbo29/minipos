<?php

return [

    /*
    |--------------------------------------------------------------------------
    | MiniPOS settings
    |--------------------------------------------------------------------------
    |
    | Shop details printed on the receipt, the VAT rate (percent) and the
    | USD → KHR exchange rate. Change them in your .env file.
    |
    */

    'shop_name' => env('POS_SHOP_NAME', 'MiniPOS Mart'),
    'shop_address' => env('POS_SHOP_ADDRESS', 'Phnom Penh, Cambodia'),
    'shop_phone' => env('POS_SHOP_PHONE', ''),
    'cashier' => env('POS_CASHIER', 'Cashier'),
    'tax_rate' => (float) env('POS_TAX_RATE', 10),
    'khr_rate' => (int) env('POS_KHR_RATE', 4100),
    'low_stock' => 10,

];
