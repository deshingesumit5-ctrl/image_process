<?php

namespace App\Support;

use Illuminate\Http\Response;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class MediaStorage
{
    /**
     * Resolve the active disk for persistent user/admin uploads.
     * Uses S3 in production/Antideploy and preserves the faked 'public' disk in unit tests.
     */
    public static function diskName(): string
    {
        $configured = (string) config('filesystems.default', 'local');

        if (app()->runningUnitTests() && $configured !== 's3') {
            return 'public';
        }

        $s3 = config('filesystems.disks.s3', []);
        if ($configured === 's3' || (! empty($s3['bucket']) && ! empty($s3['key']) && ! empty($s3['endpoint']))) {
            return 's3';
        }

        return 'public';
    }

    public static function isS3(): bool
    {
        return self::diskName() === 's3';
    }

    public static function put(string $path, string $contents): void
    {
        $path = ltrim($path, '/');
        Storage::disk(self::diskName())->put($path, $contents);
    }

    public static function storeUploaded(UploadedFile $file, string $directory, ?string $name = null): string
    {
        $ext = $file->getClientOriginalExtension() ?: $file->guessExtension() ?: 'png';
        $filename = $name ?: (Str::uuid().'.'.$ext);
        $directory = trim($directory, '/');

        return Storage::disk(self::diskName())->putFileAs($directory, $file, $filename);
    }

    public static function exists(string $path): bool
    {
        $path = ltrim($path, '/');
        if ($path === '' || str_contains($path, '..')) {
            return false;
        }

        $disk = self::diskName();
        if (Storage::disk($disk)->exists($path)) {
            return true;
        }

        if ($disk !== 'public' && Storage::disk('public')->exists($path)) {
            return true;
        }

        return is_file(database_path('seeders/assets/'.$path));
    }

    public static function get(string $path): ?string
    {
        $path = ltrim($path, '/');
        if ($path === '' || str_contains($path, '..')) {
            return null;
        }

        $disk = self::diskName();
        if (Storage::disk($disk)->exists($path)) {
            return Storage::disk($disk)->get($path);
        }

        if ($disk !== 'public' && Storage::disk('public')->exists($path)) {
            return Storage::disk('public')->get($path);
        }

        $seedAsset = database_path('seeders/assets/'.$path);
        if (is_file($seedAsset)) {
            $bytes = file_get_contents($seedAsset);
            if ($bytes !== false) {
                return $bytes;
            }
        }

        return null;
    }

    public static function delete(string|array|null $paths): void
    {
        $list = array_values(array_filter(array_map(
            static fn ($p) => ltrim((string) $p, '/'),
            is_array($paths) ? $paths : [$paths]
        )));

        if (empty($list)) {
            return;
        }

        $disk = self::diskName();
        Storage::disk($disk)->delete($list);

        if ($disk !== 'public') {
            Storage::disk('public')->delete($list);
        }
    }

    public static function url(?string $path): ?string
    {
        $trimmed = trim((string) $path);
        if ($trimmed === '') {
            return null;
        }

        if (preg_match('/^https?:\/\//i', $trimmed)) {
            return $trimmed;
        }

        return url('api/media/'.ltrim($trimmed, '/'));
    }

    public static function mimeType(string $path, string $bytes = ''): string
    {
        $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
        $byExt = match ($ext) {
            'png' => 'image/png',
            'jpg', 'jpeg' => 'image/jpeg',
            'webp' => 'image/webp',
            'gif' => 'image/gif',
            'bmp' => 'image/bmp',
            'svg' => 'image/svg+xml',
            'avif' => 'image/avif',
            'heic' => 'image/heic',
            'heif' => 'image/heif',
            'tif', 'tiff' => 'image/tiff',
            default => null,
        };

        if ($byExt !== null) {
            return $byExt;
        }

        if ($bytes !== '' && class_exists(\finfo::class)) {
            $finfo = new \finfo(FILEINFO_MIME_TYPE);
            $detected = $finfo->buffer($bytes);
            if (is_string($detected) && $detected !== '') {
                return $detected;
            }
        }

        return 'application/octet-stream';
    }

    public static function response(string $path): Response
    {
        $clean = ltrim($path, '/');
        abort_if($clean === '' || str_contains($clean, '..'), 404);

        $bytes = self::get($clean);
        abort_if($bytes === null, 404);

        return response($bytes, 200, [
            'Content-Type' => self::mimeType($clean, $bytes),
            'Cache-Control' => 'public, max-age=86400',
            'Access-Control-Allow-Origin' => '*',
        ]);
    }

    public static function likeOperator(): string
    {
        return DB::connection()->getDriverName() === 'pgsql' ? 'ilike' : 'like';
    }
}
