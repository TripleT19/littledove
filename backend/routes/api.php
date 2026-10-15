<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CarHireController;
use App\Http\Controllers\Api\DailySheetController;
use App\Http\Controllers\Api\ExpenseController;
use App\Http\Controllers\Api\HostelController;
use App\Http\Controllers\Api\HostelManagementController;
use App\Http\Controllers\Api\InventoryController;
use App\Http\Controllers\Api\InvoiceController;
use App\Http\Controllers\Api\LedgerController;
use App\Http\Controllers\Api\MenuItemController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\OrderController;
use App\Http\Controllers\Api\OutletController;
use App\Http\Controllers\Api\ProfileController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\SubscriptionController;
use App\Http\Controllers\Api\SubscriptionPriceController;
use App\Http\Controllers\Api\UserController;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\WebsiteContentController;
use App\Http\Controllers\Api\PublicHostelController;
use App\Http\Controllers\Api\PublicInquiryController;
use App\Http\Controllers\Api\PublicOutletController;

/* ══════════════════════════════════════════════════════════════════════
   PUBLIC — AUTHENTICATION
   ══════════════════════════════════════════════════════════════════════ */
Route::prefix('auth')->group(function () {
    Route::post('/login',             [AuthController::class, 'login']);
    Route::post('/forgot-password',   [AuthController::class, 'forgotPassword']);
    Route::post('/check-reset-token', [AuthController::class, 'checkResetToken']);
    Route::post('/reset-password',    [AuthController::class, 'resetPassword']);
    Route::post('/check-activation',  [AuthController::class, 'checkActivation']);
    Route::post('/activate',          [AuthController::class, 'activate']);
});

/* ══════════════════════════════════════════════════════════════════
   PUBLIC — no authentication, rate-limited
   ══════════════════════════════════════════════════════════════════ */
    Route::prefix('public')
        ->middleware('throttle:60,1')
        ->group(function () {
            // Hostels
            Route::get('/hostels',            [PublicHostelController::class, 'index']);
            Route::get('/hostels/{slug}',     [PublicHostelController::class, 'show']);

            Route::get ('/outlets',                 [PublicOutletController::class, 'index']);
            Route::get ('/outlets/{slug}',          [PublicOutletController::class, 'show']);
            Route::get ('/outlets/{slug}/menu',     [PublicOutletController::class, 'menu']);

            Route::post('/hostel-bookings',          [PublicInquiryController::class, 'bookHostel']);
            Route::post('/hostel-bookings/lookup',   [PublicInquiryController::class, 'lookupBooking']);
            Route::get ('/hostel-bookings/t/{token}',[PublicInquiryController::class, 'showBookingByToken']);
            Route::post('/hostel-bookings/resend',   [PublicInquiryController::class, 'resendBookingEmail']);

            // Inquiries / bookings
            Route::post('/inquiries',         [PublicInquiryController::class, 'store']);
            Route::post('/hostel-bookings',   [PublicInquiryController::class, 'bookHostel']);
            Route::post('/meal-plan-inquiry', [PublicInquiryController::class, 'mealPlan']);
        });
/* ══════════════════════════════════════════════════════════════════════
   PROTECTED — requires a valid Sanctum token
   ══════════════════════════════════════════════════════════════════════ */
