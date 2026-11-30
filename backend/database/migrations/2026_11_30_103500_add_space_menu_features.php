<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('work_groups', function (Blueprint $table) {
            $table->string('background', 24)->default('plain');
            $table->timestamp('archived_at')->nullable();
        });

        Schema::table('group_memberships', function (Blueprint $table) {
            $table->boolean('is_starred')->default(false);
        });

    }

    public function down(): void
    {
        Schema::table('group_memberships', function (Blueprint $table) {
            $table->dropColumn('is_starred');
        });

        Schema::table('work_groups', function (Blueprint $table) {
            $table->dropColumn(['background', 'archived_at']);
        });
    }
};
