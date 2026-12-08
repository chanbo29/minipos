<?php

namespace App\Http\Controllers;

use App\Models\Setting;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Owner only: shop details, receipt, VAT, exchange rate and KHQR image.
 */
class SettingController extends Controller
{
    public function edit(): Response
    {
        $s = Setting::allValues();

        return Inertia::render('Settings/Edit', [
            'settings' => [
                'shop_name' => $s['shop_name'],
                'shop_address' => $s['shop_address'],
                'shop_phone' => $s['shop_phone'],
                'receipt_footer' => $s['receipt_footer'],
                'receipt_show_khr' => $s['receipt_show_khr'] === '1',
                'tax_rate' => (float) $s['tax_rate'],
                'khr_rate' => (int) $s['khr_rate'],
                'khqr_image' => $s['khqr_image'] ? '/'.ltrim($s['khqr_image'], '/') : null,
                'product_export_columns' => Setting::productExportColumns(),
                'report_export_sheets' => Setting::reportExportSheets(),
                'report_export_columns' => Setting::reportExportColumns(),
            ],
            'reportSheetOptions' => $this->options(Setting::REPORT_EXPORT_SHEETS),
            'reportColumnOptions' => $this->options(Setting::REPORT_SALES_COLUMNS),
            'exportColumnOptions' => $this->options(Setting::PRODUCT_EXPORT_COLUMNS),
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'shop_name' => ['required', 'string', 'max:60'],
            'shop_address' => ['nullable', 'string', 'max:120'],
            'shop_phone' => ['nullable', 'string', 'max:40'],
            'receipt_footer' => ['nullable', 'string', 'max:120'],
            'receipt_show_khr' => ['boolean'],
            'tax_rate' => ['required', 'numeric', 'min:0', 'max:100'],
            'khr_rate' => ['required', 'integer', 'min:1', 'max:100000'],
            'khqr_image' => ['nullable', 'image', 'mimes:png,jpg,jpeg,webp', 'max:4096'],
            'remove_khqr' => ['boolean'],
            'product_export_columns' => ['nullable', 'array'],
            'product_export_columns.*' => ['string', Rule::in(array_keys(Setting::PRODUCT_EXPORT_COLUMNS))],
            'report_export_sheets' => ['nullable', 'array'],
            'report_export_sheets.*' => ['string', Rule::in(array_keys(Setting::REPORT_EXPORT_SHEETS))],
            'report_export_columns' => ['nullable', 'array'],
            'report_export_columns.*' => ['string', Rule::in(array_keys(Setting::REPORT_SALES_COLUMNS))],
        ]);

        $values = [
            'shop_name' => $data['shop_name'],
            'shop_address' => $data['shop_address'] ?? '',
            'shop_phone' => $data['shop_phone'] ?? '',
            'receipt_footer' => $data['receipt_footer'] ?? '',
            'receipt_show_khr' => $request->boolean('receipt_show_khr') ? '1' : '0',
            'tax_rate' => $data['tax_rate'],
            'khr_rate' => $data['khr_rate'],
        ];

        if ($request->has('report_export_sheets')) {
            $values['report_export_sheets'] = json_encode(array_values(array_unique($data['report_export_sheets'] ?? []) ?: ['summary']));
        }
        if ($request->has('report_export_columns')) {
            $values['report_export_columns'] = json_encode(array_values(array_unique(['invoice_no', ...($data['report_export_columns'] ?? [])])));
        }

        if ($request->has('product_export_columns')) {
            $values['product_export_columns'] = json_encode(array_values(array_unique([
                'name', ...($data['product_export_columns'] ?? []),
            ])));
        }

        $old = Setting::get('khqr_image');

        if ($request->hasFile('khqr_image')) {
            // Saved in public/uploads so it works without "php artisan storage:link".
            $file = $request->file('khqr_image');
            $name = 'khqr-'.now()->format('YmdHis').'.'.$file->extension();
            $file->move(public_path('uploads'), $name);
            $values['khqr_image'] = 'uploads/'.$name;
            $this->deleteUpload($old);
        } elseif ($request->boolean('remove_khqr')) {
            $values['khqr_image'] = null;
            $this->deleteUpload($old);
        }

        Setting::put($values);

        return back()->with('success', 'Settings saved.');
    }

    /** [key => label] → [{key, label}] for the checkboxes. */
    private function options(array $list): array
    {
        return collect($list)->map(fn ($label, $key) => ['key' => $key, 'label' => $label])->values()->all();
    }

    private function deleteUpload(?string $path): void
    {
        if ($path && str_starts_with($path, 'uploads/')) {
            File::delete(public_path($path));
        }
    }
}
