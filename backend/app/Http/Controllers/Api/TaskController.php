<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\WorkflowNotification;
use App\Models\WorkGroup;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class TaskController extends Controller
{
    private const STATUSES = ['backlog', 'todo', 'in_progress', 'review', 'done'];

    private const PRIORITIES = ['low', 'medium', 'high', 'urgent'];

    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'group_id' => ['nullable', 'integer', 'exists:work_groups,id'],
        ]);
        $group = $this->groupFromRequest($request, $validated['group_id'] ?? null);

        return response()->json([
            'tasks' => $this->tasksForContext($request, $group)
                ->with('assignee:id,name,email')
                ->orderBy('position')
                ->orderBy('id')
                ->get(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'group_id' => ['nullable', 'integer', 'exists:work_groups,id'],
            'title' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:2000'],
            'status' => ['sometimes', 'required', Rule::in(self::STATUSES)],
            'priority' => ['sometimes', 'required', Rule::in(self::PRIORITIES)],
            'label' => ['nullable', 'string', 'max:40'],
            'due_date' => ['nullable', 'date'],
            'assignee_id' => ['sometimes', 'nullable', 'integer', 'exists:users,id'],
        ]);
        $group = $this->groupFromRequest($request, $validated['group_id'] ?? null);
        $this->authorizeActiveGroup($request, $group);
        $this->authorizeAssigneeChange($request, $group, $validated);

        if ($group && $group->admin_id !== $request->user()->id && ($validated['status'] ?? 'todo') === 'done') {
            throw ValidationException::withMessages([
                'status' => 'Only the group admin can move tasks to Done.',
            ]);
        }

        if ($group && $group->admin_id !== $request->user()->id && ! array_key_exists('assignee_id', $validated)) {
            $validated['assignee_id'] = $request->user()->id;
        }

        $status = $validated['status'] ?? 'todo';
        unset($validated['group_id']);
        $validated['group_id'] = $group?->id;
        $validated['position'] = ($this->tasksForContext($request, $group)->where('status', $status)->max('position') ?? -1) + 1;

        $task = $request->user()->tasks()->create($validated)->load('assignee:id,name,email');

        if ($group) {
            WorkflowNotification::sendToGroup(
                $group,
                $request->user(),
                'task_created',
                "{$request->user()->name} created task “{$task->title}”.",
            );
        }

        return response()->json(['task' => $task], 201);
    }

    public function update(Request $request, int $task): JsonResponse
    {
        $group = $this->groupFromRequest($request);
        $task = $this->tasksForContext($request, $group)
            ->with('assignee:id,name,email')
            ->findOrFail($task);
        $this->authorizeActiveGroup($request, $group);

        if ($group && $group->admin_id !== $request->user()->id) {
            abort_unless(
                (int) $task->assignee_id === (int) $request->user()->id,
                403,
                'You can edit only tasks assigned to you.',
            );
        }

        $validated = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:120'],
            'description' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'status' => ['sometimes', 'required', Rule::in(self::STATUSES)],
            'priority' => ['sometimes', 'required', Rule::in(self::PRIORITIES)],
            'label' => ['sometimes', 'nullable', 'string', 'max:40'],
            'due_date' => ['sometimes', 'nullable', 'date'],
            'position' => ['sometimes', 'integer', 'min:0'],
            'assignee_id' => ['sometimes', 'nullable', 'integer', 'exists:users,id'],
        ]);
        $this->authorizeAssigneeChange($request, $group, $validated);

        if (
            $group
            && $group->admin_id !== $request->user()->id
            && ($validated['status'] ?? null) === 'done'
            && $task->status !== 'done'
        ) {
            throw ValidationException::withMessages([
                'status' => 'Only the group admin can move tasks to Done.',
            ]);
        }

        if (
            isset($validated['status'])
            && $validated['status'] !== $task->status
            && ! array_key_exists('position', $validated)
        ) {
            $validated['position'] = ($this->tasksForContext($request, $group)->where('status', $validated['status'])->max('position') ?? -1) + 1;
        }

        $previousTitle = $task->title;
        $previousStatus = $task->status;
        $task->update($validated);

        if ($group && $task->wasChanged()) {
            $message = $task->wasChanged('status')
                ? "{$request->user()->name} moved “{$task->title}” from " . ucwords(str_replace('_', ' ', $previousStatus)) . ' to ' . ucwords(str_replace('_', ' ', $task->status)) . '.'
                : "{$request->user()->name} updated task “{$previousTitle}”.";
            WorkflowNotification::sendToGroup($group, $request->user(), 'task_updated', $message);
        }

        return response()->json(['task' => $task->refresh()->load('assignee:id,name,email')]);
    }

    public function destroy(Request $request, int $task): JsonResponse
    {
        $group = $this->groupFromRequest($request);
        $this->authorizeActiveGroup($request, $group);
        $task = $this->tasksForContext($request, $group)->findOrFail($task);

        if ($group && $group->admin_id !== $request->user()->id) {
            abort_unless(
                (int) $task->assignee_id === (int) $request->user()->id,
                403,
                'You can delete only tasks assigned to you.',
            );
        }

        $title = $task->title;
        $task->delete();

        if ($group) {
            WorkflowNotification::sendToGroup(
                $group,
                $request->user(),
                'task_deleted',
                "{$request->user()->name} deleted task “{$title}”.",
            );
        }

        return response()->json([], 204);
    }

    private function groupFromRequest(Request $request, ?int $groupId = null): ?WorkGroup
    {
        $groupId ??= $request->query('group_id');

        if (! $groupId) {
            abort_if($request->user()->personal_workspace_deleted_at, 404, 'This personal workspace has been deleted.');
            return null;
        }

        return WorkGroup::query()
            ->whereKey($groupId)
            ->whereHas('members', fn ($query) => $query
                ->where('users.id', $request->user()->id)
                ->where('group_memberships.status', 'accepted'))
            ->firstOrFail();
    }

    private function tasksForContext(Request $request, ?WorkGroup $group)
    {
        return $group
            ? $group->tasks()
            : $request->user()->tasks()->whereNull('group_id');
    }

    private function authorizeAssigneeChange(Request $request, ?WorkGroup $group, array $validated): void
    {
        if (! array_key_exists('assignee_id', $validated)) {
            return;
        }

        if (! $group) {
            throw ValidationException::withMessages([
                'assignee_id' => 'Only group tasks can be assigned to a member.',
            ]);
        }

        abort_unless($group->admin_id === $request->user()->id, 403);

        $assigneeId = $validated['assignee_id'];

        if ($assigneeId !== null && ! $group->memberships()
            ->where('user_id', $assigneeId)
            ->where('status', 'accepted')
            ->exists()) {
            throw ValidationException::withMessages([
                'assignee_id' => 'Choose an accepted member of this group.',
            ]);
        }
    }

    private function authorizeActiveGroup(Request $request, ?WorkGroup $group): void
    {
        abort_if($group?->archived_at, 409, 'This space is archived. Restore it before editing tasks.');
        abort_if(
            ! $group && $request->user()->personal_workspace_archived_at,
            409,
            'This personal space is archived. Restore it before editing tasks.',
        );
    }
}
