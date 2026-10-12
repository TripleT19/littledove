<?php

use App\Http\Controllers\Api\{
    AuthController,
    CarHireController,
    DailySheetController,
    ExpenseController,
    HostelController,
    HostelManagementController,
    InventoryController,
    InvoiceController,
    MenuItemController,
    OrderController,
    OutletController,
    ProfileController,
    SubscriptionController,
    SubscriptionPriceController,
    UserController,
    VehicleController,
};
use Illuminate\Support\Facades\Route;

/*
|═══════════════════════════════════════════════════════════════════════════
| LITTLE DOVE — API ROUTES
|═══════════════════════════════════════════════════════════════════════════
|
| Public routes: login, activation, password reset.
| Authenticated routes: Sanctum bearer token required.
|
| Role hierarchy (enforced via `role` middleware):
|   admin · coo · manager · chef · baker · driver · customer
|
*/

/* ══════════════════════════════════════════════════════════════════════════
   PUBLIC ROUTES — no authentication required
   ══════════════════════════════════════════════════════════════════════════ */

/* ─────────────── Login ─────────────── */
Route::post('/auth/login', [AuthController::class, 'login']);

/* ─────────────── Account Activation (via emailed link) ─────────────── */
Route::post('/auth/activate',        [AuthController::class, 'activate']);
Route::get('/auth/check-activation', [AuthController::class, 'checkActivation']);

/* ─────────────── Forgot / Reset Password (via emailed link) ─────────────── */
Route::post('/auth/forgot-password',   [AuthController::class, 'forgotPassword']);
Route::post('/auth/check-reset-token', [AuthController::class, 'checkResetToken']);
Route::post('/auth/reset-password',    [AuthController::class, 'resetPassword']);

/* ══════════════════════════════════════════════════════════════════════════
   AUTHENTICATED ROUTES — Sanctum
   ══════════════════════════════════════════════════════════════════════════ */
