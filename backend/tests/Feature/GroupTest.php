<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class GroupTest extends TestCase
{
    use RefreshDatabase;

    public function test_add_collaborator_shares_existing_tasks_and_invitation_requires_acceptance(): void
    {
        $admin = $this->createUser('admin@example.com');
        $invitee = $this->createUser('invitee@example.com');
        $task = $admin->tasks()->create([
            'title' => 'Existing personal task',
            'status' => 'todo',
            'priority' => 'medium',
            'position' => 0,
        ]);

        $group = $this->actingAs($admin)->postJson('/api/workspace/invitations', [
            'email' => 'INVITEE@example.com',
        ])->assertCreated()
            ->assertJsonPath('group.name', 'Product launch')
            ->assertJsonPath('group.is_admin', true)
            ->json('group');

        $this->assertDatabaseHas('tasks', [
            'id' => $task->id,
            'group_id' => $group['id'],
        ]);

        $this->actingAs($invitee)
            ->getJson('/api/groups')
            ->assertOk()
            ->assertExactJson(['groups' => []]);
        $this->getJson('/api/tasks?group_id='.$group['id'])->assertNotFound();

        $invitation = $this->getJson('/api/invitations')
            ->assertOk()
            ->assertJsonPath('invitations.0.group.name', 'Product launch')
            ->json('invitations.0');

        $this->postJson('/api/invitations/'.$invitation['id'].'/accept')
            ->assertOk()
            ->assertJsonPath('group_id', $group['id']);

        $this->getJson('/api/groups')
            ->assertOk()
            ->assertJsonPath('groups.0.is_admin', false)
            ->assertJsonPath('groups.0.members.1.email', 'invitee@example.com');
        $this->getJson('/api/tasks?group_id='.$group['id'])
            ->assertOk()
            ->assertJsonPath('tasks.0.title', 'Existing personal task');
    }

    public function test_group_admin_can_assign_tasks_and_transfer_admin_to_an_accepted_member(): void
    {
        $admin = $this->createUser('admin@example.com');
        $member = $this->createUser('member@example.com');
        $otherMember = $this->createUser('other@example.com');

        $group = $this->actingAs($admin)->postJson('/api/workspace/invitations', [
            'email' => $member->email,
        ])->assertCreated()->json('group');
        $invite = $this->actingAs($member)->getJson('/api/invitations')->json('invitations.0');
        $this->postJson('/api/invitations/'.$invite['id'].'/accept')->assertOk();
        $this->actingAs($admin);
        $this->postJson('/api/groups/'.$group['id'].'/invitations', ['email' => $otherMember->email])->assertCreated();
        $otherInvite = $this->actingAs($otherMember)->getJson('/api/invitations')->json('invitations.0');
        $this->postJson('/api/invitations/'.$otherInvite['id'].'/accept')->assertOk();

        $task = $this->actingAs($admin)->postJson('/api/tasks', [
            'group_id' => $group['id'],
            'title' => 'Review launch plan',
            'assignee_id' => $member->id,
        ])->assertCreated()
            ->assertJsonPath('task.assignee.id', $member->id)
            ->json('task');

        $this->actingAs($member)
            ->patchJson('/api/tasks/'.$task['id'].'?group_id='.$group['id'], [
                'assignee_id' => $otherMember->id,
            ])
            ->assertForbidden();

        $this->actingAs($admin)->putJson('/api/groups/'.$group['id'].'/admin', [
            'user_id' => $member->id,
        ])->assertOk()
            ->assertJsonPath('group.is_admin', false);

        $this->actingAs($member)->patchJson('/api/tasks/'.$task['id'].'?group_id='.$group['id'], [
            'assignee_id' => $otherMember->id,
        ])->assertOk()
            ->assertJsonPath('task.assignee.id', $otherMember->id);

        $this->actingAs($admin)->postJson('/api/tasks', [
            'group_id' => $group['id'],
            'title' => 'Not allowed to assign',
            'assignee_id' => $member->id,
        ])->assertForbidden();
    }

    public function test_only_existing_users_can_be_invited_and_invites_are_private(): void
    {
        $admin = $this->createUser('admin@example.com');
        $otherUser = $this->createUser('other@example.com');
        $invitee = $this->createUser('invitee@example.com');

        $this->actingAs($admin)->postJson('/api/workspace/invitations', [
            'email' => 'not-registered@example.com',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['email']);

        $group = $this->postJson('/api/workspace/invitations', [
            'email' => $invitee->email,
        ])->assertCreated()->json('group');

        $this->actingAs($otherUser)
            ->getJson('/api/invitations')
            ->assertOk()
            ->assertExactJson(['invitations' => []]);

        $this->postJson('/api/groups/'.$group['id'].'/invitations', [
            'email' => $otherUser->email,
        ])->assertNotFound();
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
