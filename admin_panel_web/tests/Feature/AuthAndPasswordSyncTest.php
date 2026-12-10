<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AuthAndPasswordSyncTest extends TestCase
{
    use RefreshDatabase;

    public function test_api_password_reset_cors_preflight_and_post_allows_immediate_login_with_mixed_case_email(): void
    {
        $this->seed(DatabaseSeeder::class);

        $preflight = $this->withHeaders([
            'Origin' => 'http://localhost:8081',
            'Access-Control-Request-Method' => 'POST',
            'Access-Control-Request-Headers' => 'Content-Type, Accept, Authorization',
        ])->options('/api/password/reset-update');

        $preflight->assertStatus(204)
            ->assertHeader('Access-Control-Allow-Origin', '*');

        $allowedMethods = (string) $preflight->headers->get('Access-Control-Allow-Methods');
        foreach (['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'] as $method) {
            $this->assertStringContainsString($method, $allowedMethods);
        }

        $reset = $this->withHeaders([
            'Origin' => 'http://localhost:8081',
        ])->postJson('/api/password/reset-update', [
            'email' => '  Sales@Image.Test  ',
            'password' => 'NewPass@1234',
            'password_confirmation' => 'NewPass@1234',
        ]);

        $reset->assertStatus(200)
            ->assertHeader('Access-Control-Allow-Origin', '*')
            ->assertJsonPath('message', 'Password updated successfully')
            ->assertJsonPath('email', 'sales@image.test');

        $sales = User::query()->where('email', 'sales@image.test')->firstOrFail();
        $this->assertTrue(Hash::check('NewPass@1234', $sales->password));
        $this->assertFalse(Hash::check('password', $sales->password));

        $this->withHeaders([
            'Origin' => 'http://localhost:8081',
        ])->postJson('/api/login', [
            'email' => 'sales@image.test',
            'password' => 'password',
        ])->assertStatus(422)
            ->assertJsonPath('message', 'Invalid credentials');

        $login = $this->withHeaders([
            'Origin' => 'http://localhost:8081',
        ])->postJson('/api/login', [
            'email' => '  SALES@image.test ',
            'password' => 'NewPass@1234',
        ]);

        $login->assertStatus(200)
            ->assertHeader('Access-Control-Allow-Origin', '*')
            ->assertJsonPath('user.email', 'sales@image.test');
        $this->assertNotEmpty($login->json('token'));
    }

    public function test_api_password_reset_validates_errors_and_supports_new_email(): void
    {
        $this->seed(DatabaseSeeder::class);

        $shortPassword = $this->postJson('/api/password/reset-update', [
            'email' => 'sales@image.test',
            'password' => '123456',
            'password_confirmation' => '123456',
        ]);

        $shortPassword->assertStatus(422)
            ->assertJsonStructure(['message', 'errors' => ['password']]);

        $duplicateEmail = $this->postJson('/api/password/reset-update', [
            'email' => 'sales@image.test',
            'new_email' => 'ADMIN@image.test',
            'password' => 'ResetPass@123',
            'password_confirmation' => 'ResetPass@123',
        ]);

        $duplicateEmail->assertStatus(422)
            ->assertJsonStructure(['message', 'errors' => ['new_email']]);

        $updated = $this->postJson('/api/password/reset-update', [
            'email' => '  SALES@Image.Test ',
            'new_email' => '  Sales.New@Image.Test ',
            'password' => 'ResetPass@123',
            'password_confirmation' => 'ResetPass@123',
        ]);

        $updated->assertStatus(200)
            ->assertJsonPath('email', 'sales.new@image.test');

        $this->postJson('/api/login', [
            'email' => 'sales.new@image.test',
            'password' => 'ResetPass@123',
        ])->assertStatus(200)->assertJsonPath('user.email', 'sales.new@image.test');
    }

    public function test_api_profile_update_changes_email_and_password_and_allows_relogin(): void
    {
        $this->seed(DatabaseSeeder::class);

        $login = $this->postJson('/api/login', [
            'email' => 'sales@image.test',
            'password' => 'password',
        ])->assertStatus(200);

        $token = $login->json('token');

        $wrongCurrent = $this->withToken($token)->putJson('/api/profile', [
            'name' => 'Updated Sales',
            'email' => 'sales.updated@image.test',
            'current_password' => 'wrong-pass',
            'password' => 'Updated@9876',
            'password_confirmation' => 'Updated@9876',
        ]);
        $wrongCurrent->assertStatus(422)
            ->assertJsonPath('message', 'Current password is incorrect');

        $duplicateEmail = $this->withToken($token)->putJson('/api/profile', [
            'email' => 'ADMIN@image.test',
        ]);
        $duplicateEmail->assertStatus(422)
            ->assertJsonValidationErrors(['email']);

        $update = $this->withToken($token)->putJson('/api/profile', [
            'name' => '  Updated Sales  ',
            'email' => '  Sales.Updated@Image.Test  ',
            'current_password' => 'password',
            'password' => 'Updated@9876',
            'password_confirmation' => 'Updated@9876',
        ]);

        $update->assertStatus(200)
            ->assertJsonPath('user.name', 'Updated Sales')
            ->assertJsonPath('user.email', 'sales.updated@image.test');

        $this->postJson('/api/login', [
            'email' => 'sales.updated@image.test',
            'password' => 'password',
        ])->assertStatus(422);

        $this->postJson('/api/login', [
            'email' => 'SALES.UPDATED@image.test',
            'password' => 'Updated@9876',
        ])->assertStatus(200)
            ->assertJsonPath('user.name', 'Updated Sales')
            ->assertJsonPath('user.email', 'sales.updated@image.test');
    }

    public function test_admin_user_update_normalizes_email_and_allows_immediate_api_login(): void
    {
        $this->seed(DatabaseSeeder::class);

        $admin = User::query()->where('email', 'admin@image.test')->firstOrFail();
        $sales = User::query()->where('email', 'sales@image.test')->firstOrFail();

        $invalid = $this->actingAs($admin)->followingRedirects()->from(route('users.edit', $sales))->put(route('users.update', $sales), [
            'name' => 'Sales Staff',
            'email' => 'ADMIN@image.test',
            'role_id' => $sales->role_id,
            'status' => '1',
            'password' => 'short',
        ]);

        $invalid->assertStatus(200)
            ->assertSee('Please fix the following errors:')
            ->assertSee('The email has already been taken.')
            ->assertSee('The password field must be at least 8 characters.');

        $created = $this->actingAs($admin)->post(route('users.store'), [
            'name' => '  New Staff  ',
            'email' => '  New.Staff@Image.Test  ',
            'role_id' => $sales->role_id,
            'status' => '1',
            'password' => 'StaffPass@2026',
        ]);
        $created->assertRedirect(route('users.index'));
        $this->assertDatabaseHas('users', ['email' => 'new.staff@image.test']);

        $response = $this->actingAs($admin)->put(route('users.update', $sales), [
            'name' => '  Updated By Admin ',
            'email' => '  AdminUpdated@Image.Test  ',
            'role_id' => $sales->role_id,
            'status' => '1',
            'password' => 'AdminSet@2026',
        ]);

        $response->assertRedirect(route('users.index'));

        $sales->refresh();
        $this->assertSame('Updated By Admin', $sales->name);
        $this->assertSame('adminupdated@image.test', $sales->email);
        $this->assertTrue(Hash::check('AdminSet@2026', $sales->password));

        $this->postJson('/api/login', [
            'email' => 'adminupdated@image.test',
            'password' => 'password',
        ])->assertStatus(422);

        $this->postJson('/api/login', [
            'email' => 'ADMINUPDATED@image.test',
            'password' => 'AdminSet@2026',
        ])->assertStatus(200)
            ->assertJsonPath('user.email', 'adminupdated@image.test');
    }

    public function test_inactive_user_gets_clear_error_on_api_login(): void
    {
        $this->seed(DatabaseSeeder::class);

        $sales = User::query()->where('email', 'sales@image.test')->firstOrFail();
        $sales->update(['status' => false]);

        $this->postJson('/api/login', [
            'email' => 'sales@image.test',
            'password' => 'wrong-password',
        ])->assertStatus(422)
            ->assertJsonPath('message', 'Invalid credentials');

        $this->postJson('/api/login', [
            'email' => 'sales@image.test',
            'password' => 'password',
        ])->assertStatus(422)
            ->assertJsonPath('message', 'This account is inactive');
    }

    public function test_web_login_and_password_reset_work_with_mixed_case_email(): void
    {
        $this->seed(DatabaseSeeder::class);

        $this->post('/password/reset-update', [
            'email' => '  ADMIN@Image.Test  ',
            'password' => 'AdminWeb@2026',
            'password_confirmation' => 'AdminWeb@2026',
        ])->assertStatus(200)
            ->assertJsonPath('email', 'admin@image.test');

        $this->post('/login', [
            'email' => '  ADMIN@image.test  ',
            'password' => 'AdminWeb@2026',
        ])->assertRedirect(route('dashboard'));
    }

    public function test_legacy_mixed_case_db_email_can_login_and_reset_password(): void
    {
        $this->seed(DatabaseSeeder::class);

        $sales = User::query()->where('email', 'sales@image.test')->firstOrFail();
        DB::table('users')->where('id', $sales->id)->update(['email' => 'LegacySales@Image.Test']);

        $this->postJson('/api/login', [
            'email' => 'legacysales@image.test',
            'password' => 'password',
        ])->assertStatus(200);

        $this->postJson('/api/password/reset-update', [
            'email' => 'legacysales@image.test',
            'password' => 'LegacyReset@123',
            'password_confirmation' => 'LegacyReset@123',
        ])->assertStatus(200)
            ->assertJsonPath('email', 'legacysales@image.test');

        $this->postJson('/api/login', [
            'email' => 'LEGACYSALES@image.test',
            'password' => 'LegacyReset@123',
        ])->assertStatus(200);
    }
}
