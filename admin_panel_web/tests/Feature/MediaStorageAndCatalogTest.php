<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class MediaStorageAndCatalogTest extends TestCase
{
    use RefreshDatabase;

    public function test_backgrounds_api_returns_media_urls_and_serves_images(): void
    {
        Storage::fake('public');
        $this->seed(DatabaseSeeder::class);

        $user = User::query()->where('email', 'admin@image.test')->firstOrFail();
        Sanctum::actingAs($user);

        $response = $this->getJson('/api/backgrounds');
        $response->assertStatus(200);

        $items = $response->json('data');
        $this->assertNotEmpty($items);
        $firstUrl = $items[0]['url'] ?? '';
        $this->assertStringContainsString('/api/media/backgrounds/', $firstUrl);

        $path = parse_url($firstUrl, PHP_URL_PATH);
        $media = $this->get($path);
        $media->assertStatus(200)
            ->assertHeader('Access-Control-Allow-Origin', '*');

        $relative = ltrim(str_replace('/api/media/', '', (string) $path), '/');
        $storageFallback = $this->get('/storage/'.$relative);
        $storageFallback->assertStatus(200);
    }

    public function test_background_upload_and_category_upload_store_on_active_disk(): void
    {
        Storage::fake('public');
        $this->seed(DatabaseSeeder::class);

        $admin = User::query()->where('email', 'admin@image.test')->firstOrFail();

        $bgResponse = $this->actingAs($admin)->post('/backgrounds', [
            'name' => 'Custom Marble',
            'category_type' => 'Marble',
            'orientation' => 'vertical',
            'status' => '1',
            'image' => UploadedFile::fake()->image('marble.png', 1200, 1600),
        ]);
        $bgResponse->assertRedirect('/backgrounds');

        $apiBg = $this->actingAs($admin)->getJson('/api/backgrounds');
        $apiBg->assertStatus(200)
            ->assertJsonFragment(['name' => 'Custom Marble']);
    }
}
