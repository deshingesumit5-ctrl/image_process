<?php

namespace App\Http\Controllers;

use App\Models\Category;
use App\Models\Product;
use App\Models\ProductImage;
use App\Models\SubCategory;
use App\Services\ImageProcessingService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class ProductController extends Controller
{
    public function index(Request $request)
    {
        $q = $request->string('q')->toString();
        $categoryId = $request->input('category_id');
        $subCategoryId = $request->input('sub_category_id');
        $status = $request->input('status');
        $perPage = (int) $request->input('per_page', 10);
        if (!in_array($perPage, [10, 25, 50, 100])) {
            $perPage = 10;
        }

        $like = \App\Support\MediaStorage::likeOperator();
        $products = Product::query()
            ->with(['category', 'subCategory', 'images', 'sizes'])
            ->when($q, function ($query) use ($q, $like) {
                $query->where(function ($inner) use ($q, $like) {
                    $inner->where('name', $like, "%{$q}%")
                        ->orWhere('design_number', $like, "%{$q}%")
                        ->orWhere('barcode', $like, "%{$q}%")
                        ->orWhere('colour', $like, "%{$q}%")
                        ->when(Product::hasProductCodeColumn(), fn($c) => $c->orWhere('product_code', $like, "%{$q}%"));
                });
            })
            ->when($categoryId, fn($query) => $query->where('category_id', $categoryId))
            ->when($subCategoryId, fn($query) => $query->where('sub_category_id', $subCategoryId))
            ->when($status !== null && $status !== '', fn($query) => $query->where('status', (bool) $status))
            ->orderBy('display_order', 'asc')
            ->latest('id')
            ->paginate($perPage)
            ->withQueryString();

        $categories = Category::query()->orderBy('name')->get();
        $subCategories = SubCategory::query()->orderBy('name')->get();
        $nextProductCode = Product::generateUniqueProductCode();

        return view('products.index', compact(
            'products',
            'categories',
            'subCategories',
            'q',
            'categoryId',
            'subCategoryId',
            'status',
            'perPage',
            'nextProductCode'
        ));
    }

    public function create()
    {
        return view('products.form', [
            'product' => new Product([
                'status' => true,
                'orientation' => 'vertical',
                'keep_original' => false,
                'display_order' => 1,
                'product_code' => Product::generateUniqueProductCode(),
            ]),
            'categories' => Category::query()->where('status', true)->orderBy('name')->get(),
            'subCategories' => SubCategory::query()->where('status', true)->orderBy('name')->get(),
        ]);
    }

    public function store(Request $request, ImageProcessingService $processor)
    {
        $this->persist($request, new Product, $processor);

        return redirect()->route('products.index')->with('success', 'Product created successfully.');
    }

    public function edit(Product $product)
    {
        $product->load(['images', 'sizes']);

        return view('products.form', [
            'product' => $product,
            'categories' => Category::query()->orderBy('name')->get(),
            'subCategories' => SubCategory::query()->orderBy('name')->get(),
        ]);
    }

    public function update(Request $request, Product $product, ImageProcessingService $processor)
    {
        $this->persist($request, $product, $processor);

        return redirect()->route('products.index')->with('success', 'Product updated successfully.');
    }

    public function destroy(Product $product)
    {
        $product->delete();

        return redirect()->route('products.index')->with('success', 'Product deleted successfully.');
    }

    public function destroyImage(Request $request, Product $product, ProductImage $image)
    {
        abort_unless($image->product_id === $product->id, 404);
        \App\Support\MediaStorage::delete(array_filter([$image->original_path, $image->processed_path]));
        $image->delete();

        if ($request->expectsJson()) {
            return response()->json(['deleted' => true]);
        }

        return back()->with('success', 'Image deleted.');
    }

    public function replaceImage(Request $request, Product $product, ProductImage $image, ImageProcessingService $processor)
    {
        abort_unless($image->product_id === $product->id, 404);

        $request->validate([
            'image' => ['required', 'file', 'mimes:jpg,jpeg,png,webp,gif,bmp,avif,heic,heif,tif,tiff', 'max:20480'],
        ]);

        \App\Support\MediaStorage::delete(array_filter([$image->original_path, $image->processed_path]));

        $path = $processor->storeUpload($request->file('image'));
        $image->original_path = $path;
        $image->processed_path = $product->keep_original ? $path : null;
        $image->is_processed = false;
        $image->save();

        $url = \App\Support\MediaStorage::url($image->displayPath());

        if ($request->expectsJson()) {
            return response()->json([
                'id' => $image->id,
                'url' => $url,
                'message' => 'Image updated.',
            ]);
        }

        return back()->with('success', 'Image updated.');
    }

    private function persist(Request $request, Product $product, ImageProcessingService $processor): Product
    {
        $request->merge([
            'status' => $request->boolean('status'),
            'keep_original' => $request->boolean('keep_original'),
        ]);

        $data = $request->validate([
            'category_id' => ['required', 'exists:categories,id'],
            'sub_category_id' => ['required', 'exists:sub_categories,id'],
            'product_code' => ['nullable', 'string', 'max:80'],
            'name' => ['required', 'string', 'max:160'],
            'design_number' => ['nullable', 'string', 'max:80'],
            'colour' => ['nullable', 'string', 'max:255'],
            'colors' => ['nullable', 'array'],
            'colors.*' => ['nullable', 'string', 'max:80'],
            'barcode' => ['nullable', 'string', 'max:80'],
            'display_order' => ['nullable', 'integer', 'min:1'],
            'status' => ['nullable', 'boolean'],
            'keep_original' => ['nullable', 'boolean'],
            'orientation' => ['required', 'in:horizontal,vertical'],
            'sizes' => ['nullable', 'array'],
            'sizes.*.size' => ['nullable', 'string', 'max:20'],
            'sizes.*.rate' => ['nullable', 'numeric', 'min:0'],
            'images' => ['nullable', 'array'],
            'images.*' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp,gif,bmp,avif,heic,heif,tif,tiff', 'max:20480'],
        ]);

        $cleanColors = [];
        if (!empty($data['colors']) && is_array($data['colors'])) {
            foreach ($data['colors'] as $c) {
                $trimmed = trim((string) $c);
                if ($trimmed !== '') {
                    $cleanColors[] = $trimmed;
                }
            }
        }
        if (empty($cleanColors) && !empty($data['colour'])) {
            $cleanColors = array_filter(array_map('trim', preg_split('/[,|\/]+/', (string) $data['colour'])));
        }
        $colourValue = !empty($cleanColors)
            ? substr(implode(', ', array_values(array_unique($cleanColors))), 0, 120)
            : ($data['colour'] ?? null);

        $uniqueCode = Product::generateUniqueProductCode(
            $data['product_code'] ?? ($product->exists ? $product->resolvedProductCode() : null),
            $product->exists ? $product->id : null
        );

        return DB::transaction(function () use ($data, $request, $product, $processor, $colourValue, $uniqueCode) {
            $attrs = [
                'category_id' => $data['category_id'],
                'sub_category_id' => $data['sub_category_id'],
                'name' => $data['name'],
                'design_number' => !empty($data['design_number']) ? $data['design_number'] : $uniqueCode,
                'colour' => $colourValue,
                'barcode' => $data['barcode'] ?? null,
                'display_order' => $data['display_order'] ?? 1,
                'status' => $request->boolean('status'),
                'keep_original' => $request->boolean('keep_original'),
                'orientation' => $data['orientation'],
            ];
            if (Product::hasProductCodeColumn()) {
                $attrs['product_code'] = $uniqueCode;
            }

            $product->fill($attrs);
            $product->save();

            $product->sizes()->delete();
            foreach ($request->input('sizes', []) as $row) {
                if (empty($row['size'])) {
                    continue;
                }
                $product->sizes()->create([
                    'size' => $row['size'],
                    'rate' => $row['rate'] ?? 0,
                ]);
            }

            if ($request->hasFile('images')) {
                $uploadedFiles = $request->file('images');
                if (!is_array($uploadedFiles)) {
                    $uploadedFiles = [$uploadedFiles];
                }
                foreach ($uploadedFiles as $file) {
                    if (!$file) {
                        continue;
                    }
                    $path = $processor->storeUpload($file);
                    $product->images()->create([
                        'original_path' => $path,
                        'processed_path' => $product->keep_original ? $path : null,
                        'is_processed' => false,
                    ]);
                }
            }

            return $product;
        });
    }
}
