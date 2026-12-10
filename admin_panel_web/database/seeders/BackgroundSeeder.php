<?php

namespace Database\Seeders;

use App\Models\Background;
use App\Support\MediaStorage;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\Process\Process;

class BackgroundSeeder extends Seeder
{
    public function run(): void
    {
        $rows = [
            ['White Studio', 'White', 'backgrounds/white-vertical.png', 'vertical', 1200, 1600],
            ['Soft Studio', 'Studio', 'backgrounds/studio-vertical.png', 'vertical', 1200, 1600],
            ['Warm Wood', 'Wood', 'backgrounds/wood-vertical.png', 'vertical', 1200, 1600],
            ['Indigo Gradient', 'Gradient', 'backgrounds/gradient-vertical.png', 'vertical', 1200, 1600],
            ['Light Wall', 'Wall', 'backgrounds/wall-vertical.png', 'vertical', 1200, 1600],
            ['White Horizontal', 'White', 'backgrounds/white-horizontal.png', 'horizontal', 1600, 1200],
            ['Studio Horizontal', 'Studio', 'backgrounds/studio-horizontal.png', 'horizontal', 1600, 1200],
        ];

        $disk = MediaStorage::diskName();

        foreach ($rows as [$name, $type, $path, $orientation, $w, $h]) {
            $assetPath = database_path('seeders/assets/'.$path);
            $localPublicPath = storage_path('app/public/'.$path);

            if (! is_file($assetPath) && ! is_file($localPublicPath)) {
                $dir = storage_path('app/public/backgrounds');
                File::ensureDirectoryExists($dir);
                $script = dirname(base_path()).DIRECTORY_SEPARATOR.'processing_service'.DIRECTORY_SEPARATOR.'seed_backgrounds.py';
                if (is_file($script)) {
                    $process = new Process(['python', $script, $dir]);
                    $process->setTimeout(60);
                    $process->run();
                }
            }

            $source = is_file($assetPath) ? $assetPath : $localPublicPath;
            if (! is_file($source)) {
                continue;
            }

            try {
                if (! Storage::disk($disk)->exists($path)) {
                    Storage::disk($disk)->put($path, file_get_contents($source) ?: '');
                }
            } catch (\Throwable) {
                // Bundled seed assets remain readable via MediaStorage::get() fallback.
            }

            Background::query()->updateOrCreate(
                ['name' => $name, 'orientation' => $orientation],
                [
                    'category_type' => $type,
                    'image_path' => $path,
                    'width' => $w,
                    'height' => $h,
                    'status' => true,
                ]
            );
        }
    }
}
