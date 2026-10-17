<?php
require __DIR__.'/vendor/autoload.php';
$app = require_once __DIR__.'/bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Models\Inquiry;
use App\Models\Room;
use App\Models\HostelOccupancy;

echo "=== Paid inquiries WITHOUT an occupancy ===\n";
$orphans = Inquiry::where('type', 'hostel')
    ->where('payment_status', 'paid')
    ->whereDoesntHave('hostelOccupancy')
    ->with('room')
    ->get();

foreach ($orphans as $i) {
    $room = $i->room?->room_number ?? '—';
    echo "  #{$i->id}  code={$i->booking_code}  room_id={$i->room_id}  room={$room}  paid={$i->payment_amount}\n";
}
echo "  total: " . $orphans->count() . "\n\n";

echo "=== Room counter vs actual occupancies ===\n";
foreach (Room::all() as $r) {
    $actual = HostelOccupancy::where('room_id', $r->id)
        ->where('is_active', true)->count();
    $flag = ((int) $r->occupied === $actual) ? 'OK ' : '!! ';
    echo "  {$flag} Room {$r->room_number}  counter={$r->occupied}  actual={$actual}  cap={$r->capacity}\n";
}

echo "\n=== Recent auto-allocation log ===\n";
$log = shell_exec('tail -200 storage/logs/laravel.log | grep -iE "auto-allocation|confirmed|sqlstate" | tail -20');
echo $log ?: "  (nothing)\n";
