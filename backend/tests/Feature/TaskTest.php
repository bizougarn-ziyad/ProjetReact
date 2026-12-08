<?php

namespace Tests\Feature;

use App\Models\Task;
use App\Models\User;
use App\Models\WorkflowNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TaskTest extends TestCase
{
    use RefreshDatabase;

    public function test_authenticated_user_can_create_and_update_a_task(): void
    {
        $user = User::create([
            'name' => 'Taylor Reed',
            'email' => 'taylor@example.com',
            'password' => 'correct-horse-battery',
        ]);

        $task = $this->actingAs($user)->postJson('/api/tasks', [
            'title' => 'Prepare product launch',
            'description' => 'Confirm the release checklist.',
            'status' => 'todo',
            'priority' => 'high',
            'label' => 'Launch',
            'due_date' => '2026-12-10',
        ])->assertCreated()
            ->assertJsonPath('task.title', 'Prepare product launch')
            ->assertJsonPath('task.status', 'todo')
            ->json('task');

        $this->assertDatabaseHas('tasks', [
            'id' => $task['id'],
            'user_id' => $user->id,
            'priority' => 'high',
        ]);

        $this->patchJson('/api/tasks/'.$task['id'], [
            'status' => 'in_progress',
            'position' => 0,
        ])->assertOk()
            ->assertJsonPath('task.status', 'in_progress');
    }

    public function test_user_cannot_access_another_users_task(): void
    {
        $owner = User::create([
            'name' => 'Owner',
            'email' => 'owner@example.com',
            'password' => 'correct-horse-battery',
        ]);
        $otherUser = User::create([
            'name' => 'Other user',
            'email' => 'other@example.com',
            'password' => 'correct-horse-battery',
        ]);
        $task = $owner->tasks()->create([
            'title' => 'Private task',
            'status' => 'todo',
            'priority' => 'medium',
            'position' => 0,
        ]);

        $this->actingAs($otherUser)
            ->getJson('/api/tasks')
            ->assertOk()
            ->assertExactJson(['tasks' => []]);

        $this->patchJson('/api/tasks/'.$task->id, ['title' => 'Changed'])
            ->assertNotFound();
    }

    public function test_task_status_and_priority_are_validated(): void
    {
        $user = User::create([
            'name' => 'Taylor Reed',
            'email' => 'taylor@example.com',
            'password' => 'correct-horse-battery',
        ]);

        $this->actingAs($user)->postJson('/api/tasks', [
            'title' => 'Invalid task',
            'status' => 'blocked',
            'priority' => 'critical',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['status', 'priority']);

        $this->assertSame(0, Task::count());
    }

    public function test_only_group_admin_can_move_tasks_to_done(): void
    {
        $admin = User::create([
            'name' => 'Group Admin',
            'email' => 'admin@example.com',
            'password' => 'correct-horse-battery',
        ]);
        $contributor = User::create([
            'name' => 'Contributor',
            'email' => 'contributor@example.com',
            'password' => 'correct-horse-battery',
        ]);
        $group = $this->actingAs($admin)->postJson('/api/workspace/invitations', [
            'email' => $contributor->email,
        ])->assertCreated()->json('group');
        $invitation = $this->actingAs($contributor)
            ->getJson('/api/invitations')
            ->json('invitations.0');
        $this->postJson('/api/invitations/'.$invitation['id'].'/accept')->assertOk();

        $this->postJson('/api/tasks', [
            'group_id' => $group['id'],
            'title' => 'Contributor cannot create a completed task',
            'status' => 'done',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['status']);

        $task = $this->postJson('/api/tasks', [
            'group_id' => $group['id'],
            'title' => 'Contributor task',
            'status' => 'review',
        ])->assertCreated()
            ->assertJsonPath('task.status', 'review')
            ->json('task');

        $this->patchJson('/api/tasks/'.$task['id'].'?group_id='.$group['id'], [
            'status' => 'done',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['status']);

        $this->actingAs($admin)
            ->patchJson('/api/tasks/'.$task['id'].'?group_id='.$group['id'], [
                'status' => 'done',
            ])->assertOk()
            ->assertJsonPath('task.status', 'done');
    }

    public function test_admin_must_justify_returning_review_task_and_assignee_is_notified(): void
    {
        $admin = User::create([
            'name' => 'Group Admin',
            'email' => 'admin@example.com',
            'password' => 'correct-horse-battery',
        ]);
        $assignee = User::create([
            'name' => 'Contributor',
            'email' => 'contributor@example.com',
            'password' => 'correct-horse-battery',
        ]);
        $group = $this->actingAs($admin)->postJson('/api/workspace/invitations', [
            'email' => $assignee->email,
        ])->assertCreated()->json('group');
        $invitation = $this->actingAs($assignee)
            ->getJson('/api/invitations')
            ->json('invitations.0');
        $this->postJson('/api/invitations/'.$invitation['id'].'/accept')->assertOk();

        $task = $this->actingAs($admin)->postJson('/api/tasks', [
            'group_id' => $group['id'],
            'title' => 'Review acceptance criteria',
            'status' => 'review',
            'assignee_id' => $assignee->id,
        ])->assertCreated()->json('task');

        $this->patchJson('/api/tasks/'.$task['id'].'?group_id='.$group['id'], [
            'status' => 'todo',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['review_justification']);

        $this->assertDatabaseHas('tasks', [
            'id' => $task['id'],
            'status' => 'review',
            'review_justification' => null,
        ]);

        $reason = 'Please include the missing acceptance criteria and attach a test result.';
        $this->patchJson('/api/tasks/'.$task['id'].'?group_id='.$group['id'], [
            'status' => 'todo',
            'review_justification' => $reason,
        ])->assertOk()
            ->assertJsonPath('task.status', 'todo')
            ->assertJsonPath('task.review_justification', $reason);

        $notification = WorkflowNotification::query()
            ->where('user_id', $assignee->id)
            ->where('type', 'task_returned_to_todo')
            ->firstOrFail();
        $this->assertStringContainsString($reason, $notification->message);
    }
}
