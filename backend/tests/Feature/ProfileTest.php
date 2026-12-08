<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ProfileTest extends TestCase
{
    use RefreshDatabase;

    public function test_authenticated_user_can_update_their_display_name_and_avatar(): void
    {
        Storage::fake('public');
        $user = $this->createUser();
        $image = UploadedFile::fake()->createWithContent(
            'avatar.png',
            base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGNgYAAAAAMAASsJTYQAAAAASUVORK5CYII='),
        );

        $response = $this->actingAs($user)->post('/api/profile', [
            'name' => 'Taylor Reed',
            'avatar' => $image,
        ], ['Accept' => 'application/json']);

        $response->assertOk()
            ->assertJsonPath('user.name', 'Taylor Reed')
            ->assertJsonPath('user.avatar_url', fn ($url) => is_string($url));

        $user->refresh();
        $this->assertNotNull($user->avatar_path);
        Storage::disk('public')->assertExists($user->avatar_path);
        $response->assertJsonMissingPath('user.avatar_path');

        $this->postJson('/api/profile', ['name' => 'Taylor'])
            ->assertOk()
            ->assertJsonPath('user.name', 'Taylor');
        $this->assertSame($user->avatar_path, $user->fresh()->avatar_path);

        $avatarUrl = $user->fresh()->avatar_url;
        $group = $this->postJson('/api/groups', ['name' => 'Avatar workspace'])
            ->assertCreated()
            ->json('group');

        $this->getJson('/api/groups')
            ->assertOk()
            ->assertJsonPath('groups.0.members.0.avatar_url', $avatarUrl);

        $this->postJson('/api/tasks', [
            'group_id' => $group['id'],
            'title' => 'Avatar task',
            'assignee_id' => $user->id,
        ])->assertCreated()
            ->assertJsonPath('task.assignee.avatar_url', $avatarUrl);
    }

    public function test_profile_updates_require_authentication_and_validate_avatar_files(): void
    {
        $this->postJson('/api/profile', ['name' => 'Taylor'])
            ->assertUnauthorized();

        $user = $this->createUser();
        $this->actingAs($user)
            ->postJson('/api/profile', ['name' => '   '])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name']);

        $this->actingAs($user)
            ->post('/api/profile', [
                'name' => 'Taylor',
                'avatar' => UploadedFile::fake()->create('avatar.txt', 1, 'text/plain'),
            ], ['Accept' => 'application/json'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['avatar']);
    }

    private function createUser(): User
    {
        return User::create([
            'name' => 'Taylor Reed',
            'email' => 'taylor@example.com',
            'password' => 'correct-horse-battery',
        ]);
    }
}
