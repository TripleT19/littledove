<?php

namespace Database\Seeders;

use App\Models\Outlet;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    /**
     * Seeds ONLY the system foundation:
     *
     *   - Outlets (with shared-inventory links)
     *   - Staff users (admin, COO, managers, chefs, baker, drivers)
     *
     * NOT seeded:
     *   - Customer users
     *   - Vehicles
     *   - Hostels and rooms
     *   - Menu items
     *   - Inventory items
     *   - Daily sheets
     *   - Orders
     *   - Subscriptions
     *   - Hostel bookings
     *   - Car bookings
     */
    public function run(): void
    {
        /*
        |--------------------------------------------------------------------------
        | 1. OUTLETS
        |--------------------------------------------------------------------------
        |
        | Restaurant Laws Campus (3) shares inventory with
        | Café Laws Campus (2).
        |
        | The inventory_outlet_id column identifies the outlet
        | whose inventory pool is used.
        |
        */

        $outlets = [
            [
                'id' => 1,
                'name' => "Café — Kanging'ina Campus",
                'type' => 'cafe',
                'campus' => 'UNILIA Kanging\'ina',
                'location' => 'Kanging\'ina, Mzuzu',
                'inventory_outlet_id' => null,
            ],
            [
                'id' => 2,
                'name' => 'Café — Laws Campus',
                'type' => 'cafe',
                'campus' => 'UNILIA Laws',
                'location' => 'Laws Campus, Mzuzu',
                'inventory_outlet_id' => null,
            ],
            [
                'id' => 3,
                'name' => 'Restaurant — Laws Campus',
                'type' => 'restaurant',
                'campus' => 'UNILIA Laws',
                'location' => 'Laws Campus, Mzuzu',
                'inventory_outlet_id' => 2,
            ],
            [
                'id' => 4,
                'name' => 'Bakery — Laws Campus',
                'type' => 'bakery',
                'campus' => 'UNILIA Laws',
                'location' => 'Laws Campus, Mzuzu',
                'inventory_outlet_id' => null,
            ],
            [
                'id' => 5,
                'name' => 'Hostels — Laws Campus',
                'type' => 'hostel',
                'campus' => 'UNILIA Laws',
                'location' => 'Laws Campus, Mzuzu',
                'inventory_outlet_id' => null,
            ],
            [
                'id' => 6,
                'name' => 'Car Hire — Little Dove',
                'type' => 'car_hire',
                'campus' => 'Mzuzu',
                'location' => 'Mzuzu City',
                'inventory_outlet_id' => null,
            ],
        ];

        foreach ($outlets as $outlet) {
            Outlet::updateOrCreate(
                ['id' => $outlet['id']],
                $outlet
            );
        }

        /*
        |--------------------------------------------------------------------------
        | 2. STAFF USERS
        |--------------------------------------------------------------------------
        |
        | No customer/student accounts are created.
        |
        */

        $staff = [
            [
                'full_name' => 'System Administrator',
                'email' => 'admin@littledove.com',
                'phone' => '+265 991 000 001',
                'password' => 'admin123',
                'role' => 'admin',
                'outlet_id' => null,
            ],
            [
                'full_name' => 'Lusungu Chirwa',
                'email' => 'coo@littledove.com',
                'phone' => '+265 991 000 002',
                'password' => 'coo123',
                'role' => 'coo',
                'outlet_id' => null,
            ],
            [
                'full_name' => 'Wanangwa Mposa',
                'email' => 'manager@littledove.com',
                'phone' => '+265 991 000 003',
                'password' => 'manager123',
                'role' => 'manager',
                'outlet_id' => 2,
            ],
            [
                'full_name' => 'Thoko Banda',
                'email' => 'manager.kang@littledove.com',
                'phone' => '+265 991 000 004',
                'password' => 'manager123',
                'role' => 'manager',
                'outlet_id' => 1,
            ],
            [
                'full_name' => 'Chef Amina Phiri',
                'email' => 'chef@littledove.com',
                'phone' => '+265 991 000 010',
                'password' => 'chef123',
                'role' => 'chef',
                'outlet_id' => 1,
            ],
            [
                'full_name' => 'Chef Chikondi Zulu',
                'email' => 'chef.laws@littledove.com',
                'phone' => '+265 991 000 011',
                'password' => 'chef123',
                'role' => 'chef',
                'outlet_id' => 2,
            ],
            [
                'full_name' => 'Chef Mphatso Kalua',
                'email' => 'chef.restaurant@littledove.com',
                'phone' => '+265 991 000 012',
                'password' => 'chef123',
                'role' => 'chef',
                'outlet_id' => 3,
            ],
            [
                'full_name' => 'Baker John Mbewe',
                'email' => 'baker@littledove.com',
                'phone' => '+265 991 000 020',
                'password' => 'baker123',
                'role' => 'baker',
                'outlet_id' => 4,
            ],
            [
                'full_name' => 'David Nyirenda',
                'email' => 'driver@littledove.com',
                'phone' => '+265 991 000 030',
                'password' => 'driver123',
                'role' => 'driver',
                'outlet_id' => 6,
            ],
            [
                'full_name' => 'Blessings Tembo',
                'email' => 'driver2@littledove.com',
                'phone' => '+265 991 000 031',
                'password' => 'driver123',
                'role' => 'driver',
                'outlet_id' => 6,
            ],
            [
                'full_name' => 'Yamikani Gondwe',
                'email' => 'driver3@littledove.com',
                'phone' => '+265 991 000 032',
                'password' => 'driver123',
                'role' => 'driver',
                'outlet_id' => 6,
            ],
        ];

        foreach ($staff as $person) {
            User::updateOrCreate(
                ['email' => $person['email']],
                [
                    'full_name' => $person['full_name'],
                    'phone' => $person['phone'],
                    'password' => Hash::make($person['password']),
                    'role' => $person['role'],
                    'outlet_id' => $person['outlet_id'],
                    'is_active' => true,
                ]
            );
        }

        /*
        |--------------------------------------------------------------------------
        | 3. SEEDING SUMMARY
        |--------------------------------------------------------------------------
        */

        $this->command->info('');
        $this->command->info('====================================================');
        $this->command->info('  LITTLE DOVE - FOUNDATION SEEDED');
        $this->command->info('====================================================');
        $this->command->info('  Outlets: 6');
        $this->command->info('  Staff accounts: ' . count($staff));
        $this->command->info('  Customer accounts: 0 created');
        $this->command->info('  Vehicles: 0 created');
        $this->command->info('  Hostels and rooms: 0 created');
        $this->command->info('');
        $this->command->info('  SHARED INVENTORY');
        $this->command->info('  ----------------------------------------------');
        $this->command->info('  Café — Laws Campus: inventory owner');
        $this->command->info('  Restaurant — Laws Campus: shares outlet 2');
        $this->command->info('');
        $this->command->info('  STAFF LOGIN CREDENTIALS');
        $this->command->info('  ----------------------------------------------');
        $this->command->info('  Admin:           admin@littledove.com / admin123');
        $this->command->info('  COO:             coo@littledove.com / coo123');
        $this->command->info('  Manager (Laws):  manager@littledove.com / manager123');
        $this->command->info('  Manager (Kang):  manager.kang@littledove.com / manager123');
        $this->command->info('  Chef (Kang):     chef@littledove.com / chef123');
        $this->command->info('  Chef (Laws):     chef.laws@littledove.com / chef123');
        $this->command->info('  Chef (Restaurant): chef.restaurant@littledove.com / chef123');
        $this->command->info('  Baker:           baker@littledove.com / baker123');
        $this->command->info('  Driver 1:        driver@littledove.com / driver123');
        $this->command->info('  Driver 2:        driver2@littledove.com / driver123');
        $this->command->info('  Driver 3:        driver3@littledove.com / driver123');
        $this->command->info('====================================================');
        $this->command->info('');
    }
}