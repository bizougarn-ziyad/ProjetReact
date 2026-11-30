<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\WorkflowNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class WorkflowNotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $userNotifications = WorkflowNotification::query()
            ->where('user_id', $request->user()->id);

        $notifications = (clone $userNotifications)
            ->orderByDesc('created_at')
            ->limit(30)
            ->get(['id', 'type', 'message', 'work_group_id', 'group_name', 'is_read', 'created_at'])
            ->map(fn (WorkflowNotification $notification) => [
                'id' => $notification->id,
                'type' => $notification->type,
                'message' => $notification->message,
                'group_id' => $notification->work_group_id,
                'group_name' => $notification->group_name ?: 'Workflow',
                'is_read' => $notification->is_read,
                'created_at' => $notification->created_at,
            ]);

        return response()->json([
            'notifications' => $notifications,
            'unread_count' => (clone $userNotifications)->where('is_read', false)->count(),
        ]);
    }

    public function markRead(Request $request, int $notificationId): JsonResponse
    {
        WorkflowNotification::query()
            ->where('user_id', $request->user()->id)
            ->findOrFail($notificationId)
            ->update(['is_read' => true]);

        return response()->json([
            'unread_count' => WorkflowNotification::query()
                ->where('user_id', $request->user()->id)
                ->where('is_read', false)
                ->count(),
        ]);
    }
}
