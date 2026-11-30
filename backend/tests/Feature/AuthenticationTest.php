<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AuthenticationTest extends TestCase
{
    use RefreshDatabase;

    public function test_registration_creates_a_hashed_password_and_authenticates_the_user(): void
    {
        $response = $this->withHeaders([
            'Origin' => 'http://localhost:5173',
            'Referer' => 'http://localhost:5173/',
        ])->postJson('/api/register', [
            'name' => 'Taylor Reed',
            'email' => 'Taylor@example.com',
            'password' => 'correct-horse-battery',
            'password_confirmation' => 'correct-horse-battery',
        ]);

        $response->assertCreated()
            ->assertJsonPath('user.email', 'taylor@example.com');

        $user = User::where('email', 'taylor@example.com')->firstOrFail();
        $this->assertTrue(Hash::check('correct-horse-battery', $user->password));
        $this->assertAuthenticatedAs($user);
    }

    public function test_login_authenticates_an_existing_user(): void
    {
        $user = User::create([
            'name' => 'Taylor Reed',
            'email' => 'taylor@example.com',
            'password' => 'correct-horse-battery',
        ]);

        $this->withHeaders([
            'Origin' => 'http://localhost:5173',
            'Referer' => 'http://localhost:5173/',
        ])->postJson('/api/login', [
            'email' => 'TAYLOR@example.com',
            'password' => 'correct-horse-battery',
            'remember' => true,
        ])->assertOk()
            ->assertJsonPath('user.email', 'taylor@example.com');

        $this->assertAuthenticatedAs($user);
    }

    public function test_invalid_login_returns_a_validation_error(): void
    {
        $this->postJson('/api/login', [
            'email' => 'missing@example.com',
            'password' => 'wrong-password',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('email');
    }

    public function test_user_endpoint_returns_null_for_a_guest(): void
    {
        $this->getJson('/api/user')
            ->assertOk()
            ->assertExactJson(['user' => null]);
    }
}