Route::middleware('auth:sanctum')->group(function () {

    /* ── AUTH ─────────────────────────────────────────────────────── */
    Route::prefix('auth')->group(function () {
        Route::get ('/me',              [AuthController::class, 'me']);
        Route::post('/logout',          [AuthController::class, 'logout']);
        Route::post('/change-password', [AuthController::class, 'changePassword']);
    });

    /* ── PROFILE ──────────────────────────────────────────────────── */
    Route::prefix('profile')->group(function () {
        Route::get  ('/',                [ProfileController::class, 'show']);
        Route::patch('/',                [ProfileController::class, 'update']);
        Route::post ('/change-password', [ProfileController::class, 'changePassword']);
    });

    /* ── NOTIFICATIONS ────────────────────────────────────────────── */
    Route::prefix('notifications')->group(function () {
        Route::get   ('/',             [NotificationController::class, 'index']);
        Route::get   ('/unread-count', [NotificationController::class, 'unreadCount']);
        Route::post  ('/read-all',     [NotificationController::class, 'markAllRead']);
        Route::post  ('/{id}/read',    [NotificationController::class, 'markRead']);
        Route::delete('/{id}',         [NotificationController::class, 'destroy']);
    });

    /* ── USERS (admin only) ───────────────────────────────────────── */
    Route::middleware('role:admin')->group(function () {
        Route::get   ('/users',                        [UserController::class, 'index']);
        Route::post  ('/users',                        [UserController::class, 'store']);
        Route::patch ('/users/{user}',                 [UserController::class, 'update']);
        Route::delete('/users/{user}',                 [UserController::class, 'destroy']);
        Route::post  ('/users/{user}/reset-password',  [UserController::class, 'resetPassword']);
        Route::post  ('/users/{user}/send-activation', [UserController::class, 'sendActivation']);
    });

    /* ── OUTLETS ──────────────────────────────────────────────────── */
    Route::get('/outlets', [OutletController::class, 'index']);

    /* ═══════════════════════════════════════════════════════════════
       DAILY SHEETS
       ═══════════════════════════════════════════════════════════════ */
Route::prefix('daily-sheets')->group(function () {

    /* Static — MUST come before wildcards */
    Route::get ('/opening', [DailySheetController::class, 'opening']);
    Route::post('/opening', [DailySheetController::class, 'opening']);

    /* Collection */
    Route::get ('/', [DailySheetController::class, 'index']);
    Route::post('/', [DailySheetController::class, 'store']);

    /* Single resource */
    Route::get   ('/{dailySheet}', [DailySheetController::class, 'show'])   ->whereNumber('dailySheet');
    Route::patch ('/{dailySheet}', [DailySheetController::class, 'update']) ->whereNumber('dailySheet');
    Route::delete('/{dailySheet}', [DailySheetController::class, 'destroy'])->whereNumber('dailySheet');

    /* Actions */
    Route::post('/{dailySheet}/close',    [DailySheetController::class, 'close'])   ->whereNumber('dailySheet');
    Route::post('/{dailySheet}/reopen',   [DailySheetController::class, 'reopen'])  ->whereNumber('dailySheet');
    Route::post('/{dailySheet}/check',    [DailySheetController::class, 'check'])   ->whereNumber('dailySheet');
    Route::post('/{dailySheet}/approve',  [DailySheetController::class, 'approve']) ->whereNumber('dailySheet');
    Route::post('/{dailySheet}/reject',   [DailySheetController::class, 'reject'])  ->whereNumber('dailySheet');
    Route::post('/{dailySheet}/escalate', [DailySheetController::class, 'escalate'])->whereNumber('dailySheet');
    Route::post('/{dailySheet}/override', [DailySheetController::class, 'override'])->whereNumber('dailySheet');
});

    /* ═══════════════════════════════════════════════════════════════
       ORDERS
       ═══════════════════════════════════════════════════════════════ */
    Route::prefix('orders')->group(function () {
        Route::get  ('/',                [OrderController::class, 'index']);
        Route::post ('/',                [OrderController::class, 'store']);
        Route::patch('/{order}/status',  [OrderController::class, 'updateStatus']);
    });

    /* ═══════════════════════════════════════════════════════════════
       SUBSCRIPTIONS
       ═══════════════════════════════════════════════════════════════ */
    Route::prefix('subscriptions')->group(function () {
        Route::get('/plans', [SubscriptionController::class, 'plans']);

        Route::get ('/', [SubscriptionController::class, 'index']);
        Route::post('/', [SubscriptionController::class, 'store']);

        Route::get   ('/{subscription}',        [SubscriptionController::class, 'show']);
        Route::delete('/{subscription}',        [SubscriptionController::class, 'destroy']);
        Route::patch ('/{subscription}/status', [SubscriptionController::class, 'updateStatus']);

        Route::post  ('/{subscription}/payments',           [SubscriptionController::class, 'topUp']);
        Route::delete('/{subscription}/payments/{payment}', [SubscriptionController::class, 'deletePayment']);
        Route::post  ('/{subscription}/change-plan',        [SubscriptionController::class, 'changePlan']);
        Route::post  ('/{subscription}/refund',             [SubscriptionController::class, 'refund']);
    });

    /* ═══════════════════════════════════════════════════════════════
       SUBSCRIPTION PRICES
       ─────────────────────────────────────────────────────────────────
       POST /subscription-prices and POST /subscription-prices/upsert
       both map to `upsert`. The root POST is what the frontend calls.
       ═══════════════════════════════════════════════════════════════ */
    Route::prefix('subscription-prices')->group(function () {
        Route::get ('/',       [SubscriptionPriceController::class, 'index']);
        Route::post('/',       [SubscriptionPriceController::class, 'upsert']);
        Route::post('/upsert', [SubscriptionPriceController::class, 'upsert']);
        Route::get ('/debug',  [SubscriptionPriceController::class, 'debug']);
    });

    /* ═══════════════════════════════════════════════════════════════
       INVOICES
       ═══════════════════════════════════════════════════════════════ */
    Route::prefix('invoices')->group(function () {
        Route::get('/next-number', [InvoiceController::class, 'nextNumber']);

        Route::get ('/', [InvoiceController::class, 'index']);
        Route::post('/', [InvoiceController::class, 'store']);

        Route::get   ('/{invoice}', [InvoiceController::class, 'show']);
        Route::patch ('/{invoice}', [InvoiceController::class, 'update']);
        Route::delete('/{invoice}', [InvoiceController::class, 'destroy']);

        Route::post  ('/{invoice}/status',             [InvoiceController::class, 'updateStatus']);
        Route::post  ('/{invoice}/payments',           [InvoiceController::class, 'recordPayment']);
        Route::delete('/{invoice}/payments/{payment}', [InvoiceController::class, 'deletePayment']);
    });

    /* ═══════════════════════════════════════════════════════════════
       EXPENSES
       ═══════════════════════════════════════════════════════════════ */
    Route::prefix('expenses')->group(function () {
        Route::get ('/meta',         [ExpenseController::class, 'meta']);
        Route::get ('/stats',        [ExpenseController::class, 'stats']);
        Route::post('/bulk-store',   [ExpenseController::class, 'bulkStore']);
        Route::post('/bulk-destroy', [ExpenseController::class, 'bulkDestroy']);

        Route::get ('/', [ExpenseController::class, 'index']);
        Route::post('/', [ExpenseController::class, 'store']);

        Route::get   ('/{expense}', [ExpenseController::class, 'show']);
        Route::patch ('/{expense}', [ExpenseController::class, 'update']);
        Route::delete('/{expense}', [ExpenseController::class, 'destroy']);

        Route::post('/{expense}/approve',        [ExpenseController::class, 'approve']);
        Route::post('/{expense}/reject',         [ExpenseController::class, 'reject']);
        Route::post('/{expense}/log-occurrence', [ExpenseController::class, 'logOccurrence']);
    });

    /* ═══════════════════════════════════════════════════════════════
       HOSTEL MANAGEMENT
       ═══════════════════════════════════════════════════════════════ */
    Route::prefix('hostel-management')->group(function () {

        /* ── Static — declared before wildcards ── */
        Route::get ('/occupants',                   [HostelManagementController::class, 'occupants']);
        Route::post('/occupants/bulk-store',        [HostelManagementController::class, 'storeOccupantsBulk']);
        Route::post('/occupants/bulk-payment-start',[HostelManagementController::class, 'bulkSetPaymentStart']);
        Route::post('/rooms/bulk-store',            [HostelManagementController::class, 'bulkStoreRooms']);
        Route::post('/rooms/bulk-destroy',          [HostelManagementController::class, 'bulkDestroyRooms']);

        /* ── Root collection = hostels ── */
        Route::get ('/', [HostelManagementController::class, 'index']);

        /* ── Hostels ── */
        Route::post  ('/hostels',                  [HostelManagementController::class, 'storeHostel']);
        Route::patch ('/hostels/{hostel}',         [HostelManagementController::class, 'updateHostel']);
        Route::delete('/hostels/{hostel}',         [HostelManagementController::class, 'destroyHostel']);
        Route::post  ('/hostels/{hostel}/archive', [HostelManagementController::class, 'archiveHostel']);

        /* ── Rooms — single ── */
        Route::post  ('/rooms',        [HostelManagementController::class, 'storeRoom']);
        Route::patch ('/rooms/{room}', [HostelManagementController::class, 'updateRoom']);
        Route::delete('/rooms/{room}', [HostelManagementController::class, 'destroyRoom']);

        /* ── Occupants — detail ── */
        Route::get ('/occupants/{occupancy}', [HostelManagementController::class, 'occupantDetail']);

        /* ── Occupants — actions ── */
        Route::post  ('/occupants/{occupancy}/checkout', [HostelManagementController::class, 'checkout']);
        Route::post  ('/occupants/{occupancy}/payments', [HostelManagementController::class, 'storePayment']);
        Route::delete(
            '/occupants/{occupancy}/payments/{payment}',
            [HostelManagementController::class, 'deletePayment']
        );
    });

    /* Legacy alias used by the customer dashboard */
    Route::get('/hostel-bookings', [HostelController::class, 'bookings']);

    /* ═══════════════════════════════════════════════════════════════
       INVENTORY
       ═══════════════════════════════════════════════════════════════ */
    Route::prefix('inventory')->group(function () {
        Route::get('/activity', [InventoryController::class, 'activity']);

        Route::get ('/', [InventoryController::class, 'index']);
        Route::post('/', [InventoryController::class, 'store']);

        Route::get   ('/{inventoryItem}', [InventoryController::class, 'show']);
        Route::patch ('/{inventoryItem}', [InventoryController::class, 'update']);
        Route::delete('/{inventoryItem}', [InventoryController::class, 'destroy']);

        Route::post('/{inventoryItem}/adjust', [InventoryController::class, 'adjust']);
    });

    /* ═══════════════════════════════════════════════════════════════
       MENU
       ═══════════════════════════════════════════════════════════════ */
Route::prefix('menu-items')->group(function () {
    Route::get   ('/',       [MenuItemController::class, 'index']);
    Route::post  ('/',       [MenuItemController::class, 'store']);
    Route::patch ('/{item}', [MenuItemController::class, 'update']);
    Route::delete('/{item}', [MenuItemController::class, 'destroy']);
});

    /* ═══════════════════════════════════════════════════════════════
       PROJECT LEDGER
       ═══════════════════════════════════════════════════════════════ */
    Route::prefix('ledger')->group(function () {
        Route::get('/stats', [LedgerController::class, 'stats']);

        /* Projects */
        Route::prefix('projects')->group(function () {
            Route::get   ('/',          [LedgerController::class, 'projects']);
            Route::post  ('/',          [LedgerController::class, 'storeProject']);
            Route::patch ('/{project}', [LedgerController::class, 'updateProject']);
            Route::delete('/{project}', [LedgerController::class, 'destroyProject']);
        });

        /* Contractors */
        Route::prefix('contractors')->group(function () {
            Route::get   ('/',             [LedgerController::class, 'contractors']);
            Route::post  ('/',             [LedgerController::class, 'storeContractor']);
            Route::patch ('/{contractor}', [LedgerController::class, 'updateContractor']);
            Route::delete('/{contractor}', [LedgerController::class, 'destroyContractor']);

            Route::get('/{contractor}/statement', [LedgerController::class, 'statement']);
        });

        /* Work entries */
        Route::prefix('work-entries')->group(function () {
            Route::get   ('/',        [LedgerController::class, 'workEntries']);
            Route::post  ('/',        [LedgerController::class, 'storeWorkEntry']);
            Route::patch ('/{entry}', [LedgerController::class, 'updateWorkEntry']);
            Route::delete('/{entry}', [LedgerController::class, 'destroyWorkEntry']);
        });

        /* Payments */
        Route::prefix('payments')->group(function () {
            Route::get   ('/',          [LedgerController::class, 'payments']);
            Route::post  ('/',          [LedgerController::class, 'storePayment']);
            Route::patch ('/{payment}', [LedgerController::class, 'updatePayment']);
            Route::delete('/{payment}', [LedgerController::class, 'destroyPayment']);
        });
    });

    /* ═══════════════════════════════════════════════════════════════
       REPORTS + EXPORTS
       ═══════════════════════════════════════════════════════════════ */
    Route::prefix('reports')->group(function () {
        Route::get ('/meta',     [ReportController::class, 'meta']);
        Route::post('/preview',  [ReportController::class, 'preview']);
        Route::post('/download', [ReportController::class, 'download']);
        Route::get ('/history',  [ReportController::class, 'history']);
    });

    Route::prefix('website-content')->group(function () {
        /* Hostels */
        Route::get   ('/hostels',                            [WebsiteContentController::class, 'hostels']);
        Route::patch ('/hostels/{hostel}',                   [WebsiteContentController::class, 'updateHostel']);
        Route::post  ('/hostels/{hostel}/images',            [WebsiteContentController::class, 'uploadHostelImage']);
        Route::patch ('/hostels/{hostel}/images/{image}',    [WebsiteContentController::class, 'updateHostelImage']);
        Route::delete('/hostels/{hostel}/images/{image}',    [WebsiteContentController::class, 'deleteHostelImage']);
        Route::post  ('/hostels/{hostel}/images/reorder',    [WebsiteContentController::class, 'reorderHostelImages']);

        /* Outlets */
        Route::get   ('/outlets',                            [WebsiteContentController::class, 'outlets']);
        Route::patch ('/outlets/{outlet}',                   [WebsiteContentController::class, 'updateOutlet']);
        Route::post  ('/outlets/{outlet}/image',             [WebsiteContentController::class, 'uploadOutletImage']);
        Route::post  ('/outlets/{outlet}/gallery/delete',    [WebsiteContentController::class, 'deleteOutletGalleryImage']);

        /* Menu */
        Route::get   ('/outlets/{outlet}/menu',              [WebsiteContentController::class, 'menu']);
        Route::post  ('/outlets/{outlet}/categories',        [WebsiteContentController::class, 'storeCategory']);
        Route::patch ('/categories/{category}',              [WebsiteContentController::class, 'updateCategory']);
        Route::delete('/categories/{category}',              [WebsiteContentController::class, 'destroyCategory']);

        Route::post  ('/outlets/{outlet}/menu-items',        [WebsiteContentController::class, 'storeMenuItem']);
        Route::patch ('/menu-items/{item}',                  [WebsiteContentController::class, 'updateMenuItem']);
        Route::delete('/menu-items/{item}',                  [WebsiteContentController::class, 'destroyMenuItem']);
        Route::post  ('/menu-items/{item}/image',            [WebsiteContentController::class, 'uploadMenuItemImage']);

        /* Testimonials */
        Route::get   ('/testimonials',                       [WebsiteContentController::class, 'testimonials']);
        Route::post  ('/testimonials',                       [WebsiteContentController::class, 'storeTestimonial']);
        Route::patch ('/testimonials/{testimonial}',         [WebsiteContentController::class, 'updateTestimonial']);
        Route::delete('/testimonials/{testimonial}',         [WebsiteContentController::class, 'destroyTestimonial']);

        /* Settings */
        Route::get   ('/settings',                           [WebsiteContentController::class, 'settings']);
        Route::post  ('/settings',                           [WebsiteContentController::class, 'updateSettings']);
    });
        /* ═══════════════════════════════════════════════════════════════
       CAR HIRE
       ═══════════════════════════════════════════════════════════════ */
    Route::prefix('car-hire')->group(function () {
        Route::get('/stats', [CarHireController::class, 'stats']);
    });

    Route::prefix('vehicles')->group(function () {
        Route::get   ('/',          [CarHireController::class, 'vehicles']);
        Route::post  ('/',          [CarHireController::class, 'storeVehicle']);
        Route::patch ('/{vehicle}', [CarHireController::class, 'updateVehicle']);
        Route::delete('/{vehicle}', [CarHireController::class, 'destroyVehicle']);
    });

    Route::prefix('car-bookings')->group(function () {
        Route::get  ('/',                    [CarHireController::class, 'index']);
        Route::post ('/',                    [CarHireController::class, 'store']);
        Route::patch('/{carBooking}/status', [CarHireController::class, 'updateStatus']);
    });

    Route::prefix('vehicle-maintenance')->group(function () {
        Route::get   ('/',              [CarHireController::class, 'maintenance']);
        Route::post  ('/',              [CarHireController::class, 'storeMaintenance']);
        Route::patch ('/{maintenance}', [CarHireController::class, 'updateMaintenance']);
        Route::delete('/{maintenance}', [CarHireController::class, 'destroyMaintenance']);
    });

    Route::prefix('vehicle-issues')->group(function () {
        Route::get   ('/',        [CarHireController::class, 'issues']);
        Route::post  ('/',        [CarHireController::class, 'storeIssue']);
        Route::patch ('/{issue}', [CarHireController::class, 'updateIssue']);
        Route::delete('/{issue}', [CarHireController::class, 'destroyIssue']);
    });

    Route::get('/vehicle-logs', [CarHireController::class, 'logs']);
});