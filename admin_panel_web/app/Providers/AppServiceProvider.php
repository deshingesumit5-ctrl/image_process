<?php

namespace App\Providers;

use Illuminate\Support\Facades\URL;
use Illuminate\Support\Facades\View;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        if (str_starts_with((string) config('app.url'), 'https://') || app()->isProduction()) {
            URL::forceScheme('https');
        }

        View::composer('components.layouts.app', function ($view) {
            $view->with('menuPermissions', auth()->user()?->permissionMap() ?? []);
        });
    }
}
