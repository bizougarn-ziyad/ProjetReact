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

    public function test_admin_can_remove_a_collaborator_but_not_themselves(): void
    {
        [$admin, $member, $group] = $this->createSharedSpace();
        $task = $this->actingAs($admin)->postJson('/api/tasks', [
            'group_id' => $group['id'],
            'title' => 'Assigned task',
            'assignee_id' => $member->id,
        ])->assertCreated()->json('task');

        $this->actingAs($member)
            ->deleteJson('/api/groups/'.$group['id'].'/members/'.$admin->id)
            ->assertForbidden();

        $this->actingAs($admin)
            ->deleteJson('/api/groups/'.$group['id'].'/members/'.$admin->id)
            ->assertStatus(422);

        $this->deleteJson('/api/groups/'.$group['id'].'/members/'.$member->id)
            ->assertOk()
            ->assertJsonPath('group.members', fn ($members) => count($members) === 1);

        $this->assertDatabaseMissing('group_memberships', [
            'work_group_id' => $group['id'],
            'user_id' => $member->id,
        ]);
        $this->assertDatabaseHas('tasks', ['id' => $task['id'], 'assignee_id' => null]);
        $this->actingAs($member)->getJson('/api/groups')->assertJsonPath('groups', []);
    }

    public function test_admin_must_transfer_admin_before_leaving_with_collaborators(): void
    {
        [$admin, $member, $group] = $this->createSharedSpace();

        $this->actingAs($admin)
            ->deleteJson('/api/groups/'.$group['id'].'/leave')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['user_id']);

        $this->deleteJson('/api/groups/'.$group['id'].'/leave', ['user_id' => $member->id])
            ->assertOk()
            ->assertJsonPath('deleted', false);

        $this->assertDatabaseHas('work_groups', [
            'id' => $group['id'],
            'admin_id' => $member->id,
            'owner_id' => $member->id,
        ]);
        $this->assertDatabaseMissing('group_memberships', [
            'work_group_id' => $group['id'],
            'user_id' => $admin->id,
        ]);
        $this->actingAs($member)->getJson('/api/groups')->assertJsonPath('groups.0.is_admin', true);
    }

    public function test_collaborator_can_leave_without_deleting_the_space(): void
    {
        [$admin, $member, $group] = $this->createSharedSpace();

        $this->actingAs($member)
            ->deleteJson('/api/groups/'.$group['id'].'/leave')
            ->assertOk()
            ->assertJsonPath('deleted', false);

        $this->assertDatabaseHas('work_groups', ['id' => $group['id']]);
        $this->assertDatabaseMissing('group_memberships', [
            'work_group_id' => $group['id'],
            'user_id' => $member->id,
        ]);
        $this->actingAs($admin)->getJson('/api/groups')->assertJsonCount(1, 'groups');
    }

    public function test_only_admin_leaving_deletes_the_space_and_its_tasks(): void
    {
        $admin = $this->createUser('solo-admin@example.com');
        $group = $this->actingAs($admin)->postJson('/api/groups', ['name' => 'Solo space'])
            ->assertCreated()->json('group');
        $task = $this->postJson('/api/tasks', [
            'group_id' => $group['id'],
            'title' => 'Task to remove',
        ])->assertCreated()->json('task');

        $this->deleteJson('/api/groups/'.$group['id'].'/leave')
            ->assertOk()
            ->assertJsonPath('deleted', true);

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
