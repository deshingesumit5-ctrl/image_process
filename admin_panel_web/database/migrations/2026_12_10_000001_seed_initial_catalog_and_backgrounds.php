<?php

use App\Models\Background;
use App\Models\User;
use Database\Seeders\BackgroundSeeder;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        if (app()->runningUnitTests()) {
            return;
        }

        if (! User::query()->exists()) {
            (new DatabaseSeeder)->run();
        } elseif (! Background::query()->exists()) {
            (new BackgroundSeeder)->run();
        }
    }

    public function down(): void
    {
        // Non-destructive initial data seed migration.
    }
};
