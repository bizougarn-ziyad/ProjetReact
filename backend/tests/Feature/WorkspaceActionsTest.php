<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class WorkspaceActionsTest extends TestCase
{
    use RefreshDatabase;

    public function test_space_settings_starred_state_and_archive_restore_are_persisted(): void
    {
        [$admin, $member, $group] = $this->createSharedSpace();

        $this->actingAs($admin)->patchJson('/api/groups/'.$group['id'].'/settings', [
            'name' => 'Launch team',
            'background' => 'lavender',
        ])->assertOk()
            ->assertJsonPath('space.name', 'Launch team')
            ->assertJsonPath('space.background', 'lavender');

        $this->patchJson('/api/groups/'.$group['id'].'/starred', ['starred' => true])
            ->assertOk()
            ->assertJsonPath('is_starred', true);
        $this->actingAs($member)->getJson('/api/groups')
            ->assertOk()
            ->assertJsonPath('groups.0.is_starred', false);
        $this->actingAs($admin)->getJson('/api/groups')
            ->assertOk()
            ->assertJsonPath('groups.0.is_starred', true);

        $task = $this->postJson('/api/tasks', [
            'group_id' => $group['id'],
            'title' => 'Archived task',
        ])->assertCreated()->json('task');

        $this->patchJson('/api/groups/'.$group['id'].'/archive', ['archived' => true])
            ->assertOk()
            ->assertJsonPath('is_archived', true);
        $this->postJson('/api/tasks', [
            'group_id' => $group['id'],
            'title' => 'Should not be created',
        ])->assertStatus(409);
        $this->patchJson('/api/tasks/'.$task['id'].'?group_id='.$group['id'], [
            'title' => 'Should not be edited',
        ])->assertStatus(409);

        $this->patchJson('/api/groups/'.$group['id'].'/archive', ['archived' => false])
            ->assertOk()
            ->assertJsonPath('is_archived', false);
        $this->patchJson('/api/tasks/'.$task['id'].'?group_id='.$group['id'], [
            'title' => 'Restored task',
        ])->assertOk()
            ->assertJsonPath('task.title', 'Restored task');
    }

    public function test_only_admin_can_delete_a_space_and_deletion_removes_its_tasks(): void
    {
        [$admin, $member, $group] = $this->createSharedSpace();
        $task = $this->actingAs($admin)->postJson('/api/tasks', [
            'group_id' => $group['id'],
            'title' => 'Task to remove',
        ])->assertCreated()->json('task');

        $this->actingAs($member)->deleteJson('/api/groups/'.$group['id'])->assertForbidden();
        $this->actingAs($admin)->deleteJson('/api/groups/'.$group['id'])->assertNoContent();

        $this->assertDatabaseMissing('work_groups', ['id' => $group['id']]);
        $this->assertDatabaseMissing('tasks', ['id' => $task['id']]);
        $this->assertDatabaseMissing('group_memberships', ['work_group_id' => $group['id']]);
    }

    private function createSharedSpace(): array
    {
        $admin = $this->createUser('admin@example.com');
        $member = $this->createUser('member@example.com');
        $group = $this->actingAs($admin)
            ->postJson('/api/workspace/invitations', ['email' => $member->email])
            ->assertCreated()
            ->json('group');
        $invitation = $this->actingAs($member)
            ->getJson('/api/invitations')
            ->assertOk()
            ->json('invitations.0');
        $this->postJson('/api/invitations/'.$invitation['id'].'/accept')->assertOk();

        return [$admin, $member, $group];
    }

    private function createUser(string $email): User
    {
        return User::create([
            'name' => ucfirst(strstr($email, '@', true)),
            'email' => $email,
            'password' => 'correct-horse-battery',
        ]);
    }
}
