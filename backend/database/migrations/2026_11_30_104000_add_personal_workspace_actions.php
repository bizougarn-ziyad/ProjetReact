<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('personal_workspace_name', 80)->nullable();
            $table->string('personal_workspace_background', 24)->default('plain');
            $table->boolean('personal_workspace_is_starred')->default(false);
            $table->timestamp('personal_workspace_archived_at')->nullable();
        });

    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn([
                'personal_workspace_name',
                'personal_workspace_background',
                'personal_workspace_is_starred',
                'personal_workspace_archived_at',
            ]);
        });
    }
};
