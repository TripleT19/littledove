<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        // Users with roles
        // Schema::create('users', function (Blueprint $table) {
        //     $table->id();
        //     $table->string('full_name');
        //     $table->string('email')->unique();
        //     $table->string('phone')->nullable();
        //     $table->string('password');
        //     $table->enum('role', ['admin','coo','manager','chef','baker','driver','customer'])
        //           ->default('customer');
        //     $table->foreignId('outlet_id')->nullable();
        //     $table->boolean('is_active')->default(true);
        //     $table->rememberToken();
        //     $table->timestamps();
        // });

        // Service outlets
        Schema::create('outlets', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->enum('type', ['cafe','restaurant','bakery','hostel','car_hire']);
            $table->string('campus')->nullable();
            $table->string('location')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        // Menu items
        Schema::create('menu_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('outlet_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->string('category');
            $table->decimal('price', 10, 2);
            $table->decimal('cost_price', 10, 2);
            $table->boolean('is_available')->default(true);
            $table->timestamps();
        });

        // Orders
        Schema::create('orders', function (Blueprint $table) {
            $table->id();
            $table->string('order_no')->unique();
            $table->foreignId('user_id')->constrained();
            $table->foreignId('outlet_id')->constrained();
            $table->enum('order_type', ['takeaway','dine_in','delivery'])->default('takeaway');
            $table->enum('status', ['pending','preparing','ready','completed','cancelled'])->default('pending');
            $table->enum('payment_status', ['unpaid','paid','refunded'])->default('unpaid');
            $table->decimal('total', 10, 2)->default(0);
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        Schema::create('order_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained()->cascadeOnDelete();
            $table->foreignId('menu_item_id')->constrained();
            $table->integer('quantity');
            $table->decimal('unit_price', 10, 2);
            $table->decimal('subtotal', 10, 2);
            $table->timestamps();
        });

        // Meal subscriptions
        Schema::create('subscriptions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained();
            $table->foreignId('outlet_id')->constrained();
            $table->string('plan_name');
            $table->enum('meal_type', ['breakfast','lunch','supper','full_board']);
            $table->date('start_date');
            $table->date('end_date');
            $table->decimal('amount_paid', 10, 2);
            $table->enum('status', ['active','expired','cancelled'])->default('active');
            $table->timestamps();
        });

        // Hostels + Rooms + Bookings
        Schema::create('hostels', function (Blueprint $table) {
            $table->id();
            $table->foreignId('outlet_id')->constrained();
            $table->string('name');
            $table->enum('gender', ['male','female','mixed']);
            $table->timestamps();
        });

        Schema::create('rooms', function (Blueprint $table) {
            $table->id();
            $table->foreignId('hostel_id')->constrained()->cascadeOnDelete();
            $table->string('room_number');
            $table->enum('room_type', ['single','double','triple','quad']);
            $table->integer('capacity');
            $table->integer('occupied')->default(0);
            $table->decimal('price_per_semester', 10, 2);
            $table->enum('status', ['available','full','maintenance'])->default('available');
            $table->timestamps();
        });

        Schema::create('hostel_bookings', function (Blueprint $table) {
            $table->id();
            $table->string('booking_no')->unique();
            $table->foreignId('user_id')->constrained();
            $table->foreignId('room_id')->constrained();
            $table->date('check_in');
            $table->date('check_out')->nullable();
            $table->string('semester');
            $table->decimal('amount', 10, 2);
            $table->enum('status', ['pending','confirmed','checked_in','checked_out','cancelled'])->default('pending');
            $table->enum('payment_status', ['unpaid','paid'])->default('unpaid');
            $table->timestamps();
        });

        // Vehicles + Car bookings
        Schema::create('vehicles', function (Blueprint $table) {
            $table->id();
            $table->string('plate_no')->unique();
            $table->string('make');
            $table->string('model');
            $table->year('year');
            $table->integer('seats');
            $table->decimal('daily_rate', 10, 2);
            $table->enum('status', ['available','on_trip','maintenance'])->default('available');
            $table->timestamps();
        });

        Schema::create('car_bookings', function (Blueprint $table) {
            $table->id();
            $table->string('booking_no')->unique();
            $table->foreignId('user_id')->constrained();
            $table->foreignId('vehicle_id')->constrained();
            $table->foreignId('driver_id')->nullable()->constrained('users');
            $table->dateTime('start_datetime');
            $table->dateTime('end_datetime');
            $table->string('pickup_location');
            $table->string('dropoff_location')->nullable();
            $table->boolean('with_driver')->default(false);
            $table->decimal('total', 10, 2);
            $table->enum('status', ['pending','confirmed','ongoing','completed','cancelled'])->default('pending');
            $table->enum('payment_status', ['unpaid','paid'])->default('unpaid');
            $table->timestamps();
        });

        // Daily sheets (chef/baker reconciliation)
        Schema::create('daily_sheets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('outlet_id')->constrained();
            $table->foreignId('prepared_by')->constrained('users');
            $table->date('sheet_date');
            $table->enum('status', ['draft','submitted','approved'])->default('draft');
            $table->decimal('total_revenue', 12, 2)->default(0);
            $table->decimal('total_cost', 12, 2)->default(0);
            $table->decimal('total_balance_value', 12, 2)->default(0);
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->unique(['outlet_id','sheet_date']);
        });

        Schema::create('daily_sheet_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('daily_sheet_id')->constrained()->cascadeOnDelete();
            $table->foreignId('menu_item_id')->constrained();
            $table->integer('opening_qty')->default(0);
            $table->integer('taken_qty')->default(0);
            $table->integer('used_qty')->default(0);
            $table->integer('balance_qty')->default(0);
            $table->decimal('unit_price', 10, 2);
            $table->decimal('unit_cost', 10, 2);
            $table->timestamps();
        });

        // Inventory
        Schema::create('inventory_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('outlet_id')->constrained();
            $table->string('name');
            $table->string('unit')->default('kg');
            $table->decimal('quantity', 10, 2)->default(0);
            $table->decimal('reorder_level', 10, 2)->default(0);
            $table->decimal('unit_cost', 10, 2)->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('inventory_items');
        Schema::dropIfExists('daily_sheet_items');
        Schema::dropIfExists('daily_sheets');
        Schema::dropIfExists('car_bookings');
        Schema::dropIfExists('vehicles');
        Schema::dropIfExists('hostel_bookings');
        Schema::dropIfExists('rooms');
        Schema::dropIfExists('hostels');
        Schema::dropIfExists('subscriptions');
        Schema::dropIfExists('order_items');
        Schema::dropIfExists('orders');
        Schema::dropIfExists('menu_items');
        Schema::dropIfExists('outlets');
        Schema::dropIfExists('users');
    }
};