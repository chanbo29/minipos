<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Schema;

/**
 * Key/value shop settings, edited by the owner on the Settings page.
 * Values not saved yet fall back to config/pos.php (.env).
 */
class Setting extends Model
{
    protected $fillable = ['key', 'value'];

    private static ?array $cache = null;

    /** Columns that can appear in the Products Excel file (in this order). */
    public const PRODUCT_EXPORT_COLUMNS = [
        'no' => 'No',
        'name' => 'Product',
        'category' => 'Category',
        'barcode' => 'Barcode',
        'cost_price' => 'Buy price',
        'price' => 'Sell price',
        'profit' => 'Profit',
        'margin' => 'Margin (%)',
        'stock' => 'Stock',
        'value_buy' => 'Stock value at buy price',
        'value_sell' => 'Stock value at sell price',
        'expiry_date' => 'Expiry date',
        'expiry_status' => 'Expiry status',
        'status' => 'Status (Active / Hidden)',
    ];

    /** Sheets in the Reports Excel file. */
    public const REPORT_EXPORT_SHEETS = [
        'summary' => 'Summary',
        'by_day' => 'Revenue by day',
        'top_products' => 'Top products',
        'sales' => 'All sales',
    ];

    /** Columns of the "All sales" sheet in the Reports Excel file. */
    public const REPORT_SALES_COLUMNS = [
        'invoice_no' => 'Invoice',
        'date' => 'Date & time',
        'cashier' => 'Cashier',
        'items' => 'Items',
        'payment_method' => 'Payment method',
        'cash_currency' => 'Cash currency (USD / KHR)',
        'subtotal' => 'Subtotal',
        'discount' => 'Discount',
        'tax' => 'VAT',
        'total' => 'Total (USD)',
        'total_khr' => 'Total (riel)',
        'profit' => 'Profit',
    ];

    public static function defaults(): array
    {
        return [
            'shop_name' => config('pos.shop_name'),
            'shop_address' => config('pos.shop_address'),
            'shop_phone' => config('pos.shop_phone'),
            'receipt_footer' => 'Thank you · Please come again',
            'receipt_show_khr' => '1',
            'tax_rate' => (string) config('pos.tax_rate'),
            'khr_rate' => (string) config('pos.khr_rate'),
            'khqr_image' => null,
            'product_export_columns' => json_encode(array_keys(self::PRODUCT_EXPORT_COLUMNS)),
            'report_export_sheets' => json_encode(array_keys(self::REPORT_EXPORT_SHEETS)),
            'report_export_columns' => json_encode(array_values(array_diff(array_keys(self::REPORT_SALES_COLUMNS), ['cash_currency']))),
        ];
    }

    /** All settings as key => value. */
    public static function allValues(): array
    {
        if (self::$cache === null) {
            $saved = Schema::hasTable('settings')
                ? static::query()->pluck('value', 'key')->all()
                : [];
            self::$cache = array_merge(self::defaults(), $saved);
        }

        return self::$cache;
    }

    public static function get(string $key, mixed $default = null): mixed
    {
        return self::allValues()[$key] ?? $default;
    }

    /** Save several settings at once. */
    public static function put(array $values): void
    {
        foreach ($values as $key => $value) {
            static::updateOrCreate(['key' => $key], ['value' => $value === null ? null : (string) $value]);
        }
        self::$cache = null;
    }

    /** Chosen Products Excel columns, in the standard order. "Product" is always included. */
    public static function productExportColumns(): array
    {
        return self::chosen('product_export_columns', self::PRODUCT_EXPORT_COLUMNS, ['name']);
    }

    /** Chosen Reports Excel sheets (at least the Summary when nothing is saved). */
    public static function reportExportSheets(): array
    {
        return self::chosen('report_export_sheets', self::REPORT_EXPORT_SHEETS, []) ?: ['summary'];
    }

    /** Chosen columns of the "All sales" sheet. "Invoice" is always included. */
    public static function reportExportColumns(): array
    {
        return self::chosen('report_export_columns', self::REPORT_SALES_COLUMNS, ['invoice_no']);
    }

    /** Saved JSON list → valid keys in the standard order, plus the keys that are always included. */
    private static function chosen(string $setting, array $options, array $always): array
    {
        $saved = json_decode((string) self::get($setting), true);
        $saved = is_array($saved) ? $saved : array_keys($options);

        return array_values(array_filter(
            array_keys($options),
            fn ($key) => in_array($key, $always, true) || in_array($key, $saved, true),
        ));
    }

    /** Forget the values loaded for this request. */
    public static function flushCache(): void
    {
        self::$cache = null;
    }

    public static function taxRate(): float
    {
        return (float) self::get('tax_rate', 10);
    }

    public static function khrRate(): int
    {
        return (int) self::get('khr_rate', 4100);
    }
}
