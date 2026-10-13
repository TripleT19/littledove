<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CarHireController;
use App\Http\Controllers\Api\DailySheetController;
use App\Http\Controllers\Api\ExpenseController;
use App\Http\Controllers\Api\HostelManagementController;
use App\Http\Controllers\Api\InventoryController;
use App\Http\Controllers\Api\InvoiceController;
use App\Http\Controllers\Api\LedgerController;
use App\Http\Controllers\Api\MenuController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\OrderController;
use App\Http\Controllers\Api\OutletController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\SubscriptionController;
use App\Http\Controllers\Api\UserController;
use Illuminate\Support\Facades\Route;

/* ══════════════════════════════════════════════════════════════════════
   PUBLIC — AUTHENTICATION
   ══════════════════════════════════════════════════════════════════════ */
Route::prefix('auth')->group(function () {
    Route::post('/login',            [AuthController::class, 'login']);
    Route::post('/forgot-password',  [AuthController::class, 'forgotPassword']);
    Route::post('/check-reset-token',[AuthController::class, 'checkResetToken']);
    Route::post('/reset-password',   [AuthController::class, 'resetPassword']);
    Route::post('/check-activation', [AuthController::class, 'checkActivation']);
    Route::post('/activate',         [AuthController::class, 'activate']);
});

/* ══════════════════════════════════════════════════════════════════════
   PROTECTED — everything else requires a valid Sanctum token
   ══════════════════════════════════════════════════════════════════════ */
