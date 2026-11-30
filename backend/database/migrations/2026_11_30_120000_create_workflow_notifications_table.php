<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('workflow_notifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('work_group_id')->nullable()->constrained('work_groups')->cascadeOnDelete();
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('type', 40);
            $table->string('message', 255);
            $table->string('group_name', 80)->nullable();
            $table->boolean('is_read')->default(false);
            $table->timestamps();
            $table->index(['user_id', 'is_read', 'created_at']);
        });

        $pendingInvitations = DB::table('group_memberships')
            ->join('work_groups', 'work_groups.id', '=', 'group_memberships.work_group_id')
            ->leftJoin('users as inviters', 'inviters.id', '=', 'group_memberships.invited_by')
            ->where('group_memberships.status', 'pending')
            ->select([
                'group_memberships.user_id',
                'group_memberships.work_group_id',
                'group_memberships.invited_by',
                'work_groups.name as group_name',
                'inviters.name as inviter_name',
            ])
            ->get();

        foreach ($pendingInvitations as $invitation) {
            DB::table('workflow_notifications')->insert([
                'user_id' => $invitation->user_id,
                'work_group_id' => $invitation->work_group_id,
                'actor_id' => $invitation->invited_by,
                'type' => 'invitation',
                'message' => ($invitation->inviter_name ?: 'A group admin') . ' invited you to join ' . $invitation->group_name . '.',
                'group_name' => $invitation->group_name,
                'is_read' => false,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('workflow_notifications');
    }
};
