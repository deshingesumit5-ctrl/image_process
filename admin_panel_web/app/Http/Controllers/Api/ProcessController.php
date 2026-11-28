<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Background;
use App\Models\ProcessingLog;
use App\Models\ProductImage;
use App\Services\ImageProcessingService;
use Illuminate\Http\Request;

class ProcessController extends Controller
{
    public function recent(Request $request)
    {
        $logs = ProcessingLog::query()
            ->where('user_id', $request->user()->id)
            ->latest('processed_at')
            ->limit(10)
            ->get();

        return response()->json(['data' => $logs]);
    }

    public function destroyRecent(Request $request, ProcessingLog $processingLog)
    {
        if ((int) $processingLog->user_id !== (int) $request->user()->id) {
            return response()->json(['message' => 'Forbidden'], 403);
        }

        $processingLog->delete();

        return response()->json(['deleted' => true]);
    }

    public function store(Request $request, ImageProcessingService $processor)
    {
        $data = $request->validate([
            'background_id' => ['nullable', 'exists:backgrounds,id'],
            'background_ids' => ['nullable', 'array'],
            'background_ids.*' => ['nullable', 'exists:backgrounds,id'],
            'orientation' => ['nullable', 'in:horizontal,vertical'],
            'product_image_ids' => ['nullable'],
            'images' => ['nullable', 'array'],
            'images.*' => ['image', 'mimes:jpg,jpeg,png,webp', 'max:8192'],
            'apply_to_all' => ['nullable', 'boolean'],
            'is_cutout' => ['nullable', 'array'],
            'is_cutout.*' => ['nullable', 'boolean'],
        ]);

        $ids = $data['product_image_ids'] ?? [];
        if (is_string($ids)) {
            $ids = array_filter(explode(',', $ids));
        }

        $defaultBgId = $data['background_id'] ?? ($data['background_ids'][0] ?? null);
        abort_if(! $defaultBgId, 422, 'Choose a background.');
        $defaultBackground = Background::query()->findOrFail($defaultBgId);
        $bgIds = is_array($data['background_ids'] ?? null) ? $data['background_ids'] : [];
        $results = [];

        if (! empty($ids)) {
            $images = ProductImage::query()->with('product')->whereIn('id', $ids)->get();
            foreach ($images as $idx => $image) {
                $itemBg = ! empty($bgIds[$idx])
                    ? (Background::query()->find($bgIds[$idx]) ?? $defaultBackground)
                    : $defaultBackground;
                $processed = $processor->processProductImage(
                    $image,
                    $itemBg,
                    (bool) $image->product?->keep_original,
                    $request->user()->id,
                    'app'
                );
                $results[] = [
                    'id' => $processed->id,
                    'url' => url('api/media/'.$processed->displayPath()),
                    'background_id' => $itemBg->id,
                ];
            }
        }

        if ($request->hasFile('images')) {
            foreach ($request->file('images') as $i => $file) {
                $itemBg = ! empty($bgIds[$i])
                    ? (Background::query()->find($bgIds[$i]) ?? $defaultBackground)
                    : $defaultBackground;
                $saved = $processor->processUploadedFile(
                    $file,
                    $itemBg,
                    $data['orientation'] ?? $itemBg->orientation,
                    $request->user()->id,
                    'app',
                    (bool) ($data['is_cutout'][$i] ?? false)
                );
                $results[] = [
                    'url' => url('api/media/'.$saved['processed_path']),
                    'original_url' => url('api/media/'.$saved['original_path']),
                    'background_id' => $itemBg->id,
                ];
            }
        }

        return response()->json(['data' => $results]);
    }

    public function removeBackground(Request $request, ImageProcessingService $processor)
    {
        $request->validate([
            'images' => ['required', 'array', 'min:1'],
            'images.*' => ['image', 'mimes:jpg,jpeg,png,webp', 'max:8192'],
        ]);

        $results = [];
        foreach ($request->file('images') as $file) {
            $saved = $processor->cutoutUploadedFile($file);
            $results[] = [
                'url' => url('api/media/'.$saved['cutout_path']),
                'original_url' => url('api/media/'.$saved['original_path']),
            ];
        }

        return response()->json(['data' => $results]);
    }
}