Route::middleware('auth:sanctum')->group(function () {

    /* ──────────────────────────────────────────────────────────────────
       AUTH — session-aware
       ────────────────────────────────────────────────────────────────── */
    Route::prefix('auth')->group(function () {
        Route::get ('/me',              [AuthController::class, 'me']);
        Route::post('/logout',          [AuthController::class, 'logout']);
        Route::post('/change-password', [AuthController::class, 'changePassword']);
    });

    /* ──────────────────────────────────────────────────────────────────
       NOTIFICATIONS — feed, unread count, mark-read, delete
       ────────────────────────────────────────────────────────────────── */
    Route::prefix('notifications')->group(function () {
        Route::get   ('/',              [NotificationController::class, 'index']);
        Route::get   ('/unread-count',  [NotificationController::class, 'unreadCount']);
        Route::post  ('/read-all',      [NotificationController::class, 'markAllRead']);
        Route::post  ('/{id}/read',     [NotificationController::class, 'markRead']);
        Route::delete('/{id}',          [NotificationController::class, 'destroy']);
    });

    /* ──────────────────────────────────────────────────────────────────
       USERS — admin only
       ────────────────────────────────────────────────────────────────── */
    Route::middleware('role:admin')->group(function () {
        Route::get   ('/users',                     [UserController::class, 'index']);
        Route::post  ('/users',                     [UserController::class, 'store']);
        Route::patch ('/users/{user}',              [UserController::class, 'update']);
        Route::delete('/users/{user}',              [UserController::class, 'destroy']);
        Route::post  ('/users/{user}/reset-password',  [UserController::class, 'resetPassword']);
        Route::post  ('/users/{user}/send-activation', [UserController::class, 'sendActivation']);
    });

    /* ──────────────────────────────────────────────────────────────────
       OUTLETS — available to every signed-in user
       ────────────────────────────────────────────────────────────────── */
    Route::get('/outlets', [OutletController::class, 'index']);

    /* ──────────────────────────────────────────────────────────────────
       DAILY SHEETS
       ────────────────────────────────────────────────────────────────── */
    Route::prefix('daily-sheets')->group(function () {
        Route::get   ('/',              [DailySheetController::class, 'index']);
        Route::post  ('/',              [DailySheetController::class, 'store']);
        Route::post  ('/opening',       [DailySheetController::class, 'opening']);
        Route::get   ('/{dailySheet}',  [DailySheetController::class, 'show']);
        Route::patch ('/{dailySheet}',  [DailySheetController::class, 'update']);
        Route::delete('/{dailySheet}',  [DailySheetController::class, 'destroy']);

        /* State transitions */
        Route::post('/{dailySheet}/close',    [DailySheetController::class, 'close']);
        Route::post('/{dailySheet}/reopen',   [DailySheetController::class, 'reopen']);
        Route::post('/{dailySheet}/check',    [DailySheetController::class, 'check']);
        Route::post('/{dailySheet}/approve',  [DailySheetController::class, 'approve']);
        Route::post('/{dailySheet}/reject',   [DailySheetController::class, 'reject']);
        Route::post('/{dailySheet}/escalate', [DailySheetController::class, 'escalate']);
        Route::post('/{dailySheet}/override', [DailySheetController::class, 'override']);
    });

    /* ──────────────────────────────────────────────────────────────────
       ORDERS
       ────────────────────────────────────────────────────────────────── */
    Route::prefix('orders')->group(function () {
        Route::get   ('/',       [OrderController::class, 'index']);
        Route::post  ('/',       [OrderController::class, 'store']);
        Route::get   ('/{order}',[OrderController::class, 'show']);
        Route::patch ('/{order}',[OrderController::class, 'update']);
        Route::delete('/{order}',[OrderController::class, 'destroy']);
    });

    /* ──────────────────────────────────────────────────────────────────
       SUBSCRIPTIONS / MEAL PLANS
       ────────────────────────────────────────────────────────────────── */
    Route::prefix('subscriptions')->group(function () {
        Route::get   ('/',              [SubscriptionController::class, 'index']);
        Route::post  ('/',              [SubscriptionController::class, 'store']);
        Route::get   ('/{subscription}',[SubscriptionController::class, 'show']);
        Route::patch ('/{subscription}',[SubscriptionController::class, 'update']);
        Route::delete('/{subscription}',[SubscriptionController::class, 'destroy']);
    });

    /* ──────────────────────────────────────────────────────────────────
       INVOICES
       ────────────────────────────────────────────────────────────────── */
    Route::prefix('invoices')->group(function () {
        Route::get   ('/',         [InvoiceController::class, 'index']);
        Route::post  ('/',         [InvoiceController::class, 'store']);
        Route::get   ('/{invoice}',[InvoiceController::class, 'show']);
        Route::patch ('/{invoice}',[InvoiceController::class, 'update']);
        Route::delete('/{invoice}',[InvoiceController::class, 'destroy']);
    });

    /* ──────────────────────────────────────────────────────────────────
       EXPENSES
       ────────────────────────────────────────────────────────────────── */
    Route::prefix('expenses')->group(function () {
        Route::get   ('/',         [ExpenseController::class, 'index']);
        Route::post  ('/',         [ExpenseController::class, 'store']);
        Route::get   ('/stats',    [ExpenseController::class, 'stats']);
        Route::get   ('/{expense}',[ExpenseController::class, 'show']);
        Route::patch ('/{expense}',[ExpenseController::class, 'update']);
        Route::delete('/{expense}',[ExpenseController::class, 'destroy']);

        /* Approval workflow */
        Route::post('/{expense}/approve', [ExpenseController::class, 'approve']);
        Route::post('/{expense}/reject',  [ExpenseController::class, 'reject']);
    });

    /* ──────────────────────────────────────────────────────────────────
       HOSTEL MANAGEMENT
       ────────────────────────────────────────────────────────────────── */
    Route::prefix('hostel-management')->group(function () {

        /* Hostels */
        Route::get   ('/',                          [HostelManagementController::class, 'index']);
        Route::post  ('/hostels',                   [HostelManagementController::class, 'storeHostel']);
        Route::patch ('/hostels/{hostel}',          [HostelManagementController::class, 'updateHostel']);
        Route::delete('/hostels/{hostel}',          [HostelManagementController::class, 'destroyHostel']);
        Route::post  ('/hostels/{hostel}/archive',  [HostelManagementController::class, 'archiveHostel']);

        /* Rooms */
        Route::post  ('/rooms',              [HostelManagementController::class, 'storeRoom']);
        Route::patch ('/rooms/{room}',       [HostelManagementController::class, 'updateRoom']);
        Route::delete('/rooms/{room}',       [HostelManagementController::class, 'destroyRoom']);
        Route::post  ('/rooms/bulk-store',   [HostelManagementController::class, 'bulkStoreRooms']);
        Route::post  ('/rooms/bulk-destroy', [HostelManagementController::class, 'bulkDestroyRooms']);

        /* Occupants */
        Route::get   ('/occupants',                         [HostelManagementController::class, 'occupants']);
        Route::get   ('/occupants/{occupant}',              [HostelManagementController::class, 'showOccupant']);
        Route::post  ('/occupants/bulk-store',              [HostelManagementController::class, 'bulkStoreOccupants']);
        Route::post  ('/occupants/{occupant}/checkout',     [HostelManagementController::class, 'checkoutOccupant']);

        /* Payments */
        Route::post  ('/occupants/{occupant}/payments',                  [HostelManagementController::class, 'storePayment']);
        Route::delete('/occupants/{occupant}/payments/{payment}',        [HostelManagementController::class, 'destroyPayment']);
    });

    /* Legacy alias used by customer-facing dashboard */
    Route::get('/hostel-bookings', [HostelManagementController::class, 'hostelBookings']);

    /* ──────────────────────────────────────────────────────────────────
       INVENTORY
       ────────────────────────────────────────────────────────────────── */
    Route::prefix('inventory')->group(function () {
        Route::get   ('/',          [InventoryController::class, 'index']);
        Route::post  ('/',          [InventoryController::class, 'store']);
        Route::get   ('/activity',  [InventoryController::class, 'activity']);
        Route::get   ('/{item}',    [InventoryController::class, 'show']);
        Route::patch ('/{item}',    [InventoryController::class, 'update']);
        Route::delete('/{item}',    [InventoryController::class, 'destroy']);

        /* Stock adjustments */
        Route::post('/{item}/adjust', [InventoryController::class, 'adjust']);
    });

    /* ──────────────────────────────────────────────────────────────────
       MENU PRICING
       ────────────────────────────────────────────────────────────────── */
    Route::prefix('menu')->group(function () {
        Route::get   ('/',          [MenuController::class, 'index']);
        Route::post  ('/',          [MenuController::class, 'store']);
        Route::get   ('/{item}',    [MenuController::class, 'show']);
        Route::patch ('/{item}',    [MenuController::class, 'update']);
        Route::delete('/{item}',    [MenuController::class, 'destroy']);
    });

    /* ──────────────────────────────────────────────────────────────────
       PROJECT LEDGER
       ────────────────────────────────────────────────────────────────── */
    Route::prefix('ledger')->group(function () {
        Route::get   ('/',          [LedgerController::class, 'index']);
        Route::post  ('/',          [LedgerController::class, 'store']);
        Route::get   ('/{entry}',   [LedgerController::class, 'show']);
        Route::patch ('/{entry}',   [LedgerController::class, 'update']);
        Route::delete('/{entry}',   [LedgerController::class, 'destroy']);
    });

    /* ──────────────────────────────────────────────────────────────────
       REPORTS
       ────────────────────────────────────────────────────────────────── */
    Route::prefix('reports')->group(function () {
        Route::get('/overview',  [ReportController::class, 'overview']);
        Route::get('/revenue',   [ReportController::class, 'revenue']);
        Route::get('/expenses',  [ReportController::class, 'expenses']);
        Route::get('/operations',[ReportController::class, 'operations']);
        Route::get('/fleet',     [ReportController::class, 'fleet']);
        Route::get('/hostels',   [ReportController::class, 'hostels']);
        Route::get('/invoices',  [ReportController::class, 'invoices']);
    });

    /* ──────────────────────────────────────────────────────────────────
       CAR HIRE
       ────────────────────────────────────────────────────────────────── */
    Route::prefix('car-hire')->group(function () {
        Route::get('/stats', [CarHireController::class, 'stats']);
    });

    Route::prefix('vehicles')->group(function () {
        Route::get   ('/',         [CarHireController::class, 'indexVehicles']);
        Route::post  ('/',         [CarHireController::class, 'storeVehicle']);
        Route::get   ('/{vehicle}',[CarHireController::class, 'showVehicle']);
        Route::patch ('/{vehicle}',[CarHireController::class, 'updateVehicle']);
        Route::delete('/{vehicle}',[CarHireController::class, 'destroyVehicle']);
    });

    Route::prefix('car-bookings')->group(function () {
        Route::get   ('/',             [CarHireController::class, 'indexBookings']);
        Route::post  ('/',             [CarHireController::class, 'storeBooking']);
        Route::get   ('/{booking}',    [CarHireController::class, 'showBooking']);
        Route::patch ('/{booking}/status', [CarHireController::class, 'updateBookingStatus']);
    });

    Route::prefix('vehicle-maintenance')->group(function () {
        Route::get   ('/',              [CarHireController::class, 'indexMaintenance']);
        Route::post  ('/',              [CarHireController::class, 'storeMaintenance']);
        Route::patch ('/{maintenance}', [CarHireController::class, 'updateMaintenance']);
        Route::delete('/{maintenance}', [CarHireController::class, 'destroyMaintenance']);
    });

    Route::prefix('vehicle-issues')->group(function () {
        Route::get   ('/',          [CarHireController::class, 'indexIssues']);
        Route::post  ('/',          [CarHireController::class, 'storeIssue']);
        Route::patch ('/{issue}',   [CarHireController::class, 'updateIssue']);
        Route::delete('/{issue}',   [CarHireController::class, 'destroyIssue']);
    });

    Route::get('/vehicle-logs', [CarHireController::class, 'indexLogs']);
});