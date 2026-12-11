<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ProductRenameAndSessionPersistenceTest extends TestCase
{
    use RefreshDatabase;

    public function test_api_product_rename_updates_name_and_preserves_images_and_sizes(): void
    {
        $this->seed(DatabaseSeeder::class);
        Storage::fake('public');

        $sales = User::query()->where('email', 'sales@image.test')->firstOrFail();
        $admin = User::query()->where('email', 'admin@image.test')->firstOrFail();

        Sanctum::actingAs($admin);
        $product = Product::query()->with(['category', 'subCategory', 'sizes'])->firstOrFail();
        $path = UploadedFile::fake()->image('shirt.png', 400, 500)->store('products/processed', 'public');
        $product->images()->create([
            'original_path' => $path,
            'processed_path' => $path,
            'is_processed' => true,
        ]);
        $originalSizeCount = $product->sizes()->count();
        $originalCategoryName = $product->category->name;

        Sanctum::actingAs($sales);

        $emptyResp = $this->patchJson("/api/products/{$product->id}/rename", [
            'name' => '   ',
        ]);
        $emptyResp->assertStatus(422);

        $renameResp = $this->patchJson("/api/products/{$product->id}/rename", [
            'name' => 'Updated Linen Shirt',
        ]);

        $renameResp->assertStatus(200)
            ->assertJsonPath('message', 'Product renamed successfully.')
            ->assertJsonPath('data.id', $product->id)
            ->assertJsonPath('data.name', 'Updated Linen Shirt')
            ->assertJsonCount($originalSizeCount, 'data.sizes')
            ->assertJsonCount(1, 'data.images');

        $postRenameResp = $this->postJson("/api/products/{$product->id}/rename", [
            'name' => 'Updated Linen Shirt V2',
        ]);

        $postRenameResp->assertStatus(200)
            ->assertJsonPath('data.name', 'Updated Linen Shirt V2');

        $product->refresh();
        $this->assertSame('Updated Linen Shirt V2', $product->name);
        $this->assertSame($originalSizeCount, $product->sizes()->count());
        $this->assertSame(1, $product->images()->count());

        $catSearch = $this->getJson('/api/products?q='.urlencode($originalCategoryName));
        $catSearch->assertStatus(200)
            ->assertJsonFragment(['id' => $product->id, 'name' => 'Updated Linen Shirt V2']);
    }

    public function test_admin_can_replace_and_delete_product_image_via_json(): void
    {
        $this->seed(DatabaseSeeder::class);
        Storage::fake('public');

        $admin = User::query()->where('email', 'admin@image.test')->firstOrFail();
        $product = Product::query()->firstOrFail();
        $oldPath = UploadedFile::fake()->image('old.png', 200, 200)->store('products', 'public');
        $image = $product->images()->create([
            'original_path' => $oldPath,
            'processed_path' => null,
            'is_processed' => false,
        ]);

        $replace = $this->actingAs($admin)->postJson("/products/{$product->id}/images/{$image->id}/replace", [
            'image' => UploadedFile::fake()->image('new.png', 300, 300),
        ]);
        $replace->assertStatus(200)
            ->assertJsonPath('id', $image->id)
            ->assertJsonStructure(['id', 'url', 'message']);

        $image->refresh();
        $this->assertNotSame($oldPath, $image->original_path);
        Storage::disk('public')->assertExists($image->original_path);

        $delete = $this->actingAs($admin)->deleteJson("/products/{$product->id}/images/{$image->id}");
        $delete->assertStatus(200)->assertJsonPath('deleted', true);
        $this->assertDatabaseMissing('product_images', ['id' => $image->id]);
    }

    public function test_admin_product_master_pages_render_without_blade_errors(): void
    {
        $this->seed(DatabaseSeeder::class);

        $admin = User::query()->where('email', 'admin@image.test')->firstOrFail();
        $product = Product::query()->firstOrFail();

        $this->actingAs($admin)->get('/dashboard')->assertStatus(200);
        $this->actingAs($admin)->get('/products')->assertStatus(200);
        $this->actingAs($admin)->get('/products/create')->assertStatus(200);
        $this->actingAs($admin)->get("/products/{$product->id}/edit")->assertStatus(200);
    }

    public function test_api_login_works_independently_when_web_is_not_logged_in_or_logged_out(): void
    {
        $this->seed(DatabaseSeeder::class);

        $this->assertFalse(Auth::guard('web')->check());

        $login = $this->postJson('/api/login', [
            'email' => 'sales@image.test',
            'password' => 'password',
        ]);

        $login->assertStatus(200)
            ->assertJsonPath('user.email', 'sales@image.test');

        $token = $login->json('token');
        $this->assertNotEmpty($token);

        $me = $this->withHeader('Authorization', 'Bearer '.$token)->getJson('/api/me');
        $me->assertStatus(200)
            ->assertJsonPath('user.email', 'sales@image.test');
    }

    public function test_web_admin_session_persists_with_remember_and_keep_alive_until_explicit_logout(): void
    {
        $this->seed(DatabaseSeeder::class);

        $this->assertGreaterThanOrEqual(525600, config('session.lifetime'));
        $this->assertFalse((bool) config('session.expire_on_close'));

        $response = $this->post('/login', [
            'email' => 'admin@image.test',
            'password' => 'password',
        ]);

        $response->assertRedirect('/dashboard');
        $this->assertAuthenticated('web');

        $admin = User::query()->where('email', 'admin@image.test')->firstOrFail();
        $this->assertNotEmpty($admin->getRememberToken());

        $rememberCookieName = Auth::guard('web')->getRecallerName();
        $response->assertCookie($rememberCookieName);

        $keepAlive = $this->getJson('/session/keep-alive');
        $keepAlive->assertStatus(200)
            ->assertJsonPath('ok', true)
            ->assertJsonStructure(['ok', 'csrf_token']);

        $logout = $this->post('/logout');
        $logout->assertRedirect('/login');
        $this->assertGuest('web');
    }
}
