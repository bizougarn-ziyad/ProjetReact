<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\WorkflowNotification;
use App\Models\WorkGroup;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class WorkspaceController extends Controller
{
    private const BACKGROUNDS = ['plain', 'lavender', 'mint', 'peach', 'blue'];

    public function personal(Request $request): JsonResponse
    {
        return response()->json(['space' => $this->personalSpaceData($request)]);
    }

    public function updatePersonal(Request $request): JsonResponse
    {
        $this->ensurePersonalWorkspaceExists($request);
        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:80'],
            'background' => ['sometimes', 'required', Rule::in(self::BACKGROUNDS)],
        ]);
        $updates = [];
        if (array_key_exists('name', $validated)) {
            $updates['personal_workspace_name'] = trim($validated['name']);
        }
        if (array_key_exists('background', $validated)) {
            $updates['personal_workspace_background'] = $validated['background'];
        }
        $request->user()->update($updates);

        return response()->json(['space' => $this->personalSpaceData($request)]);
    }

    public function starredPersonal(Request $request): JsonResponse
    {
        $this->ensurePersonalWorkspaceExists($request);
        $validated = $request->validate(['starred' => ['required', 'boolean']]);
        $request->user()->update(['personal_workspace_is_starred' => $validated['starred']]);

        return response()->json(['is_starred' => $validated['starred']]);
    }

    public function archivePersonal(Request $request): JsonResponse
    {
        $this->ensurePersonalWorkspaceExists($request);
        $validated = $request->validate(['archived' => ['required', 'boolean']]);
        $request->user()->update([
            'personal_workspace_archived_at' => $validated['archived'] ? now() : null,
        ]);

        return response()->json(['is_archived' => $validated['archived']]);
    }

    public function destroyPersonal(Request $request): JsonResponse
    {
        DB::transaction(function () use ($request): void {
            $taskIds = $request->user()->tasks()->whereNull('group_id')->pluck('id');
            foreach ($taskIds as $taskId) {
                Storage::disk('local')->deleteDirectory("task-attachments/{$taskId}");
            }
            $request->user()->tasks()->whereNull('group_id')->delete();
            $request->user()->update([
                'personal_workspace_name' => null,
                'personal_workspace_background' => 'plain',
                'personal_workspace_is_starred' => false,
                'personal_workspace_archived_at' => null,
                'personal_workspace_deleted_at' => now(),
            ]);
        });

        return response()->json([], 204);
    }

    public function update(Request $request, int $groupId): JsonResponse
    {
        $group = $this->accessibleGroup($request, $groupId);
        $this->authorizeAdmin($group, $request);
        abort_if($group->archived_at, 409, 'Restore this space before changing its settings.');

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:80'],
            'background' => ['sometimes', 'required', Rule::in(self::BACKGROUNDS)],
        ]);
        $group->update($validated);

        if ($group->wasChanged()) {
            $message = $group->wasChanged('name')
                ? "{$request->user()->name} renamed the workflow to {$group->name}."
                : "{$request->user()->name} updated workflow settings.";
            WorkflowNotification::sendToGroup($group, $request->user(), 'workflow_updated', $message);
        }

        return response()->json(['space' => [
            'id' => $group->id,
            'name' => $group->name,
            'background' => $group->background,
        ]]);
    }

    public function starred(Request $request, int $groupId): JsonResponse
    {
        $group = $this->accessibleGroup($request, $groupId);
        $validated = $request->validate(['starred' => ['required', 'boolean']]);
        $group->memberships()
            ->where('user_id', $request->user()->id)
            ->where('status', 'accepted')
            ->update(['is_starred' => $validated['starred']]);

        return response()->json(['is_starred' => $validated['starred']]);
    }

    public function archive(Request $request, int $groupId): JsonResponse
    {
        $group = $this->accessibleGroup($request, $groupId);
        $this->authorizeAdmin($group, $request);
        $validated = $request->validate(['archived' => ['required', 'boolean']]);
        $group->update(['archived_at' => $validated['archived'] ? now() : null]);

        if ($group->wasChanged('archived_at')) {
            $message = $validated['archived']
                ? "{$request->user()->name} archived the workflow."
                : "{$request->user()->name} restored the workflow.";
            WorkflowNotification::sendToGroup($group, $request->user(), 'workflow_archived', $message);
        }

        return response()->json(['is_archived' => (bool) $group->archived_at]);
    }

    public function destroy(Request $request, int $groupId): JsonResponse
    {
        $group = $this->accessibleGroup($request, $groupId);
        $this->authorizeAdmin($group, $request);
        foreach ($group->tasks()->pluck('id') as $taskId) {
            Storage::disk('local')->deleteDirectory("task-attachments/{$taskId}");
        }
        $group->delete();

        return response()->json([], 204);
    }

    private function personalSpaceData(Request $request): ?array
    {
        $user = $request->user();
        if ($user->personal_workspace_deleted_at) {
            return null;
        }

        return [
            'name' => $user->personal_workspace_name ?: 'My tasks',
            'background' => $user->personal_workspace_background ?: 'plain',
            'is_starred' => (bool) $user->personal_workspace_is_starred,
            'is_archived' => (bool) $user->personal_workspace_archived_at,
        ];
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

    private function authorizeAdmin(WorkGroup $group, Request $request): void
    {
        abort_unless($group->admin_id === $request->user()->id, 403);
    }

    private function ensurePersonalWorkspaceExists(Request $request): void
    {
        abort_if($request->user()->personal_workspace_deleted_at, 404, 'This personal workspace has been deleted.');
    }
}
