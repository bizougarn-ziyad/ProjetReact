<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('work_groups', function (Blueprint $table) {
            $table->foreignId('owner_id')->nullable()->unique()->constrained('users')->cascadeOnDelete();
        });

        DB::table('work_groups')
            ->whereNull('owner_id')
            ->update(['owner_id' => DB::raw('admin_id')]);
    }

    public function down(): void
    {
        Schema::table('work_groups', function (Blueprint $table) {
            $table->dropUnique(['owner_id']);
            $table->dropConstrainedForeignId('owner_id');
        });
    }
};
