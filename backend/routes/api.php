<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\GroupController;
use App\Http\Controllers\Api\GroupInvitationController;
use App\Http\Controllers\Api\ProfileController;
use App\Http\Controllers\Api\TaskController;
use App\Http\Controllers\Api\WorkflowNotificationController;
use App\Http\Controllers\Api\WorkspaceController;
use Illuminate\Support\Facades\Route;

Route::get('/health', fn () => response()->json(['status' => 'ok']));
Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:5,1');
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:5,1');
Route::get('/user', [AuthController::class, 'user']);
Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::post('/profile', [ProfileController::class, 'update']);
    Route::get('/groups', [GroupController::class, 'index']);
    Route::post('/groups', [GroupController::class, 'store']);
    Route::get('/personal-workspace', [WorkspaceController::class, 'personal']);
    Route::patch('/personal-workspace/settings', [WorkspaceController::class, 'updatePersonal']);
    Route::patch('/personal-workspace/starred', [WorkspaceController::class, 'starredPersonal']);
    Route::patch('/personal-workspace/archive', [WorkspaceController::class, 'archivePersonal']);
    Route::delete('/personal-workspace', [WorkspaceController::class, 'destroyPersonal']);
    Route::post('/workspace/invitations', [GroupController::class, 'inviteToWorkspace']);
    Route::post('/groups/{group}/invitations', [GroupController::class, 'invite']);
    Route::put('/groups/{group}/admin', [GroupController::class, 'transferAdmin']);
    Route::delete('/groups/{group}/members/{member}', [GroupController::class, 'removeMember']);
    Route::delete('/groups/{group}/leave', [GroupController::class, 'leave']);
    Route::patch('/groups/{group}/settings', [WorkspaceController::class, 'update']);
    Route::patch('/groups/{group}/starred', [WorkspaceController::class, 'starred']);
    Route::patch('/groups/{group}/archive', [WorkspaceController::class, 'archive']);
    Route::delete('/groups/{group}', [WorkspaceController::class, 'destroy']);
    Route::get('/invitations', [GroupInvitationController::class, 'index']);
    Route::get('/notifications', [WorkflowNotificationController::class, 'index']);
    Route::patch('/notifications/{notification}/read', [WorkflowNotificationController::class, 'markRead']);
    Route::post('/invitations/{invitation}/accept', [GroupInvitationController::class, 'accept']);
    Route::post('/invitations/{invitation}/decline', [GroupInvitationController::class, 'decline']);
    Route::get('/tasks', [TaskController::class, 'index']);
    Route::post('/tasks', [TaskController::class, 'store']);
    Route::post('/tasks/{task}/attachments', [TaskController::class, 'uploadAttachment']);
    Route::get('/tasks/{task}/attachments/{attachment}/preview', [TaskController::class, 'previewAttachment']);
    Route::get('/tasks/{task}/attachments/{attachment}/download', [TaskController::class, 'downloadAttachment']);
    Route::delete('/tasks/{task}/attachments/{attachment}', [TaskController::class, 'destroyAttachment']);
    Route::patch('/tasks/{task}', [TaskController::class, 'update']);
    Route::delete('/tasks/{task}', [TaskController::class, 'destroy']);
});
