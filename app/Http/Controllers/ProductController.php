<?php

namespace App\Http\Controllers;

use App\Models\Category;
use App\Models\Product;
use App\Models\Setting;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class ProductController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $category = $request->query('category');

        $products = $this->filtered($search, $category)
            ->paginate(15)
            ->withQueryString()
            ->through(fn (Product $p) => [
                'id' => $p->id,
                'name' => $p->name,
                'barcode' => $p->barcode,
                'cost_price' => $p->cost_price,
                'price' => $p->price,
                'stock' => $p->stock,
                'is_active' => $p->is_active,
                'image' => $p->imageUrl(),
                'expiry_date' => $p->expiry_date?->format('Y-m-d'),
                'expiry_days' => $p->daysToExpiry(),
                'category_id' => $p->category_id,
                'category' => $p->category?->name,
            ]);

        return Inertia::render('Products/Index', [
            'products' => $products,
            'categories' => Category::orderBy('name')->get(['id', 'name']),
            'filters' => ['search' => $search, 'category' => $category],
        ]);
    }

    /**
     * Products for the Excel file: the selected ids, or every product matching the search.
     */
    public function export(Request $request): JsonResponse
    {
        $products = $this->selection($request)->with('category:id,name')->orderBy('name')->get()
            ->map(fn (Product $p) => [
                'name' => $p->name,
                'category' => $p->category?->name,
                'barcode' => $p->barcode,
                'cost_price' => $p->cost_price,
                'price' => $p->price,
                'stock' => $p->stock,
                'expiry_date' => $p->expiry_date?->format('d/m/Y'),
                'expiry_days' => $p->daysToExpiry(),
                'is_active' => $p->is_active,
            ]);

        return response()->json([
            'shop' => Setting::get('shop_name'),
            'generated' => now()->format('d/m/Y H:i'),
            'generated_by' => $request->user()->name,
            'columns' => Setting::productExportColumns(), // chosen in Settings → Excel export
            'products' => $products,
        ]);
    }

    /**
     * Do one action on many products at once: hide, show or delete.
     */
    public function bulk(Request $request): RedirectResponse
    {
        $request->validate(['action' => ['required', 'in:hide,show,delete']]);
        $products = $this->selection($request)->get();
        $action = $request->input('action');

        if ($action === 'delete') {
            $deleted = 0;
            $hidden = 0;
            foreach ($products as $product) {
                if ($product->saleItems()->exists()) {
                    $product->update(['is_active' => false]); // keep sales history correct
                    $hidden++;
                } else {
                    $this->deleteImage($product->image);
                    $product->delete();
                    $deleted++;
                }
            }
            $msg = "{$deleted} deleted".($hidden ? ", {$hidden} hidden (they have sales history)" : '').'.';

            return back()->with('success', $msg);
        }

        Product::whereIn('id', $products->pluck('id'))->update(['is_active' => $action === 'show']);

        return back()->with('success', $products->count().' '.($products->count() === 1 ? 'product' : 'products').' '.($action === 'show' ? 'shown on' : 'hidden from').' the POS.');
    }

    /** Selected ids, or (all = 1) every product matching search + category. */
    private function selection(Request $request): Builder
    {
        $request->validate([
            'ids' => ['array', 'max:5000'],
            'ids.*' => ['integer'],
            'all' => ['boolean'],
            'search' => ['nullable', 'string', 'max:100'],
            'category' => ['nullable', 'integer'],
        ]);

        if ($request->boolean('all')) {
            return $this->filtered(trim((string) $request->input('search', '')), $request->input('category'));
        }

        return Product::query()->whereIn('id', $request->input('ids', []));
    }

    /** Search by name, barcode or category name, and filter by category. */
    private function filtered(string $search, $category): Builder
    {
        return Product::with('category:id,name')
            ->when($search !== '', fn ($q) => $q->where(fn ($w) => $w
                ->where('name', 'like', "%{$search}%")
                ->orWhere('barcode', 'like', "%{$search}%")
                ->orWhereHas('category', fn ($c) => $c->where('name', 'like', "%{$search}%"))))
            ->when($category, fn ($q) => $q->where('category_id', $category))
            ->orderBy('name');
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $this->validated($request);
        $data['image'] = $this->saveImage($request, null, $data['name']);
        Product::create($data);

        return back()->with('success', 'Product added.');
    }

    public function update(Request $request, Product $product): RedirectResponse
    {
        $data = $this->validated($request, $product);
        $data['image'] = $this->saveImage($request, $product->image, $data['name']);
        $product->update($data);

        return back()->with('success', 'Product updated.');
    }

    public function destroy(Product $product): RedirectResponse
    {
        // Products that were already sold are hidden instead of deleted,
        // so old receipts and reports stay correct.
        if ($product->saleItems()->exists()) {
            $product->update(['is_active' => false]);

            return back()->with('success', 'Product has sales history, so it was hidden from the POS instead of deleted.');
        }

        $this->deleteImage($product->image);
        $product->delete();

        return back()->with('success', 'Product deleted.');
    }

    /**
     * New photo uploaded → save it in public/uploads/products and delete the old one.
     * "Remove image" ticked → delete the old one. Otherwise keep the current photo.
     */
    private function saveImage(Request $request, ?string $current, string $name): ?string
    {
        if ($request->hasFile('image')) {
            $file = $request->file('image');
            $fileName = Str::slug($name ?: 'product').'-'.now()->format('YmdHis').'.'.$file->extension();
            $file->move(public_path('uploads/products'), $fileName);
            $this->deleteImage($current);

            return 'uploads/products/'.$fileName;
        }

        if ($request->boolean('remove_image')) {
            $this->deleteImage($current);

            return null;
        }

        return $current;
    }

    private function deleteImage(?string $path): void
    {
        if ($path && str_starts_with($path, 'uploads/products/')) {
            File::delete(public_path($path));
        }
    }

    private function validated(Request $request, ?Product $product = null): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'new_category' => ['nullable', 'string', 'max:60'],
            'category_id' => ['nullable', 'required_without:new_category', 'integer', 'exists:categories,id'],
            'barcode' => ['nullable', 'string', 'max:50', Rule::unique('products', 'barcode')->ignore($product?->id)],
            'cost_price' => ['required', 'numeric', 'min:0', 'max:99999'], // buy price
            'price' => ['required', 'numeric', 'min:0', 'max:99999'],      // sell price
            'stock' => ['required', 'integer', 'min:0', 'max:999999'],
            'expiry_date' => ['nullable', 'date'],
            'is_active' => ['boolean'],
            'image' => ['nullable', 'image', 'mimes:png,jpg,jpeg,webp', 'max:4096'],
            'remove_image' => ['boolean'],
        ]);
        unset($data['image'], $data['remove_image']); // handled by saveImage()

        // "+ New category" in the form: create it (or reuse one with the same name).
        $newCategory = trim((string) ($data['new_category'] ?? ''));
        if ($newCategory !== '') {
            $existing = Category::whereRaw('LOWER(name) = ?', [mb_strtolower($newCategory)])->first();
            $data['category_id'] = ($existing ?? Category::create(['name' => $newCategory]))->id;
        }
        unset($data['new_category']);

        $data['barcode'] = ($data['barcode'] ?? '') !== '' ? $data['barcode'] : null;
        $data['is_active'] = $data['is_active'] ?? true;

        return $data;
    }
}
