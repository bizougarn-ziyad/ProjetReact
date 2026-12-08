<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

class ProfileController extends Controller
{
    public function update(Request $request): JsonResponse
    {
        if (is_string($request->input('name'))) {
            $request->merge(['name' => trim($request->input('name'))]);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'avatar' => ['sometimes', 'nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
        ]);
        $user = $request->user();
        $avatar = $validated['avatar'] ?? null;
        unset($validated['avatar']);

        if ($avatar) {
            $avatarPath = $avatar->storePublicly('avatars', 'public');
            if (! is_string($avatarPath) || $avatarPath === '') {
                throw new RuntimeException('The profile photo could not be saved.');
            }

            $oldAvatarPath = $user->avatar_path;
            $validated['avatar_path'] = $avatarPath;
            $user->update($validated);

            if ($oldAvatarPath) {
                Storage::disk('public')->delete($oldAvatarPath);
            }
        } else {
            $user->update($validated);
        }

        return response()->json(['user' => $user->refresh()]);
    }
}
