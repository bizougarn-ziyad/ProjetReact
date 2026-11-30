<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->foreignId('group_id')->nullable()->after('user_id')->constrained('work_groups')->cascadeOnDelete();
            $table->foreignId('assignee_id')->nullable()->after('group_id')->constrained('users')->nullOnDelete();

            $table->index(['group_id', 'status', 'position']);
        });
    }

    public function down(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->dropIndex(['group_id', 'status', 'position']);
            $table->dropConstrainedForeignId('assignee_id');
            $table->dropConstrainedForeignId('group_id');
        });
    }
};
