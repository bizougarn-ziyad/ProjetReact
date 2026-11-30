<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\GroupMembership;
use App\Models\User;
use App\Models\WorkflowNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class GroupInvitationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $invitations = GroupMembership::query()
            ->where('user_id', $request->user()->id)
            ->where('status', 'pending')
            ->with(['group:id,name,admin_id', 'inviter:id,name,email'])
            ->orderBy('created_at')
            ->get()
            ->map(fn (GroupMembership $membership) => [
                'id' => $membership->id,
                'group' => [
                    'id' => $membership->group->id,
                    'name' => $membership->group->name,
                ],
                'inviter' => [
                    'name' => $membership->inviter?->name ?? 'A group admin',
                    'email' => $membership->inviter?->email,
                ],
            ]);

        return response()->json(['invitations' => $invitations]);
    }

    public function accept(Request $request, int $invitationId): JsonResponse
    {
        return $this->respond($request, $invitationId, 'accepted');
    }

    public function decline(Request $request, int $invitationId): JsonResponse
    {
        return $this->respond($request, $invitationId, 'declined');
    }

    private function respond(Request $request, int $invitationId, string $status): JsonResponse
    {
        $membership = GroupMembership::query()
            ->where('user_id', $request->user()->id)
            ->where('status', 'pending')
            ->findOrFail($invitationId);

        DB::transaction(fn () => $membership->update(['status' => $status]));
        $membership->load('group:id,name,admin_id');
        $group = $membership->group;
        WorkflowNotification::query()
            ->where('user_id', $request->user()->id)
            ->where('work_group_id', $group->id)
            ->where('type', 'invitation')
            ->where('is_read', false)
            ->update(['is_read' => true]);

        if ($status === 'declined') {
            $admin = User::find($group->admin_id);
            if ($admin) {
                WorkflowNotification::sendToUser(
                    $admin,
                    $group,
                    $request->user(),
                    'invitation_declined',
                    "{$request->user()->name} declined the invitation to {$group->name}.",
                );
            }
            return response()->json(['message' => 'Invitation declined.']);
        }

        WorkflowNotification::sendToGroup(
            $group,
            $request->user(),
            'member_joined',
            "{$request->user()->name} joined the workflow.",
        );

        return response()->json([
            'message' => 'You joined the group.',
            'group_id' => $membership->work_group_id,
        ]);
    }
}