Route::middleware('auth:sanctum')->group(function () {

    /* ══════════════════════════════════════════════════════════════════════
       AUTH — session management
       ══════════════════════════════════════════════════════════════════════ */
    Route::get('/auth/me',               [AuthController::class, 'me']);
    Route::post('/auth/logout',          [AuthController::class, 'logout']);
    Route::post('/auth/change-password', [AuthController::class, 'changePassword']);

    /* ══════════════════════════════════════════════════════════════════════
       PROFILE — self-service
       ══════════════════════════════════════════════════════════════════════ */
    Route::get('/profile',           [ProfileController::class, 'show']);
    Route::patch('/profile',         [ProfileController::class, 'update']);
    Route::post('/profile/password', [ProfileController::class, 'changePassword']);

    /* ══════════════════════════════════════════════════════════════════════
       OUTLETS — everyone reads
       ══════════════════════════════════════════════════════════════════════ */
    Route::get('/outlets', [OutletController::class, 'index']);

    /* ══════════════════════════════════════════════════════════════════════
       MENU PRICING
       ══════════════════════════════════════════════════════════════════════ */
    Route::get('/menu-items', [MenuItemController::class, 'index']);

    Route::middleware('role:admin,coo,manager')->group(function () {
        Route::post('/menu-items',              [MenuItemController::class, 'store']);
        Route::get('/menu-items/{menuItem}',    [MenuItemController::class, 'show']);
        Route::patch('/menu-items/{menuItem}',  [MenuItemController::class, 'update']);
        Route::delete('/menu-items/{menuItem}', [MenuItemController::class, 'destroy']);
    });

    /* ══════════════════════════════════════════════════════════════════════
       INVENTORY
       ══════════════════════════════════════════════════════════════════════ */
    Route::get('/inventory',          [InventoryController::class, 'index']);
    Route::get('/inventory/activity', [InventoryController::class, 'activity']);

    Route::middleware('role:admin,coo,manager')->group(function () {
        Route::post('/inventory',                        [InventoryController::class, 'store']);
        Route::patch('/inventory/{inventoryItem}',       [InventoryController::class, 'update']);
        Route::post('/inventory/{inventoryItem}/adjust', [InventoryController::class, 'adjust']);
        Route::delete('/inventory/{inventoryItem}',      [InventoryController::class, 'destroy']);
    });

    /* ══════════════════════════════════════════════════════════════════════
       EXPENSES — outlet spending tracker
       ══════════════════════════════════════════════════════════════════════ */
    Route::middleware('role:admin,coo,manager')->group(function () {
        Route::get('/expenses',              [ExpenseController::class, 'index']);
        Route::get('/expenses/meta',         [ExpenseController::class, 'meta']);
        Route::get('/expenses/stats',        [ExpenseController::class, 'stats']);

        Route::post('/expenses',             [ExpenseController::class, 'store']);
        Route::post('/expenses/bulk-store',  [ExpenseController::class, 'bulkStore']);

        Route::patch('/expenses/{expense}',  [ExpenseController::class, 'update']);
        Route::delete('/expenses/{expense}', [ExpenseController::class, 'destroy']);

        Route::post('/expenses/{expense}/approve',        [ExpenseController::class, 'approve']);
        Route::post('/expenses/{expense}/reject',         [ExpenseController::class, 'reject']);
        Route::post('/expenses/{expense}/log-occurrence', [ExpenseController::class, 'logOccurrence']);

        Route::post('/expenses/bulk-destroy', [ExpenseController::class, 'bulkDestroy']);
    });

    /* ══════════════════════════════════════════════════════════════════════
       DAILY SHEETS — two-phase workflow + escalation
       ══════════════════════════════════════════════════════════════════════ */
    Route::middleware('role:admin,coo,manager,chef,baker')->group(function () {
        Route::get('/daily-sheets',                        [DailySheetController::class, 'index']);
        Route::get('/daily-sheets/opening',                [DailySheetController::class, 'opening']);
        Route::post('/daily-sheets',                       [DailySheetController::class, 'store']);
        Route::get('/daily-sheets/{dailySheet}',           [DailySheetController::class, 'show']);
        Route::patch('/daily-sheets/{dailySheet}',         [DailySheetController::class, 'update']);
        Route::post('/daily-sheets/{dailySheet}/close',    [DailySheetController::class, 'close']);
        Route::post('/daily-sheets/{dailySheet}/reopen',   [DailySheetController::class, 'reopen']);
        Route::post('/daily-sheets/{dailySheet}/escalate', [DailySheetController::class, 'escalate']);
        Route::delete('/daily-sheets/{dailySheet}',        [DailySheetController::class, 'destroy']);
    });

    /* ─────────── Daily sheet approval chain ─────────── */
    Route::middleware('role:admin,coo,manager')->group(function () {
        Route::post('/daily-sheets/{dailySheet}/check',    [DailySheetController::class, 'check']);
        Route::post('/daily-sheets/{dailySheet}/approve',  [DailySheetController::class, 'approve']);
        Route::post('/daily-sheets/{dailySheet}/reject',   [DailySheetController::class, 'reject']);
        Route::post('/daily-sheets/{dailySheet}/override', [DailySheetController::class, 'override']);
    });

    /* ══════════════════════════════════════════════════════════════════════
       ORDERS
       ══════════════════════════════════════════════════════════════════════ */
    Route::get('/orders',                  [OrderController::class, 'index']);
    Route::post('/orders',                 [OrderController::class, 'store']);
    Route::get('/orders/{order}',          [OrderController::class, 'show']);
    Route::patch('/orders/{order}/status', [OrderController::class, 'updateStatus']);

    /* ══════════════════════════════════════════════════════════════════════
       MEAL SUBSCRIPTIONS
       ══════════════════════════════════════════════════════════════════════ */
    Route::get('/subscriptions',                [SubscriptionController::class, 'index']);
    Route::get('/subscriptions/plans',          [SubscriptionController::class, 'plans']);
    Route::post('/subscriptions',               [SubscriptionController::class, 'store']);
    Route::get('/subscriptions/{subscription}', [SubscriptionController::class, 'show']);

    Route::middleware('role:admin,coo,manager')->group(function () {
        Route::patch('/subscriptions/{subscription}/status', [SubscriptionController::class, 'updateStatus']);
        Route::delete('/subscriptions/{subscription}',       [SubscriptionController::class, 'destroy']);
    });

    /* ─────────── Subscription Pricing (per café) ─────────── */
    Route::get('/subscription-prices', [SubscriptionPriceController::class, 'index']);

    Route::middleware('role:admin,coo,manager')->group(function () {
        Route::post('/subscription-prices', [SubscriptionPriceController::class, 'upsert']);
    });

    /* ══════════════════════════════════════════════════════════════════════
       INVOICES — billing + partial payments
       ══════════════════════════════════════════════════════════════════════ */
    Route::middleware('role:admin,coo,manager')->group(function () {
        Route::get('/invoices',                                 [InvoiceController::class, 'index']);
        Route::get('/invoices/next-number',                     [InvoiceController::class, 'nextNumber']);
        Route::get('/invoices/stats',                           [InvoiceController::class, 'stats']);
        Route::post('/invoices',                                [InvoiceController::class, 'store']);
        Route::get('/invoices/{invoice}',                       [InvoiceController::class, 'show']);
        Route::patch('/invoices/{invoice}',                     [InvoiceController::class, 'update']);
        Route::patch('/invoices/{invoice}/status',              [InvoiceController::class, 'updateStatus']);
        Route::post('/invoices/{invoice}/payments',             [InvoiceController::class, 'recordPayment']);
        Route::delete('/invoices/{invoice}/payments/{payment}', [InvoiceController::class, 'deletePayment']);
        Route::delete('/invoices/{invoice}',                    [InvoiceController::class, 'destroy']);
    });

    /* ══════════════════════════════════════════════════════════════════════
       HOSTELS — student-facing booking flow
       ══════════════════════════════════════════════════════════════════════ */
    Route::get('/hostels',         [HostelController::class, 'index']);
    Route::get('/rooms',           [HostelController::class, 'rooms']);
    Route::get('/hostel-bookings', [HostelController::class, 'bookings']);
    Route::post('/hostel-bookings',[HostelController::class, 'store']);
    Route::patch('/hostel-bookings/{hostelBooking}/status', [HostelController::class, 'updateStatus']);
    Route::delete('/hostel-bookings/{hostelBooking}',       [HostelController::class, 'destroy']);

    /* ══════════════════════════════════════════════════════════════════════
       HOSTEL MANAGEMENT — admin / COO / manager
       ══════════════════════════════════════════════════════════════════════ */
    Route::middleware('role:admin,coo,manager')->group(function () {

        /* Overview */
        Route::get('/hostel-management', [HostelManagementController::class, 'index']);

        /* Hostels */
        Route::post('/hostel-management/hostels',                  [HostelManagementController::class, 'storeHostel']);
        Route::patch('/hostel-management/hostels/{hostel}',        [HostelManagementController::class, 'updateHostel']);
        Route::post('/hostel-management/hostels/{hostel}/archive', [HostelManagementController::class, 'archiveHostel']);
        Route::delete('/hostel-management/hostels/{hostel}',       [HostelManagementController::class, 'destroyHostel']);

        /* Rooms — single */
        Route::post('/hostel-management/rooms',          [HostelManagementController::class, 'storeRoom']);
        Route::patch('/hostel-management/rooms/{room}',  [HostelManagementController::class, 'updateRoom']);
        Route::delete('/hostel-management/rooms/{room}', [HostelManagementController::class, 'destroyRoom']);

        /* Rooms — bulk */
        Route::post('/hostel-management/rooms/bulk-store',   [HostelManagementController::class, 'bulkStoreRooms']);
        Route::post('/hostel-management/rooms/bulk-destroy', [HostelManagementController::class, 'bulkDestroyRooms']);

        /* Occupants */
        Route::get('/hostel-management/occupants',                       [HostelManagementController::class, 'occupants']);
        Route::post('/hostel-management/occupants',                      [HostelManagementController::class, 'storeOccupant']);
        Route::post('/hostel-management/occupants/bulk-store',           [HostelManagementController::class, 'storeOccupantsBulk']);
        Route::get('/hostel-management/occupants/{occupancy}',           [HostelManagementController::class, 'occupantDetail']);
        Route::post('/hostel-management/occupants/{occupancy}/checkout', [HostelManagementController::class, 'checkout']);

        /* Payments */
        Route::post('/hostel-management/occupants/{occupancy}/payments',             [HostelManagementController::class, 'storePayment']);
        Route::delete('/hostel-management/occupants/{occupancy}/payments/{payment}', [HostelManagementController::class, 'deletePayment']);
    });

    /* ══════════════════════════════════════════════════════════════════════
       VEHICLES & CAR HIRE
       ─────────────────────────────────────────────────────────────────────
       Reads are open to all authenticated users.
       Writes and management are admin / COO / manager only.
       ══════════════════════════════════════════════════════════════════════ */

    /* ── Vehicles — read ────────────────────────────────── */
    Route::get('/vehicles',      [CarHireController::class, 'vehicles']);

    /* ── Bookings — read ────────────────────────────────── */
    Route::get('/car-bookings',  [CarHireController::class, 'index']);
    Route::post('/car-bookings', [CarHireController::class, 'store']);
    Route::patch('/car-bookings/{carBooking}/status', [CarHireController::class, 'updateStatus']);

    /* ── Management routes — admin / COO / manager ──────── */
    Route::middleware('role:admin,coo,manager')->group(function () {

        /* Stats */
        Route::get('/car-hire/stats', [CarHireController::class, 'stats']);

        /* Vehicles — CRUD */
        Route::post('/vehicles',             [CarHireController::class, 'storeVehicle']);
        Route::patch('/vehicles/{vehicle}',  [CarHireController::class, 'updateVehicle']);
        Route::delete('/vehicles/{vehicle}', [CarHireController::class, 'destroyVehicle']);

        /* Maintenance */
        Route::get('/vehicle-maintenance',                  [CarHireController::class, 'maintenance']);
        Route::post('/vehicle-maintenance',                 [CarHireController::class, 'storeMaintenance']);
        Route::patch('/vehicle-maintenance/{maintenance}',  [CarHireController::class, 'updateMaintenance']);
        Route::delete('/vehicle-maintenance/{maintenance}', [CarHireController::class, 'destroyMaintenance']);

        /* Issues */
        Route::get('/vehicle-issues',              [CarHireController::class, 'issues']);
        Route::post('/vehicle-issues',             [CarHireController::class, 'storeIssue']);
        Route::patch('/vehicle-issues/{issue}',    [CarHireController::class, 'updateIssue']);
        Route::delete('/vehicle-issues/{issue}',   [CarHireController::class, 'destroyIssue']);

        /* Activity log */
        Route::get('/vehicle-logs', [CarHireController::class, 'logs']);
    });

    /* ══════════════════════════════════════════════════════════════════════
       USER MANAGEMENT — admin only
       ══════════════════════════════════════════════════════════════════════ */
    Route::middleware('role:admin')->group(function () {
        Route::get('/users',                         [UserController::class, 'index']);
        Route::post('/users',                        [UserController::class, 'store']);
        Route::patch('/users/{user}',                [UserController::class, 'update']);
        Route::delete('/users/{user}',               [UserController::class, 'destroy']);
        Route::post('/users/{user}/reset-password',  [UserController::class, 'resetPassword']);
        Route::post('/users/{user}/send-activation', [UserController::class, 'sendActivation']);
    });
});