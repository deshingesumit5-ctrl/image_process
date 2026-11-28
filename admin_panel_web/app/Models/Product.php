<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Schema;

class Product extends Model
{
    protected $fillable = [
        'category_id', 'sub_category_id', 'product_code', 'name', 'design_number',
        'colour', 'barcode',
        'display_order', 'status', 'keep_original', 'orientation',
    ];

    protected static ?bool $hasProductCodeCol = null;

    public static function hasProductCodeColumn(): bool
    {
        if (self::$hasProductCodeCol === null) {
            try {
                self::$hasProductCodeCol = Schema::hasColumn('products', 'product_code');
            } catch (\Throwable) {
                self::$hasProductCodeCol = false;
            }
        }

        return self::$hasProductCodeCol;
    }

    public static function generateUniqueProductCode(?string $preferred = null, ?int $ignoreId = null): string
    {
        $hasCol = self::hasProductCodeColumn();
        $candidate = trim((string) $preferred);

        if ($candidate !== '') {
            $exists = self::query()
                ->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))
                ->where(function ($q) use ($candidate, $hasCol) {
                    if ($hasCol) {
                        $q->where('product_code', $candidate);
                    } else {
                        $q->where('design_number', $candidate);
                    }
                })
                ->exists();
            if (! $exists) {
                return $candidate;
            }
        }

        $nextNum = ((int) self::query()->max('id')) + 1;
        while ($nextNum < 999999) {
            $code = 'PRD-' . str_pad((string) $nextNum, 4, '0', STR_PAD_LEFT);
            $taken = self::query()
                ->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))
                ->where(function ($q) use ($code, $hasCol) {
                    if ($hasCol) {
                        $q->where('product_code', $code);
                    }
                    $q->orWhere('design_number', $code)->orWhere('barcode', $code);
                })
                ->exists();
            if (! $taken) {
                return $code;
            }
            $nextNum++;
        }

        return 'PRD-' . strtoupper(substr(uniqid(), -6));
    }

    public function resolvedProductCode(): string
    {
        if (! empty($this->attributes['product_code'] ?? null)) {
            return (string) $this->attributes['product_code'];
        }

        return 'PRD-' . str_pad((string) ($this->id ?: 1), 4, '0', STR_PAD_LEFT);
    }

    public function colorsList(): array
    {
        $raw = (string) ($this->colour ?? '');
        if (trim($raw) === '') {
            return [];
        }

        return array_values(array_unique(array_filter(array_map('trim', preg_split('/[,|\/]+/', $raw)))));
    }

    protected function casts(): array
    {
        return [
            'status' => 'boolean',
            'keep_original' => 'boolean',
            'display_order' => 'integer',
        ];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function subCategory(): BelongsTo
    {
        return $this->belongsTo(SubCategory::class);
    }

    public function sizes(): HasMany
    {
        return $this->hasMany(ProductSize::class);
    }

    public function images(): HasMany
    {
        return $this->hasMany(ProductImage::class);
    }

    public function primaryImage(): ?ProductImage
    {
        return $this->images()->first();
    }
}
