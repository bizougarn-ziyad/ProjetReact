<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Task;
use App\Models\TaskAttachment;
use App\Models\WorkflowNotification;
use App\Models\WorkGroup;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\File;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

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
                ->with(['assignee:id,name,email,avatar_path', 'attachments.uploader:id,name,email'])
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

        $task = $request->user()->tasks()->create($validated)->load([
            'assignee:id,name,email,avatar_path',
            'attachments.uploader:id,name,email',
        ]);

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
            ->with('assignee:id,name,email,avatar_path')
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
            'review_justification' => ['sometimes', 'required', 'string', 'max:120'],
            'priority' => ['sometimes', 'required', Rule::in(self::PRIORITIES)],
            'label' => ['sometimes', 'nullable', 'string', 'max:40'],
            'due_date' => ['sometimes', 'nullable', 'date'],
            'position' => ['sometimes', 'integer', 'min:0'],
            'assignee_id' => ['sometimes', 'nullable', 'integer', 'exists:users,id'],
        ]);
        $this->authorizeAssigneeChange($request, $group, $validated);
        $requiresReviewJustification = $group
            && $group->admin_id === $request->user()->id
            && $task->status === 'review'
            && ($validated['status'] ?? null) === 'todo';

        if ($requiresReviewJustification && ! isset($validated['review_justification'])) {
            throw ValidationException::withMessages([
                'review_justification' => 'A justification is required when returning a task from Review to To do.',
            ]);
        }

        if (! $requiresReviewJustification) {
            unset($validated['review_justification']);
        }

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
            if ($task->wasChanged('status') && $previousStatus === 'review' && $task->status === 'todo') {
                $task->load('assignee:id,name,email,avatar_path');
                $taskName = mb_substr($task->title, 0, 90);
                $message = "Task “{$taskName}” returned to To do: {$task->review_justification}";

                if ($task->assignee && (int) $task->assignee_id !== (int) $request->user()->id) {
                    WorkflowNotification::sendToUser(
                        $task->assignee,
                        $group,
                        $request->user(),
                        'task_returned_to_todo',
                        $message,
                    );
                } else {
                    WorkflowNotification::sendToGroup($group, $request->user(), 'task_returned_to_todo', $message);
                }
            } else {
                $message = $task->wasChanged('status')
                    ? "{$request->user()->name} moved “{$task->title}” from ".ucwords(str_replace('_', ' ', $previousStatus)).' to '.ucwords(str_replace('_', ' ', $task->status)).'.'
                    : "{$request->user()->name} updated task “{$previousTitle}”.";
                WorkflowNotification::sendToGroup($group, $request->user(), 'task_updated', $message);
            }
        }

        return response()->json(['task' => $task->refresh()->load([
            'assignee:id,name,email,avatar_path',
            'attachments.uploader:id,name,email',
        ])]);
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
        Storage::disk('local')->deleteDirectory("task-attachments/{$task->id}");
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

    public function uploadAttachment(Request $request, int $taskId): JsonResponse
    {
        $task = $this->taskForAttachmentRequest($request, $taskId);
        $this->authorizeAttachmentChange($request, $task);
        $extensions = 'pdf,doc,docx,xls,xlsx,ppt,pptx,txt,md,csv,rtf,odt,ods,odp,png,jpg,jpeg,gif,webp,avif,bmp,drawio,puml,plantuml,mmd,xml';
        $validated = $request->validate([
            'file' => [
                'required',
                File::types([...explode(',', $extensions), 'zip'])->max(20 * 1024),
                "extensions:{$extensions}",
            ],
        ], [
            'file.required' => 'The file did not reach the backend. Restart it with .\\serve.ps1 to apply the upload size settings, then try again.',
            'file.uploaded' => 'The backend rejected this upload before Taskio received it. Restart it with .\\serve.ps1 to apply the upload size settings, then try again.',
        ]);

        $file = $validated['file'];
        $path = $file->store("task-attachments/{$task->id}", 'local');
        abort_if(! $path, 500, 'The file could not be stored. Please try again.');
        $originalName = str_replace('\\', '/', $file->getClientOriginalName());
        $originalName = basename($originalName);
        $originalName = preg_replace('/[\\x00-\\x1F\\x7F]/u', '', $originalName) ?: 'attachment';
        $originalName = mb_substr($originalName, 0, 255);

        try {
            $attachment = $task->attachments()->create([
                'uploaded_by' => $request->user()->id,
                'original_name' => $originalName,
                'storage_path' => $path,
                'mime_type' => $file->getMimeType() ?: 'application/octet-stream',
                'size' => $file->getSize(),
            ])->load('uploader:id,name,email');
        } catch (\Throwable $exception) {
            Storage::disk('local')->delete($path);
            throw $exception;
        }

        return response()->json(['attachment' => $attachment], 201);
    }

    public function previewAttachment(Request $request, int $taskId, int $attachmentId): BinaryFileResponse
    {
        $attachment = $this->attachmentForRequest($request, $taskId, $attachmentId);
        abort_unless(in_array($attachment->mime_type, [
            'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif', 'image/bmp',
        ], true), 415, 'This file type cannot be previewed.');

        $disk = Storage::disk('local');
        abort_unless($disk->exists($attachment->storage_path), 404);

        return response()->file($disk->path($attachment->storage_path), [
            'Content-Type' => $attachment->mime_type,
            'Content-Disposition' => 'inline',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    public function downloadAttachment(Request $request, int $taskId, int $attachmentId): StreamedResponse
    {
        $attachment = $this->attachmentForRequest($request, $taskId, $attachmentId);
        $disk = Storage::disk('local');
        abort_unless($disk->exists($attachment->storage_path), 404);

        return $disk->download($attachment->storage_path, $attachment->original_name, [
            'Content-Type' => $attachment->mime_type,
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    public function destroyAttachment(Request $request, int $taskId, int $attachmentId): JsonResponse
    {
        $task = $this->taskForAttachmentRequest($request, $taskId);
        $this->authorizeAttachmentChange($request, $task);
        $attachment = $task->attachments()->findOrFail($attachmentId);
        Storage::disk('local')->delete($attachment->storage_path);
        $attachment->delete();

        return response()->json([], 204);
    }

    private function taskForAttachmentRequest(Request $request, int $taskId): Task
    {
        $group = $this->groupFromRequest($request);

        return $this->tasksForContext($request, $group)->findOrFail($taskId);
    }

    private function attachmentForRequest(Request $request, int $taskId, int $attachmentId): TaskAttachment
    {
        $task = $this->taskForAttachmentRequest($request, $taskId);

        return $task->attachments()->findOrFail($attachmentId);
    }

    private function authorizeAttachmentChange(Request $request, Task $task): void
    {
        $group = $task->group_id ? WorkGroup::query()->findOrFail($task->group_id) : null;
        $this->authorizeActiveGroup($request, $group);

        if ($group && $group->admin_id !== $request->user()->id) {
            abort_unless(
                (int) $task->assignee_id === (int) $request->user()->id,
                403,
                'You can manage files only on tasks assigned to you.',
            );
        }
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
