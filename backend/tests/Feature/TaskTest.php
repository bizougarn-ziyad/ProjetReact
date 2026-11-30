<?php

namespace Tests\Feature;

use App\Models\Task;
use App\Models\User;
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
}
