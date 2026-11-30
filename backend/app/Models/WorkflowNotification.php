<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class WorkflowNotification extends Model
{
    protected $fillable = [
        'user_id',
        'work_group_id',
        'actor_id',
        'type',
        'message',
        'group_name',
        'is_read',
    ];

    protected function casts(): array
    {
        return ['is_read' => 'boolean'];
    }

    public static function sendToGroup(WorkGroup $group, User $actor, string $type, string $message): void
    {
        $recipientIds = $group->memberships()
            ->where('status', 'accepted')
            ->where('user_id', '!=', $actor->id)
            ->pluck('user_id');

        foreach ($recipientIds as $recipientId) {
            self::create([
                'user_id' => $recipientId,
                'work_group_id' => $group->id,
                'actor_id' => $actor->id,
                'type' => $type,
                'message' => $message,
                'group_name' => $group->name,
            ]);
        }
    }

    public static function sendToUser(User $recipient, WorkGroup $group, User $actor, string $type, string $message): self
    {
        return self::create([
            'user_id' => $recipient->id,
            'work_group_id' => $group->id,
            'actor_id' => $actor->id,
            'type' => $type,
            'message' => $message,
            'group_name' => $group->name,
        ]);
    }
}
