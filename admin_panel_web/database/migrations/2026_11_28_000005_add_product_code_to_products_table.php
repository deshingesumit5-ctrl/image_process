<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('products', 'product_code')) {
            Schema::table('products', function (Blueprint $table) {
                $table->string('product_code', 80)->nullable()->unique()->after('sub_category_id');
            });
        }

        $products = DB::table('products')->orderBy('id')->get();
        foreach ($products as $idx => $p) {
            if (empty($p->product_code)) {
                $code = 'PRD-' . str_pad((string) ($p->id ?: ($idx + 1)), 4, '0', STR_PAD_LEFT);
                DB::table('products')->where('id', $p->id)->update(['product_code' => $code]);
            }
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('products', 'product_code')) {
            Schema::table('products', function (Blueprint $table) {
                $table->dropUnique(['product_code']);
                $table->dropColumn('product_code');
            });
        }
    }
};
