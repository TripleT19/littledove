<?php

namespace Database\Seeders;

use App\Models\Hostel;
use App\Models\Outlet;
use App\Models\Room;
use App\Models\User;
use App\Models\Vehicle;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    /**
     * Seeds ONLY the system foundation:
     *
     *   • Outlets (with shared-inventory links)
     *   • Users (all roles)
     *   • Vehicles (car-hire fleet)
     *   • Hostels + Rooms
     *
     * NOT seeded (created in-app by staff):
     *   • Menu items          → Manager / COO / Admin
     *   • Inventory items     → Manager / COO / Admin
     *   • Daily sheets        → Chef / Baker
     *   • Orders              → Customers / Staff
     *   • Subscriptions       → Customers
     *   • Hostel bookings     → Customers
     *   • Car bookings        → Customers
     */
    public function run(): void
    {
        /* ══════════════════════════════════════════════════════════
           1. OUTLETS
           ─────────────────────────────────────────────────────────
           Restaurant Laws Campus (3) shares inventory with
           Café Laws Campus (2). The `inventory_outlet_id` column
           points at the outlet whose inventory pool is used.
           ══════════════════════════════════════════════════════════ */
        $outlets = [
            [
                'id'   => 1,
                'name' => "Café — Kanging'ina Campus",
                'type' => 'cafe',
                'campus' => "UNILIA Kanging'ina",
                'location' => "Kanging'ina, Mzuzu",
                'inventory_outlet_id' => null, // owns its own inventory
            ],
            [
                'id'   => 2,
                'name' => 'Café — Laws Campus',
                'type' => 'cafe',
                'campus' => 'UNILIA Laws',
                'location' => 'Laws Campus, Mzuzu',
                'inventory_outlet_id' => null, // ★ owns the shared Laws inventory
            ],
            [
                'id'   => 3,
                'name' => 'Restaurant — Laws Campus',
                'type' => 'restaurant',
                'campus' => 'UNILIA Laws',
                'location' => 'Laws Campus, Mzuzu',
                'inventory_outlet_id' => 2, // ★ shares Café Laws inventory
            ],
            [
                'id'   => 4,
                'name' => 'Bakery — Laws Campus',
                'type' => 'bakery',
                'campus' => 'UNILIA Laws',
                'location' => 'Laws Campus, Mzuzu',
                'inventory_outlet_id' => null,
            ],
            [
                'id'   => 5,
                'name' => 'Hostels — Laws Campus',
                'type' => 'hostel',
                'campus' => 'UNILIA Laws',
                'location' => 'Laws Campus, Mzuzu',
                'inventory_outlet_id' => null,
            ],
            [
                'id'   => 6,
                'name' => 'Car Hire — Little Dove',
                'type' => 'car_hire',
                'campus' => 'Mzuzu',
                'location' => 'Mzuzu City',
                'inventory_outlet_id' => null,
            ],
        ];

        foreach ($outlets as $o) {
            Outlet::create($o);
        }

        /* ══════════════════════════════════════════════════════════
           2. USERS
           ══════════════════════════════════════════════════════════ */

        /* ── Admin ── */
        User::create([
            'full_name' => 'System Administrator',
            'email'     => 'admin@littledove.com',
            'phone'     => '+265 991 000 001',
            'password'  => Hash::make('admin123'),
            'role'      => 'admin',
            'is_active' => true,
        ]);

        /* ── Chief Operations Officer ── */
        User::create([
            'full_name' => 'Grace Mwangi',
            'email'     => 'coo@littledove.com',
            'phone'     => '+265 991 000 002',
            'password'  => Hash::make('coo123'),
            'role'      => 'coo',
            'is_active' => true,
        ]);

        /* ── Managers ── */
        User::create([
            'full_name' => 'Peter Ochieng',
            'email'     => 'manager@littledove.com',
            'phone'     => '+265 991 000 003',
            'password'  => Hash::make('manager123'),
            'role'      => 'manager',
            'outlet_id' => 2, // Café Laws (owns the shared pool)
            'is_active' => true,
        ]);

        User::create([
            'full_name' => 'Thoko Banda',
            'email'     => 'manager.kang@littledove.com',
            'phone'     => '+265 991 000 004',
            'password'  => Hash::make('manager123'),
            'role'      => 'manager',
            'outlet_id' => 1, // Café Kanging'ina
            'is_active' => true,
        ]);

        /* ── Chefs (one per food outlet) ── */
        User::create([
            'full_name' => 'Chef Amina Phiri',
            'email'     => 'chef@littledove.com',
            'phone'     => '+265 991 000 010',
            'password'  => Hash::make('chef123'),
            'role'      => 'chef',
            'outlet_id' => 1, // Café Kanging'ina
            'is_active' => true,
        ]);

        User::create([
            'full_name' => 'Chef Chikondi Zulu',
            'email'     => 'chef.laws@littledove.com',
            'phone'     => '+265 991 000 011',
            'password'  => Hash::make('chef123'),
            'role'      => 'chef',
            'outlet_id' => 2, // Café Laws — owns the shared pool
            'is_active' => true,
        ]);

        User::create([
            'full_name' => 'Chef Mphatso Kalua',
            'email'     => 'chef.restaurant@littledove.com',
            'phone'     => '+265 991 000 012',
            'password'  => Hash::make('chef123'),
            'role'      => 'chef',
            'outlet_id' => 3, // Restaurant Laws — draws from Café Laws
            'is_active' => true,
        ]);

        /* ── Baker ── */
        User::create([
            'full_name' => 'Baker John Mbewe',
            'email'     => 'baker@littledove.com',
            'phone'     => '+265 991 000 020',
            'password'  => Hash::make('baker123'),
            'role'      => 'baker',
            'outlet_id' => 4, // Bakery
            'is_active' => true,
        ]);

        /* ── Drivers ── */
        User::create([
            'full_name' => 'David Nyirenda',
            'email'     => 'driver@littledove.com',
            'phone'     => '+265 991 000 030',
            'password'  => Hash::make('driver123'),
            'role'      => 'driver',
            'outlet_id' => 6, // Car Hire
            'is_active' => true,
        ]);

        User::create([
            'full_name' => 'Blessings Tembo',
            'email'     => 'driver2@littledove.com',
            'phone'     => '+265 991 000 031',
            'password'  => Hash::make('driver123'),
            'role'      => 'driver',
            'outlet_id' => 6,
            'is_active' => true,
        ]);

        User::create([
            'full_name' => 'Yamikani Gondwe',
            'email'     => 'driver3@littledove.com',
            'phone'     => '+265 991 000 032',
            'password'  => Hash::make('driver123'),
            'role'      => 'driver',
            'outlet_id' => 6,
            'is_active' => true,
        ]);

        /* ── Customers (students) ── */
        $customers = [
            ['Mary Wanjiku',   'mary@student.com',    '+265 991 000 100'],
            ['Chisomo Lungu',  'chisomo@student.com', '+265 991 000 101'],
            ['Tadala Nyasulu', 'tadala@student.com',  '+265 991 000 102'],
            ['Mphatso Chirwa', 'mphatso@student.com', '+265 991 000 103'],
            ['Wongani Kaira',  'wongani@student.com', '+265 991 000 104'],
        ];

        foreach ($customers as [$name, $email, $phone]) {
            User::create([
                'full_name' => $name,
                'email'     => $email,
                'phone'     => $phone,
                'password'  => Hash::make('student123'),
                'role'      => 'customer',
                'is_active' => true,
            ]);
        }

        /* ══════════════════════════════════════════════════════════
           3. VEHICLES — Car-hire fleet (MWK daily rates)
           ══════════════════════════════════════════════════════════ */
        $vehicles = [
            ['plate_no' => 'MW 1234', 'make' => 'Toyota', 'model' => 'Prado',    'year' => 2019, 'seats' => 7,  'daily_rate' => 180000, 'status' => 'available'],
            ['plate_no' => 'MW 5678', 'make' => 'Nissan', 'model' => 'Note',     'year' => 2020, 'seats' => 5,  'daily_rate' => 85000,  'status' => 'available'],
            ['plate_no' => 'MW 9012', 'make' => 'Toyota', 'model' => 'Hiace',    'year' => 2018, 'seats' => 14, 'daily_rate' => 220000, 'status' => 'available'],
            ['plate_no' => 'MW 3456', 'make' => 'Subaru', 'model' => 'Forester', 'year' => 2021, 'seats' => 5,  'daily_rate' => 140000, 'status' => 'available'],
            ['plate_no' => 'MW 7890', 'make' => 'Toyota', 'model' => 'Corolla',  'year' => 2022, 'seats' => 5,  'daily_rate' => 95000,  'status' => 'maintenance'],
        ];

        foreach ($vehicles as $v) {
            Vehicle::create($v);
        }

        /* ══════════════════════════════════════════════════════════
           4. HOSTELS + ROOMS
           ══════════════════════════════════════════════════════════ */
        $maleHostel = Hostel::create([
            'outlet_id' => 5,
            'name'      => 'Dove Male Hostel',
            'gender'    => 'male',
        ]);

        $femaleHostel = Hostel::create([
            'outlet_id' => 5,
            'name'      => 'Dove Female Hostel',
            'gender'    => 'female',
        ]);

        $rooms = [
            /* ── Male hostel ── */
            ['hostel_id' => $maleHostel->id,   'room_number' => 'A101', 'room_type' => 'single', 'capacity' => 1, 'price_per_semester' => 350000, 'status' => 'available'],
            ['hostel_id' => $maleHostel->id,   'room_number' => 'A102', 'room_type' => 'double', 'capacity' => 2, 'price_per_semester' => 250000, 'status' => 'available'],
            ['hostel_id' => $maleHostel->id,   'room_number' => 'A103', 'room_type' => 'double', 'capacity' => 2, 'price_per_semester' => 250000, 'status' => 'available'],
            ['hostel_id' => $maleHostel->id,   'room_number' => 'A104', 'room_type' => 'quad',   'capacity' => 4, 'price_per_semester' => 150000, 'status' => 'available'],

            /* ── Female hostel ── */
            ['hostel_id' => $femaleHostel->id, 'room_number' => 'B201', 'room_type' => 'single', 'capacity' => 1, 'price_per_semester' => 350000, 'status' => 'available'],
            ['hostel_id' => $femaleHostel->id, 'room_number' => 'B202', 'room_type' => 'double', 'capacity' => 2, 'price_per_semester' => 250000, 'status' => 'available'],
            ['hostel_id' => $femaleHostel->id, 'room_number' => 'B203', 'room_type' => 'double', 'capacity' => 2, 'price_per_semester' => 250000, 'status' => 'available'],
            ['hostel_id' => $femaleHostel->id, 'room_number' => 'B204', 'room_type' => 'quad',   'capacity' => 4, 'price_per_semester' => 150000, 'status' => 'available'],
        ];

        foreach ($rooms as $r) {
            Room::create($r);
        }

        /* ══════════════════════════════════════════════════════════
           DONE
           ══════════════════════════════════════════════════════════ */
        $this->command->info('');
        $this->command->info('════════════════════════════════════════════════════');
        $this->command->info('  🌱 LITTLE DOVE — FOUNDATION SEEDED (MWK)');
        $this->command->info('════════════════════════════════════════════════════');
        $this->command->info('  Outlets, users, vehicles, hostels & rooms are ready.');
        $this->command->info('');
        $this->command->info('  SHARED INVENTORY');
        $this->command->info('  ──────────────────────────────────────────────');
        $this->command->info('  • Café — Laws Campus        (OWNER of the pool)');
        $this->command->info('  • Restaurant — Laws Campus  (SHARES the pool)');
        $this->command->info('');
        $this->command->info('  LOGIN CREDENTIALS');
        $this->command->info('  ──────────────────────────────────────────────');
        $this->command->info('  Admin              admin@littledove.com              / admin123');
        $this->command->info('  COO                coo@littledove.com                / coo123');
        $this->command->info('  Manager (Laws)     manager@littledove.com            / manager123');
        $this->command->info('  Manager (Kang)     manager.kang@littledove.com       / manager123');
        $this->command->info('  Chef (Kang)        chef@littledove.com               / chef123');
        $this->command->info('  Chef (Laws Café)   chef.laws@littledove.com          / chef123');
        $this->command->info('  Chef (Laws Rest.)  chef.restaurant@littledove.com    / chef123');
        $this->command->info('  Baker              baker@littledove.com              / baker123');
        $this->command->info('  Driver 1           driver@littledove.com             / driver123');
        $this->command->info('  Driver 2           driver2@littledove.com            / driver123');
        $this->command->info('  Driver 3           driver3@littledove.com            / driver123');
        $this->command->info('');
        $this->command->info('  Students (password: student123)');
        $this->command->info('  ──────────────────────────────────────────────');
        $this->command->info('  mary@student.com · chisomo@student.com · tadala@student.com');
        $this->command->info('  mphatso@student.com · wongani@student.com');
        $this->command->info('════════════════════════════════════════════════════');
        $this->command->info('');
    }
}