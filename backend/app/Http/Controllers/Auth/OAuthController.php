<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\SocialAccount;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\InvalidStateException;

class OAuthController extends Controller
{
    public function redirect(Request $request, string $provider): RedirectResponse
    {
        $validated = validator($request->query(), [
            'mode' => ['nullable', 'in:login,signup'],
        ])->validate();
        $mode = $validated['mode'] ?? 'login';
        $credentials = config("services.{$provider}");

        if (blank($credentials['client_id'] ?? null) || blank($credentials['client_secret'] ?? null)) {
            return $this->frontendRedirect($mode, [
                'oauth_error' => 'not_configured',
                'provider' => $provider,
            ]);
        }

        $request->session()->put('oauth.mode', $mode);

        return $this->driver($provider)->redirect();
    }

    public function callback(Request $request, string $provider): RedirectResponse
    {
        if ($request->filled('error')) {
            $error = $request->query('error') === 'access_denied' ? 'cancelled' : 'failed';

            return $this->finishWithError($request, $provider, $error);
        }

        try {
            $socialUser = $this->driver($provider)->user();
        } catch (InvalidStateException) {
            return $this->finishWithError($request, $provider, 'invalid_state');
        }

        $rawUser = $socialUser->getRaw();
        $email = $socialUser->getEmail();
        $emailIsVerified = $provider === 'github'
            || filter_var(
                $rawUser['email_verified'] ?? $rawUser['verified_email'] ?? false,
                FILTER_VALIDATE_BOOLEAN,
            );

        if (blank($email) || ! $emailIsVerified) {
            return $this->finishWithError($request, $provider, 'email_unverified');
        }

        $email = mb_strtolower(trim($email));
        $providerUserId = (string) $socialUser->getId();

        $user = DB::transaction(function () use ($email, $provider, $providerUserId, $socialUser): User {
            $socialAccount = SocialAccount::query()
                ->with('user')
                ->where('provider', $provider)
                ->where('provider_user_id', $providerUserId)
                ->first();

            if ($socialAccount) {
                return $socialAccount->user;
            }

            $user = User::query()->where('email', $email)->first();

            if (! $user) {
                $name = $socialUser->getName() ?: $socialUser->getNickname() ?: ucfirst($provider);
                $user = User::create([
                    'name' => Str::limit($name, 255, ''),
                    'email' => $email,
                    'email_verified_at' => now(),
                    'password' => Str::random(64),
                ]);
            } elseif (! $user->email_verified_at) {
                $user->forceFill(['email_verified_at' => now()])->save();
            }

            $user->socialAccounts()->create([
                'provider' => $provider,
                'provider_user_id' => $providerUserId,
            ]);

            return $user;
        });

        Auth::guard('web')->login($user);
        $request->session()->regenerate();

        $request->session()->forget('oauth.mode');

        return $this->frontendRedirect('dashboard', []);
    }

    private function driver(string $provider): object
    {
        $driver = Socialite::driver($provider);

        return $provider === 'github'
            ? $driver->scopes(['read:user', 'user:email'])
            : $driver->scopes(['openid', 'profile', 'email']);
    }

    private function finishWithError(Request $request, string $provider, string $error): RedirectResponse
    {
        $mode = $request->session()->pull('oauth.mode', 'login');

        return $this->frontendRedirect($mode === 'signup' ? 'signup' : 'login', [
            'oauth_error' => $error,
            'provider' => $provider,
        ]);
    }

    private function frontendRedirect(string $path, array $query): RedirectResponse
    {
        $url = rtrim((string) config('app.frontend_url', env('FRONTEND_URL', 'http://localhost:5173')), '/');
        $target = $url.'/'.$path;
        $queryString = http_build_query($query);

        if ($queryString !== '') {
            $target .= '?'.$queryString;
        }

        return redirect()->away($target);
    }
}
