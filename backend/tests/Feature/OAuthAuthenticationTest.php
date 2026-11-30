<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Laravel\Socialite\Contracts\Provider;
use Laravel\Socialite\Contracts\User as SocialiteUserContract;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\User as SocialiteUser;
use Tests\TestCase;

class OAuthAuthenticationTest extends TestCase
{
    use RefreshDatabase;

    public function test_google_callback_creates_an_account_for_a_verified_email(): void
    {
        $socialUser = (new SocialiteUser)->setRaw([
            'id' => 'google-user-42',
            'email_verified' => true,
        ])->map([
            'id' => 'google-user-42',
            'name' => 'Taylor Reed',
            'email' => 'taylor@example.com',
        ]);

        Socialite::shouldReceive('driver')
            ->once()
            ->with('google')
            ->andReturn($this->fakeProvider($socialUser));

        $this->withSession(['oauth.mode' => 'signup'])
            ->get('/auth/google/callback')
            ->assertRedirect('http://localhost:5173/dashboard');

        $user = User::where('email', 'taylor@example.com')->firstOrFail();
        $this->assertAuthenticatedAs($user);
        $this->assertDatabaseHas('social_accounts', [
            'user_id' => $user->id,
            'provider' => 'google',
            'provider_user_id' => 'google-user-42',
        ]);
    }

    public function test_oauth_redirect_reports_missing_provider_credentials(): void
    {
        Config::set('services.github.client_id', null);
        Config::set('services.github.client_secret', null);

        $this->get('/auth/github/redirect?mode=signup')
            ->assertRedirect('http://localhost:5173/signup?oauth_error=not_configured&provider=github');
    }

    public function test_google_refuses_an_unverified_email(): void
    {
        $socialUser = (new SocialiteUser)->setRaw([
            'id' => 'google-unverified-7',
            'email_verified' => false,
        ])->map([
            'id' => 'google-unverified-7',
            'name' => 'Unverified User',
            'email' => 'unverified@example.com',
        ]);

        Socialite::shouldReceive('driver')
            ->once()
            ->with('google')
            ->andReturn($this->fakeProvider($socialUser));

        $this->get('/auth/google/callback')
            ->assertRedirect('http://localhost:5173/login?oauth_error=email_unverified&provider=google');

        $this->assertDatabaseMissing('users', ['email' => 'unverified@example.com']);
    }

    public function test_github_callback_links_a_verified_provider_email_to_an_existing_user(): void
    {
        $user = User::create([
            'name' => 'Taylor Reed',
            'email' => 'taylor@example.com',
            'password' => 'local-password-123',
        ]);
        $socialUser = (new SocialiteUser)->setRaw([
            'id' => 'github-user-12',
        ])->map([
            'id' => 'github-user-12',
            'name' => 'Taylor Reed',
            'email' => 'taylor@example.com',
        ]);

        Socialite::shouldReceive('driver')
            ->once()
            ->with('github')
            ->andReturn($this->fakeProvider($socialUser));

        $this->get('/auth/github/callback')
            ->assertRedirect('http://localhost:5173/dashboard');

        $this->assertAuthenticatedAs($user);
        $this->assertDatabaseHas('social_accounts', [
            'user_id' => $user->id,
            'provider' => 'github',
            'provider_user_id' => 'github-user-12',
        ]);
    }

    private function fakeProvider(SocialiteUserContract $user): Provider
    {
        return new class($user) implements Provider
        {
            public function __construct(private SocialiteUserContract $user) {}

            public function scopes(array $scopes): static
            {
                return $this;
            }

            public function redirect()
            {
                return redirect('/');
            }

            public function user(): SocialiteUserContract
            {
                return $this->user;
            }
        };
    }
}
