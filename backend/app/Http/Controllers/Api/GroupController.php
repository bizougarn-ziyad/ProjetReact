<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\GroupMembership;
use App\Models\User;
use App\Models\WorkflowNotification;
use App\Models\WorkGroup;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class GroupController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:80'],
        ]);
        $user = $request->user();

        $group = DB::transaction(function () use ($user, $validated): WorkGroup {
            $group = WorkGroup::create([
                'name' => trim($validated['name']),
                'admin_id' => $user->id,
                'owner_id' => $user->id,
            ]);
            $group->members()->attach($user->id, [
                'status' => 'accepted',
                'invited_by' => $user->id,
            ]);

            return $group;
        });

        return response()->json(['group' => $this->groupData($group, $user)], 201);
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $groups = WorkGroup::query()
            ->whereHas('members', fn ($query) => $query
                ->where('users.id', $user->id)
                ->where('group_memberships.status', 'accepted'))
            ->orderBy('name')
            ->get()
            ->map(fn (WorkGroup $group) => $this->groupData($group, $user));

        return response()->json(['groups' => $groups]);
    }

    public function inviteToWorkspace(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email', 'max:255'],
        ]);
        $user = $request->user();
        $invitee = $this->findInvitee($validated['email'], $user);
        $group = WorkGroup::query()->where('owner_id', $user->id)->first();

        if (! $group) {
            $group = DB::transaction(function () use ($user): WorkGroup {
                $group = WorkGroup::create([
                    'name' => 'Product launch',
                    'admin_id' => $user->id,
                    'owner_id' => $user->id,
                ]);
                $group->members()->attach($user->id, [
                    'status' => 'accepted',
                    'invited_by' => $user->id,
                ]);
                $user->tasks()->whereNull('group_id')->update(['group_id' => $group->id]);

                return $group;
            });
        }

        abort_unless($group->admin_id === $user->id, 403);
        abort_if($group->archived_at, 409, 'Restore this space before inviting collaborators.');

        return $this->createInvitation($group, $user, $invitee);
    }

    public function invite(Request $request, int $groupId): JsonResponse
    {
        $group = $this->accessibleGroup($request, $groupId);
        abort_unless($group->admin_id === $request->user()->id, 403);
        abort_if($group->archived_at, 409, 'Restore this space before inviting collaborators.');

        $validated = $request->validate(['email' => ['required', 'email', 'max:255']]);
        $invitee = $this->findInvitee($validated['email'], $request->user());

        return $this->createInvitation($group, $request->user(), $invitee);
    }

    private function findInvitee(string $email, User $admin): User
    {
        $invitee = User::query()
            ->whereRaw('LOWER(email) = ?', [Str::lower(trim($email))])
            ->first();

        if (! $invitee) {
            throw ValidationException::withMessages([
                'email' => 'Invitations are available only for existing Taskio accounts.',
            ]);
        }

        if ($invitee->is($admin)) {
            throw ValidationException::withMessages([
                'email' => 'You cannot invite yourself to your own workspace.',
            ]);
        }

        return $invitee;
    }

    private function createInvitation(WorkGroup $group, User $admin, User $invitee): JsonResponse
    {
        $membership = GroupMembership::query()
            ->where('work_group_id', $group->id)
            ->where('user_id', $invitee->id)
            ->first();

        if ($membership && $membership->status !== 'declined') {
            throw ValidationException::withMessages([
                'email' => $membership->status === 'accepted'
                    ? 'This person is already a group member.'
                    : 'An invitation is already waiting for this person.',
            ]);
        }

        GroupMembership::updateOrCreate(
            ['work_group_id' => $group->id, 'user_id' => $invitee->id],
            ['status' => 'pending', 'invited_by' => $admin->id],
        );
        WorkflowNotification::sendToUser(
            $invitee,
            $group,
            $admin,
            'invitation',
            "{$admin->name} invited you to join {$group->name}.",
        );

        return response()->json([
            'message' => 'Invitation sent inside Taskio.',
            'group' => $this->groupData($group, $admin),
        ], 201);
    }

    public function transferAdmin(Request $request, int $groupId): JsonResponse
    {
        $group = $this->accessibleGroup($request, $groupId);
        abort_unless($group->admin_id === $request->user()->id, 403);
        abort_if($group->archived_at, 409, 'Restore this space before changing its admin.');

        $validated = $request->validate([
            'user_id' => ['required', 'integer', 'exists:users,id'],
        ]);
        $targetMembership = $group->memberships()
            ->where('user_id', $validated['user_id'])
            ->where('status', 'accepted')
            ->first();

        if (! $targetMembership || (int) $validated['user_id'] === $request->user()->id) {
            throw ValidationException::withMessages([
                'user_id' => 'Choose another accepted group member.',
            ]);
        }

        $newAdmin = User::findOrFail($targetMembership->user_id);
        $group->update(['admin_id' => $targetMembership->user_id]);
        WorkflowNotification::sendToGroup(
            $group,
            $request->user(),
            'admin_transferred',
            "{$request->user()->name} transferred workflow admin to {$newAdmin->name}.",
        );

        return response()->json(['group' => $this->groupData($group->refresh(), $request->user())]);
    }

    public function removeMember(Request $request, int $groupId, int $memberId): JsonResponse
    {
        $this->accessibleGroup($request, $groupId);
        $group = DB::transaction(function () use ($request, $groupId, $memberId): WorkGroup {
            $group = WorkGroup::query()->lockForUpdate()->findOrFail($groupId);
            abort_unless($group->memberships()
                ->where('user_id', $request->user()->id)
                ->where('status', 'accepted')
                ->exists(), 404);
            abort_unless($group->admin_id === $request->user()->id, 403);
            abort_if($memberId === $group->admin_id, 422, 'The group admin cannot be removed.');

            $membership = $group->memberships()
                ->where('user_id', $memberId)
                ->where('status', 'accepted')
                ->firstOrFail();
            $group->tasks()->where('assignee_id', $memberId)->update(['assignee_id' => null]);
            $membership->delete();

            return $group;
        });
        return response()->json(['group' => $this->groupData($group, $request->user())]);
    }

    public function leave(Request $request, int $groupId): JsonResponse
    {
        $validated = $request->validate([
            'user_id' => ['sometimes', 'nullable', 'integer', 'exists:users,id'],
        ]);
        $user = $request->user();
        $taskIdsToClean = [];
        $deleted = DB::transaction(function () use ($groupId, $user, $validated, &$taskIdsToClean): bool {
            $group = WorkGroup::query()->lockForUpdate()->findOrFail($groupId);
            $membership = $group->memberships()
                ->where('user_id', $user->id)
                ->where('status', 'accepted')
                ->firstOrFail();

            if ($group->admin_id === $user->id) {
                $otherMembers = $group->memberships()
                    ->where('status', 'accepted')
                    ->where('user_id', '!=', $user->id)
                    ->get();

                if ($otherMembers->isNotEmpty()) {
                    $successorId = $validated['user_id'] ?? null;
                    $successorIsMember = $successorId
                        && $otherMembers->contains(fn (GroupMembership $member) => (int) $member->user_id === (int) $successorId);

                    if (! $successorIsMember) {
                        throw ValidationException::withMessages([
                            'user_id' => 'Choose an accepted collaborator to become the new admin before leaving.',
                        ]);
                    }

                    $updates = ['admin_id' => $successorId];
                    if ((int) $group->owner_id === (int) $user->id) {
                        $updates['owner_id'] = $successorId;
                    }
                    $group->update($updates);
                } else {
                    $taskIdsToClean = $group->tasks()->pluck('id')->all();
                    $group->delete();

                    return true;
                }
            }

            $group->tasks()->where('assignee_id', $user->id)->update(['assignee_id' => null]);
            $membership->delete();

            return false;
        });

        foreach ($taskIdsToClean as $taskId) {
            Storage::disk('local')->deleteDirectory("task-attachments/{$taskId}");
        }

        return response()->json(['deleted' => $deleted]);
    }

    private function accessibleGroup(Request $request, int $groupId): WorkGroup
    {
        return WorkGroup::query()
            ->whereKey($groupId)
            ->whereHas('members', fn ($query) => $query
                ->where('users.id', $request->user()->id)
                ->where('group_memberships.status', 'accepted'))
            ->firstOrFail();
    }

    private function groupData(WorkGroup $group, User $viewer): array
    {
        $group->loadMissing('admin:id,name');
        $members = $group->members()
            ->wherePivot('status', 'accepted')
            ->orderBy('name')
            ->get(['users.id', 'users.name', 'users.email', 'users.avatar_path'])
            ->map(fn (User $member) => [
                'id' => $member->id,
                'name' => $member->name,
                'email' => $member->email,
                'avatar_url' => $member->avatar_url,
            ]);

        $data = [
            'id' => $group->id,
            'name' => $group->name,
            'admin_id' => $group->admin_id,
            'owner_id' => $group->owner_id,
            'admin_name' => $group->admin->name,
            'is_admin' => $group->admin_id === $viewer->id,
            'is_owner' => $group->owner_id === $viewer->id,
            'background' => $group->background,
            'is_archived' => (bool) $group->archived_at,
            'is_starred' => (bool) $group->memberships()
                ->where('user_id', $viewer->id)
                ->value('is_starred'),
            'members' => $members,
        ];

        if ($group->admin_id === $viewer->id) {
            $data['pending_invitations'] = $group->memberships()
                ->where('status', 'pending')
                ->with('user:id,name,email')
                ->get()
                ->map(fn (GroupMembership $membership) => [
                    'id' => $membership->id,
                    'name' => $membership->user->name,
                    'email' => $membership->user->email,
                ]);
        }

        return $data;
    }
}
