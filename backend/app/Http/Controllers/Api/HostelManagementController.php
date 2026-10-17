<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Hostel;
use App\Models\HostelOccupancy;
use App\Models\HostelPayment;
use App\Models\Inquiry;
use App\Models\Room;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class HostelManagementController extends Controller
{
    /* ══════════════════════════════════════════════════════════════════
       OVERVIEW
       ══════════════════════════════════════════════════════════════════ */
    public function index(Request $request)
    {
        $query = Hostel::with(['rooms', 'outlet'])->orderBy('name');

        if (!$request->boolean('include_archived')) {
            $query->where('is_active', true);
        }

        return $query->get()->map(fn (Hostel $h) => $this->serializeHostel($h));
    }

    /* ══════════════════════════════════════════════════════════════════
       HOSTELS
       ══════════════════════════════════════════════════════════════════ */
    public function storeHostel(Request $request)
    {
        $data = $request->validate([
            'name'      => ['required', 'string', 'max:255'],
            'gender'    => ['required', 'in:male,female,mixed'],
            'outlet_id' => ['required', 'exists:outlets,id'],
        ]);

        $hostel = Hostel::create($data);

        return response()->json($this->serializeHostel($hostel->load('rooms')), 201);
    }

    public function updateHostel(Request $request, Hostel $hostel)
    {
        $data = $request->validate([
            'name'      => ['sometimes', 'string', 'max:255'],
            'gender'    => ['sometimes', 'in:male,female,mixed'],
            'outlet_id' => ['sometimes', 'exists:outlets,id'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $hostel->update($data);

        return response()->json($this->serializeHostel($hostel->fresh()->load('rooms')));
    }

    public function archiveHostel(Request $request, Hostel $hostel)
    {
        if ($hostel->is_active) {
            $activeCount = HostelOccupancy::whereHas('room', function ($q) use ($hostel) {
                $q->where('hostel_id', $hostel->id);
            })->where('is_active', true)->count();

            if ($activeCount > 0) {
                return response()->json([
                    'error' => "Cannot archive — {$activeCount} active occupant(s) in this hostel. Check them out first.",
                ], 422);
            }
        }

        $hostel->update(['is_active' => !$hostel->is_active]);

        return response()->json([
            'message'   => $hostel->is_active ? 'Hostel restored' : 'Hostel archived',
            'is_active' => $hostel->is_active,
        ]);
    }

    public function destroyHostel(Hostel $hostel)
    {
        $activeCount = HostelOccupancy::whereHas('room', function ($q) use ($hostel) {
            $q->where('hostel_id', $hostel->id);
        })->where('is_active', true)->count();

        if ($activeCount > 0) {
            return response()->json([
                'error' => "Cannot delete — {$activeCount} active occupant(s) in this hostel. Check them out first.",
            ], 422);
        }

        DB::transaction(function () use ($hostel) {
            $hostel->rooms()->delete();
            $hostel->delete();
        });

        return response()->json(['message' => 'Hostel deleted']);
    }

    /* ══════════════════════════════════════════════════════════════════
       ROOMS — single
       ══════════════════════════════════════════════════════════════════ */
    public function storeRoom(Request $request)
    {
        $data = $request->validate([
            'hostel_id'                => ['required', 'exists:hostels,id'],
            'room_number'              => ['required', 'string', 'max:50'],
            'room_type'                => ['required', 'in:single,double,triple,quad'],
            'capacity'                 => ['required', 'integer', 'min:1', 'max:20'],
            'amount_per_bed_per_month' => ['required', 'numeric', 'min:0'],
        ]);

        $exists = Room::where('hostel_id', $data['hostel_id'])
            ->where('room_number', $data['room_number'])->exists();

        if ($exists) {
            return response()->json([
                'error' => 'A room with this number already exists in this hostel.',
            ], 422);
        }

        $room = Room::create([
            'hostel_id'                => $data['hostel_id'],
            'room_number'              => $data['room_number'],
            'room_type'                => $data['room_type'],
            'capacity'                 => $data['capacity'],
            'amount_per_bed_per_month' => $data['amount_per_bed_per_month'],
            'occupied'                 => 0,
            'price_per_semester'       => 0,
            'status'                   => 'available',
        ]);

        return response()->json($this->serializeRoom($room), 201);
    }

    public function bulkStoreRooms(Request $request)
    {
        $data = $request->validate([
            'hostel_id'                => ['required', 'exists:hostels,id'],
            'prefix'                   => ['required', 'string', 'max:10'],
            'start_number'             => ['required', 'integer', 'min:1'],
            'count'                    => ['required', 'integer', 'min:1', 'max:200'],
            'room_type'                => ['required', 'in:single,double,triple,quad'],
            'capacity'                 => ['required', 'integer', 'min:1', 'max:20'],
            'amount_per_bed_per_month' => ['required', 'numeric', 'min:0'],
        ]);

        $hostel = Hostel::findOrFail($data['hostel_id']);

        if (!$hostel->is_active) {
            return response()->json([
                'error' => 'Cannot add rooms to an archived hostel. Restore it first.',
            ], 422);
        }

        return DB::transaction(function () use ($data, $hostel) {
            $created = [];
            $skipped = [];

            for ($i = 0; $i < $data['count']; $i++) {
                $number     = $data['start_number'] + $i;
                $padded     = str_pad((string) $number, 2, '0', STR_PAD_LEFT);
                $roomNumber = $data['prefix'] . $padded;

                $exists = Room::where('hostel_id', $hostel->id)
                    ->where('room_number', $roomNumber)->exists();

                if ($exists) {
                    $skipped[] = $roomNumber;
                    continue;
                }

                $room = Room::create([
                    'hostel_id'                => $hostel->id,
                    'room_number'              => $roomNumber,
                    'room_type'                => $data['room_type'],
                    'capacity'                 => $data['capacity'],
                    'amount_per_bed_per_month' => $data['amount_per_bed_per_month'],
                    'occupied'                 => 0,
                    'price_per_semester'       => 0,
                    'status'                   => 'available',
                ]);

                $created[] = $this->serializeRoom($room);
            }

            return response()->json([
                'message' => count($created) . ' room(s) created' .
                             (count($skipped) ? ' · ' . count($skipped) . ' skipped (already existed)' : ''),
                'created' => $created,
                'skipped' => $skipped,
            ], 201);
        });
    }

    public function updateRoom(Request $request, Room $room)
    {
        $data = $request->validate([
            'room_number'              => ['sometimes', 'string', 'max:50'],
            'room_type'                => ['sometimes', 'in:single,double,triple,quad'],
            'capacity'                 => ['sometimes', 'integer', 'min:1', 'max:20'],
            'amount_per_bed_per_month' => ['sometimes', 'numeric', 'min:0'],
        ]);

        if (isset($data['capacity'])) {
            $active = $room->occupancies()->where('is_active', true)->count();
            if ($data['capacity'] < $active) {
                return response()->json([
                    'error' => "Capacity cannot be less than current occupants ({$active}).",
                ], 422);
            }
        }

        $room->update($data);

        return response()->json($this->serializeRoom($room->fresh()));
    }

    public function destroyRoom(Room $room)
    {
        $active = $room->occupancies()->where('is_active', true)->count();
        if ($active > 0) {
            return response()->json([
                'error' => "Cannot delete — {$active} active occupant(s) in this room.",
            ], 422);
        }

        $room->delete();

        return response()->json(['message' => 'Room deleted']);
    }

    public function bulkDestroyRooms(Request $request)
    {
        $data = $request->validate([
            'room_ids'   => ['required', 'array', 'min:1'],
            'room_ids.*' => ['integer', 'exists:rooms,id'],
        ]);

        return DB::transaction(function () use ($data) {
            $deleted = [];
            $blocked = [];

            foreach ($data['room_ids'] as $id) {
                $room = Room::find($id);
                if (!$room) continue;

                $active = $room->occupancies()->where('is_active', true)->count();
                if ($active > 0) {
                    $blocked[] = [
                        'id'          => $room->id,
                        'room_number' => $room->room_number,
                        'occupants'   => $active,
                    ];
                    continue;
                }

                $deleted[] = $room->room_number;
                $room->delete();
            }

            $message = count($deleted) . ' room(s) deleted';
            if (count($blocked)) {
                $message .= ' · ' . count($blocked) . ' blocked (occupied)';
            }

            return response()->json([
                'message' => $message,
                'deleted' => $deleted,
                'blocked' => $blocked,
            ]);
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       OCCUPANTS — list + detail
       ══════════════════════════════════════════════════════════════════ */
    public function occupants(Request $request)
    {
        $query = HostelOccupancy::with(['user', 'room.hostel', 'payments', 'inquiry'])
            ->where('is_active', true)
            ->orderByDesc('created_at');

        if ($request->filled('room_id'))   $query->where('room_id', $request->integer('room_id'));
        if ($request->filled('hostel_id')) $query->whereHas('room', fn ($q) => $q->where('hostel_id', $request->integer('hostel_id')));

        if ($request->filled('search')) {
            $s = $request->string('search')->toString();
            $query->where(function ($q) use ($s) {
                $q->where('occupant_name', 'like', "%{$s}%")
                  ->orWhere('occupant_email', 'like', "%{$s}%")
                  ->orWhereHas('user', function ($qu) use ($s) {
                      $qu->where('full_name', 'like', "%{$s}%")
                         ->orWhere('email', 'like', "%{$s}%")
                         ->orWhere('username', 'like', "%{$s}%");
                  });
            });
        }

        return $query->get()->map(fn ($o) => $this->serializeOccupant($o));
    }

    public function occupantDetail(HostelOccupancy $occupancy)
    {
        return response()->json($this->serializeOccupantDetail($occupancy));
    }

    /* ══════════════════════════════════════════════════════════════════
       PENDING ALLOCATIONS — paid bookings with no occupancy yet
       ══════════════════════════════════════════════════════════════════ */
    public function pendingBookings()
    {
        $bookings = Inquiry::with(['hostel:id,name,slug', 'room:id,room_number,room_type,hostel_id'])
            ->where('type', 'hostel')
            ->where('payment_status', 'paid')
            ->whereDoesntHave('hostelOccupancy') // <-- new relation on Inquiry
            ->orderByDesc('payment_confirmed_at')
            ->get();

        return $bookings->map(fn (Inquiry $b) => [
            'id'                  => $b->id,
            'booking_code'        => $b->booking_code,
            'reference'           => $b->reference,
            'payment_reference'   => $b->payment_reference,
            'full_name'           => $b->full_name,
            'email'               => $b->email,
            'phone'               => $b->phone,
            'hostel'              => $b->hostel ? [
                'id'   => $b->hostel->id,
                'name' => $b->hostel->name,
                'slug' => $b->hostel->slug,
            ] : null,
            'room'                => $b->room ? [
                'id'          => $b->room->id,
                'room_number' => $b->room->room_number,
                'room_type'   => $b->room->room_type,
            ] : null,
            'check_in'            => $b->check_in?->toDateString(),
            'payment_amount'      => (float) $b->payment_amount,
            'payment_currency'    => $b->payment_currency,
            'payment_confirmed_at'=> $b->payment_confirmed_at?->toIso8601String(),
            'semester_name'       => $b->semester_name,
            'semester_start'      => $b->semester_start?->toDateString(),
            'semester_end'        => $b->semester_end?->toDateString(),
            'notes'               => $b->message,
        ]);
    }

    /**
     * Turn a paid booking into a real occupant.
     * Called by the admin from the "Pending allocations" panel.
     */
    public function allocateBooking(Request $request, Inquiry $inquiry)
    {
        if ($inquiry->type !== 'hostel') {
            return response()->json(['error' => 'Not a hostel booking.'], 422);
        }
        if ($inquiry->payment_status !== 'paid') {
            return response()->json(['error' => 'Booking is not paid yet.'], 422);
        }
        if ($inquiry->hostelOccupancy()->exists()) {
            return response()->json(['error' => 'Booking is already allocated.'], 422);
        }

        $data = $request->validate([
            'room_id'            => ['required', 'exists:rooms,id'],
            'check_in'           => ['nullable', 'date'],
            'payment_start_date' => ['nullable', 'date'],
        ]);

        return DB::transaction(function () use ($inquiry, $data) {
            $room = Room::lockForUpdate()->findOrFail($data['room_id']);
            $active = $room->occupancies()->where('is_active', true)->count();

            if ($active >= $room->capacity) {
                return response()->json([
                    'error' => "Room {$room->room_number} is full ({$active}/{$room->capacity}).",
                ], 422);
            }

            $startMonth = !empty($data['payment_start_date'])
                ? Carbon::parse($data['payment_start_date'])->startOfMonth()
                : ($inquiry->semester_start
                    ? Carbon::parse($inquiry->semester_start)->startOfMonth()
                    : now()->startOfMonth());

            $occupancy = HostelOccupancy::create([
                'inquiry_id'              => $inquiry->id,
                'user_id'                 => null,
                'occupant_name'           => $inquiry->full_name,
                'occupant_email'          => $inquiry->email,
                'room_id'                 => $room->id,
                'check_in'                => $data['check_in'] ?? $inquiry->check_in,
                'payment_start_date'      => $startMonth,
                'amount_per_bed_per_month'=> $room->amount_per_bed_per_month,
                'is_active'               => true,
                'notes'                   => "Booked online · {$inquiry->booking_code}",
            ]);

            /* Walk the payment forward across months */
            $rate           = (float) $room->amount_per_bed_per_month;
            $totalRemaining = (float) $inquiry->payment_amount;
            $guard          = 0;

            if ($rate > 0) {
                $cursor = $startMonth->copy();
                while ($totalRemaining > 0.009 && $guard < 240) {
                    $guard++;
                    $allocate = round(min($totalRemaining, $rate), 2);

                    HostelPayment::create([
                        'occupancy_id'   => $occupancy->id,
                        'amount'         => $allocate,
                        'period_month'   => $cursor->toDateString(),
                        'payment_date'   => $inquiry->payment_confirmed_at?->toDateString() ?? now()->toDateString(),
                        'payment_method' => 'mobile_money',
                        'source'         => 'paychangu',
                        'reference'      => $inquiry->payment_reference,
                        'notes'          => "Paid online · {$inquiry->booking_code}",
                        'recorded_by'    => $request->user()->id,
                    ]);

                    $totalRemaining = round($totalRemaining - $allocate, 2);
                    $cursor->addMonth();
                }
            } else {
                HostelPayment::create([
                    'occupancy_id'   => $occupancy->id,
                    'amount'         => $totalRemaining,
                    'period_month'   => $startMonth->toDateString(),
                    'payment_date'   => now()->toDateString(),
                    'payment_method' => 'mobile_money',
                    'source'         => 'paychangu',
                    'reference'      => $inquiry->payment_reference,
                    'notes'          => "Paid online · {$inquiry->booking_code}",
                    'recorded_by'    => $request->user()->id,
                ]);
            }

            /* Update room occupancy */
            $room->occupied = $active + 1;
            if ($room->occupied >= $room->capacity) $room->status = 'full';
            $room->save();

            return response()->json([
                'message'   => 'Booking allocated successfully.',
                'occupant'  => $this->serializeOccupantDetail(
                    $occupancy->fresh()->load(['user', 'room.hostel', 'payments.recorder', 'inquiry'])
                ),
            ], 201);
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       OCCUPANTS — single-store (legacy)
       ══════════════════════════════════════════════════════════════════ */
    public function storeOccupant(Request $request)
    {
        $data = $request->validate([
            'user_id'            => ['nullable', 'exists:users,id'],
            'occupant_name'      => ['nullable', 'string', 'max:255'],
            'occupant_email'     => ['nullable', 'email', 'max:255'],
            'room_id'            => ['required', 'exists:rooms,id'],
            'check_in'           => ['required', 'date'],
            'payment_start_date' => ['nullable', 'date'],
            'notes'              => ['nullable', 'string', 'max:500'],
        ]);

        if (empty($data['user_id']) && empty($data['occupant_name'])) {
            return response()->json([
                'error' => 'Provide either a user_id or an occupant_name.',
            ], 422);
        }

        return DB::transaction(function () use ($data) {
            $room = Room::lockForUpdate()->findOrFail($data['room_id']);
            $activeCount = $room->occupancies()->where('is_active', true)->count();

            if ($activeCount >= $room->capacity) {
                return response()->json([
                    'error' => "Room {$room->room_number} is full ({$activeCount}/{$room->capacity}).",
                ], 422);
            }

            if (!empty($data['user_id'])) {
                $exists = HostelOccupancy::where('user_id', $data['user_id'])
                    ->where('is_active', true)->exists();

                if ($exists) {
                    return response()->json([
                        'error' => 'This student already has an active hostel allocation.',
                    ], 422);
                }
            }

            $occupancy = HostelOccupancy::create([
                'user_id'                  => $data['user_id'] ?? null,
                'occupant_name'            => $data['occupant_name'] ?? null,
                'occupant_email'           => $data['occupant_email'] ?? null,
                'room_id'                  => $room->id,
                'check_in'                 => $data['check_in'],
                'payment_start_date'       => $data['payment_start_date'] ?? $data['check_in'],
                'amount_per_bed_per_month' => $room->amount_per_bed_per_month,
                'is_active'                => true,
                'notes'                    => $data['notes'] ?? null,
            ]);

            $room->occupied = $activeCount + 1;
            if ($room->occupied >= $room->capacity) $room->status = 'full';
            $room->save();

            return response()->json(
                $this->serializeOccupant($occupancy->load(['user', 'room.hostel', 'payments'])),
                201
            );
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       OCCUPANTS — BULK ADD (no user accounts)
       ══════════════════════════════════════════════════════════════════ */
    public function storeOccupantsBulk(Request $request)
    {
        $data = $request->validate([
            'hostel_id'          => ['required', 'exists:hostels,id'],
            'check_in'           => ['required', 'date'],
            'payment_start_date' => ['nullable', 'date'],
            'students'           => ['required', 'array', 'min:1', 'max:100'],
            'students.*.name'    => ['required', 'string', 'max:255'],
            'students.*.email'   => ['nullable', 'email', 'max:255'],
            'students.*.room_id' => ['required', 'exists:rooms,id'],
            'students.*.notes'   => ['nullable', 'string', 'max:500'],
        ]);

        $hostel = Hostel::findOrFail($data['hostel_id']);

        if (!$hostel->is_active) {
            return response()->json([
                'error' => 'Cannot add occupants to an archived hostel. Restore it first.',
            ], 422);
        }

        $roomIds = collect($data['students'])->pluck('room_id')->unique()->values();
        $mismatched = Room::whereIn('id', $roomIds)
            ->where('hostel_id', '!=', $hostel->id)
            ->pluck('room_number');

        if ($mismatched->isNotEmpty()) {
            return response()->json([
                'error' => 'Some rooms do not belong to ' . $hostel->name . ': '
                           . $mismatched->implode(', '),
            ], 422);
        }

        $paymentStart = $data['payment_start_date'] ?? $data['check_in'];

        return DB::transaction(function () use ($data, $paymentStart) {
            $created = [];
            $failed  = [];

            foreach ($data['students'] as $entry) {
                $name = trim((string) $entry['name']);
                if ($name === '') {
                    $failed[] = ['name' => '(empty)', 'reason' => 'Name is required'];
                    continue;
                }

                $room = Room::lockForUpdate()->find($entry['room_id']);
                if (!$room) {
                    $failed[] = ['name' => $name, 'reason' => 'Room not found'];
                    continue;
                }

                $active = $room->occupancies()->where('is_active', true)->count();

                if ($active >= $room->capacity) {
                    $failed[] = [
                        'name'   => $name,
                        'reason' => "Room {$room->room_number} is full ({$active}/{$room->capacity}).",
                    ];
                    continue;
                }

                $occupancy = HostelOccupancy::create([
                    'user_id'                  => null,
                    'occupant_name'            => $name,
                    'occupant_email'           => $entry['email'] ?? null,
                    'room_id'                  => $room->id,
                    'check_in'                 => $data['check_in'],
                    'payment_start_date'       => $paymentStart,
                    'amount_per_bed_per_month' => $room->amount_per_bed_per_month,
                    'is_active'                => true,
                    'notes'                    => $entry['notes'] ?? null,
                ]);

                $room->occupied = $active + 1;
                if ($room->occupied >= $room->capacity) $room->status = 'full';
                $room->save();

                $created[] = $this->serializeOccupant(
                    $occupancy->load(['user', 'room.hostel', 'payments'])
                );
            }

            $msg = count($created) . ' student(s) added';
            if (count($failed)) $msg .= ' · ' . count($failed) . ' skipped';

            return response()->json([
                'message' => $msg,
                'created' => $created,
                'failed'  => $failed,
            ], 201);
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       BULK SET PAYMENT START DATE
       ══════════════════════════════════════════════════════════════════ */
    public function bulkSetPaymentStart(Request $request)
    {
        $data = $request->validate([
            'payment_start_date' => ['required', 'date'],
            'hostel_id'          => ['nullable', 'exists:hostels,id'],
            'occupant_ids'       => ['nullable', 'array'],
            'occupant_ids.*'     => ['integer', 'exists:hostel_occupancies,id'],
        ]);

        $user = $request->user();
        if (!in_array($user->role, ['admin', 'coo', 'manager'])) {
            return response()->json(['error' => 'Not authorized.'], 403);
        }

        $query = HostelOccupancy::where('is_active', true);

        if (!empty($data['hostel_id'])) {
            $query->whereHas('room', fn ($q) => $q->where('hostel_id', $data['hostel_id']));
        }

        if (!empty($data['occupant_ids'])) {
            $query->whereIn('id', $data['occupant_ids']);
        }

        $updated = $query->update([
            'payment_start_date' => $data['payment_start_date'],
        ]);

        return response()->json([
            'message'            => "Updated {$updated} occupant(s).",
            'updated'            => (int) $updated,
            'payment_start_date' => $data['payment_start_date'],
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       CHECKOUT
       ══════════════════════════════════════════════════════════════════ */
    public function checkout(Request $request, HostelOccupancy $occupancy)
    {
        if (!$occupancy->is_active) {
            return response()->json(['error' => 'Already checked out.'], 422);
        }

        return DB::transaction(function () use ($request, $occupancy) {
            $occupancy->update([
                'is_active' => false,
                'check_out' => $request->date('check_out') ?? now()->toDateString(),
            ]);

            $room = $occupancy->room;
            $activeCount = $room->occupancies()->where('is_active', true)->count();
            $room->occupied = $activeCount;
            if ($room->occupied < $room->capacity) $room->status = 'available';
            $room->save();

            return response()->json(['message' => 'Checked out']);
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       PAYMENTS — with smart month walking
       ══════════════════════════════════════════════════════════════════ */
    public function storePayment(Request $request, HostelOccupancy $occupancy)
    {
        $data = $request->validate([
            'amount'         => ['required', 'numeric', 'min:0.01'],
            'period_month'   => ['required', 'date'],
            'payment_date'   => ['required', 'date'],
            'payment_method' => ['required', 'in:cash,mobile_money,bank,voucher'],
            'reference'      => ['nullable', 'string', 'max:100'],
            'notes'          => ['nullable', 'string', 'max:500'],
        ]);

        $chosenMonth = Carbon::parse($data['period_month'])->startOfMonth();
        $rate        = (float) $occupancy->amount_per_bed_per_month;
        $totalAmount = round((float) $data['amount'], 2);
        $userId      = $request->user()->id;

        if ($rate > 0) {
            $monthsNeeded = (int) ceil($totalAmount / $rate);
            if ($monthsNeeded > 240) {
                return response()->json([
                    'error' => 'Payment covers more than 20 years of future months. Please split it into smaller amounts.',
                ], 422);
            }
        }

        return DB::transaction(function () use ($occupancy, $data, $chosenMonth, $rate, $totalAmount, $userId) {

            if ($rate <= 0) {
                HostelPayment::create([
                    'occupancy_id'   => $occupancy->id,
                    'amount'         => $totalAmount,
                    'period_month'   => $chosenMonth->toDateString(),
                    'payment_date'   => $data['payment_date'],
                    'payment_method' => $data['payment_method'],
                    'source'         => 'manual',
                    'reference'      => $data['reference'] ?? null,
                    'notes'          => $data['notes'] ?? null,
                    'recorded_by'    => $userId,
                ]);

                return response()->json(
                    $this->serializeOccupantDetail(
                        $occupancy->fresh()->load(['user', 'room.hostel', 'payments.recorder', 'inquiry'])
                    ),
                    201
                );
            }

            $earliestUnpaid = $this->earliestUnpaidMonth($occupancy, $rate);

            $startMonth = $chosenMonth->copy();
            if ($earliestUnpaid && $earliestUnpaid->lessThan($startMonth)) {
                $startMonth = $earliestUnpaid->copy();
            }

            $remaining = $totalAmount;
            $cursor    = $startMonth->copy();
            $guard     = 0;

            while ($remaining > 0.009 && $guard < 240) {
                $guard++;
                $monthKey = $cursor->format('Y-m-d');

                $alreadyPaid = (float) $occupancy->payments()
                    ->where('period_month', $monthKey)
                    ->sum('amount');

                $monthBalance = max(0, $rate - $alreadyPaid);

                if ($monthBalance <= 0.009) {
                    $cursor->addMonth();
                    continue;
                }

                $allocate = round(min($remaining, $monthBalance), 2);

                HostelPayment::create([
                    'occupancy_id'   => $occupancy->id,
                    'amount'         => $allocate,
                    'period_month'   => $monthKey,
                    'payment_date'   => $data['payment_date'],
                    'payment_method' => $data['payment_method'],
                    'source'         => 'manual',
                    'reference'      => $data['reference'] ?? null,
                    'notes'          => $data['notes'] ?? null,
                    'recorded_by'    => $userId,
                ]);

                $remaining = round($remaining - $allocate, 2);
                $cursor->addMonth();
            }

            return response()->json(
                $this->serializeOccupantDetail(
                    $occupancy->fresh()->load(['user', 'room.hostel', 'payments.recorder', 'inquiry'])
                ),
                201
            );
        });
    }

    public function deletePayment(HostelOccupancy $occupancy, HostelPayment $payment)
    {
        if ((int) $payment->occupancy_id !== (int) $occupancy->id) {
            return response()->json(['error' => 'Payment does not belong to this occupant.'], 422);
        }

        $payment->delete();

        return response()->json(
            $this->serializeOccupantDetail(
                $occupancy->fresh()->load(['user', 'room.hostel', 'payments.recorder', 'inquiry'])
            )
        );
    }

    /* ══════════════════════════════════════════════════════════════════
       HELPERS
       ══════════════════════════════════════════════════════════════════ */
    private function earliestUnpaidMonth(HostelOccupancy $occupancy, float $rate): ?Carbon
    {
        $start = $occupancy->effective_payment_start;
        if (!$start) return null;

        $now = Carbon::now()->startOfMonth();
        if ($start->greaterThan($now)) return null;

        $cursor = $start->copy();
        while ($cursor->lessThanOrEqualTo($now)) {
            $monthKey = $cursor->format('Y-m-d');

            $paid = (float) $occupancy->payments()
                ->where('period_month', $monthKey)
                ->sum('amount');

            if ($paid < $rate - 0.009) {
                return $cursor->copy();
            }
            $cursor->addMonth();
        }
        return null;
    }

    /* ══════════════════════════════════════════════════════════════════
       SERIALIZERS
       ══════════════════════════════════════════════════════════════════ */
    private function serializeHostel(Hostel $hostel): array
    {
        $rooms = $hostel->rooms->map(fn (Room $r) => $this->serializeRoom($r));

        return [
            'id'            => $hostel->id,
            'name'          => $hostel->name,
            'gender'        => $hostel->gender,
            'is_active'     => (bool) $hostel->is_active,
            'outlet_id'     => $hostel->outlet_id,
            'outlet_name'   => $hostel->outlet?->name,
            'total_rooms'   => $rooms->count(),
            'total_beds'    => $rooms->sum('capacity'),
            'occupied_beds' => $rooms->sum('active_occupants'),
            'rooms'         => $rooms,
        ];
    }

    private function serializeRoom(Room $room): array
    {
        $active = $room->occupancies()->where('is_active', true)->count();

        return [
            'id'                       => $room->id,
            'hostel_id'                => $room->hostel_id,
            'hostel_name'              => $room->hostel?->name,
            'room_number'              => $room->room_number,
            'room_type'                => $room->room_type,
            'capacity'                 => (int) $room->capacity,
            'active_occupants'         => $active,
            'available_beds'           => max(0, (int) $room->capacity - $active),
            'amount_per_bed_per_month' => (float) $room->amount_per_bed_per_month,
            'status'                   => $active >= (int) $room->capacity ? 'full' : 'available',
        ];
    }

    private function serializeOccupant(HostelOccupancy $o): array
    {
        $currentMonth = now()->startOfMonth()->toDateString();
        $charge       = (float) $o->amount_per_bed_per_month;

        $paymentStart = $o->effective_payment_start;
        $billable     = $paymentStart && $paymentStart->lessThanOrEqualTo(now()->startOfMonth());

        $paidThisMonth = (float) $o->payments
            ->filter(fn ($p) =>
                Carbon::parse($p->period_month)->startOfMonth()->toDateString() === $currentMonth
            )
            ->sum('amount');

        $prepaidTotal = (float) $o->payments
            ->filter(fn ($p) =>
                Carbon::parse($p->period_month)->startOfMonth()->toDateString() > $currentMonth
            )
            ->sum('amount');

        $prepaidMonths = $o->payments
            ->filter(fn ($p) =>
                Carbon::parse($p->period_month)->startOfMonth()->toDateString() > $currentMonth
            )
            ->map(fn ($p) => Carbon::parse($p->period_month)->startOfMonth()->toDateString())
            ->unique()
            ->count();

        $paidMonthsCount = $o->payments
            ->map(fn ($p) => Carbon::parse($p->period_month)->startOfMonth()->toDateString())
            ->unique()
            ->count();

        $unpaidCurrent      = $billable ? max(0, $charge - $paidThisMonth) : 0;
        $appliedFromPrepaid = min($prepaidTotal, $unpaidCurrent);
        $balanceThisMonth   = max(0, $unpaidCurrent - $appliedFromPrepaid);
        $prepaidRemaining   = $prepaidTotal - $appliedFromPrepaid;

        $earliestUnpaid = $this->earliestUnpaidMonth($o, $charge);

        return [
            'id'                       => $o->id,
            'inquiry_id'               => $o->inquiry_id,
            'user_id'                  => $o->user_id,
            'user_name'                => $o->occupant_name ?? $o->user?->full_name,
            'user_email'               => $o->occupant_email ?? $o->user?->email,
            'user_username'            => $o->user?->username,
            'room_id'                  => $o->room_id,
            'room_number'              => $o->room?->room_number,
            'hostel_id'                => $o->room?->hostel?->id,
            'hostel_name'              => $o->room?->hostel?->name,
            'check_in'                 => $o->check_in?->toDateString(),
            'check_out'                => $o->check_out?->toDateString(),
            'payment_start_date'       => $o->payment_start_date?->toDateString(),
            'payment_start_month'      => $paymentStart?->toDateString(),
            'earliest_unpaid_month'    => $earliestUnpaid?->toDateString(),
            'is_billable'              => (bool) $billable,
            'is_active'                => (bool) $o->is_active,
            'amount_per_bed_per_month' => $charge,
            'current_month'            => $currentMonth,
            'paid_this_month'          => $paidThisMonth,
            'prepaid_total'            => $prepaidTotal,
            'prepaid_applied'          => $appliedFromPrepaid,
            'prepaid_remaining'        => $prepaidRemaining,
            'prepaid_months_count'     => $prepaidMonths,
            'balance_this_month'       => $balanceThisMonth,
            'total_paid'               => (float) $o->payments->sum('amount'),
            'paid_months_count'        => $paidMonthsCount,
            /* Booking reference for online bookings */
            'booking_code'             => $o->inquiry?->booking_code,
            'is_online_booking'        => (bool) $o->inquiry_id,
        ];
    }

    private function serializeOccupantDetail(HostelOccupancy $o): array
    {
        $base = $this->serializeOccupant($o);

        $base['payments'] = $o->payments->map(fn (HostelPayment $p) => [
            'id'             => $p->id,
            'amount'         => (float) $p->amount,
            'period_month'   => $p->period_month?->toDateString(),
            'payment_date'   => $p->payment_date?->toDateString(),
            'payment_method' => $p->payment_method,
            'source'         => $p->source ?? 'manual',
            'reference'      => $p->reference,
            'notes'          => $p->notes,
            'recorder'       => $p->recorder ? [
                'id'        => $p->recorder->id,
                'full_name' => $p->recorder->full_name,
            ] : null,
        ]);

        $base['monthly_breakdown'] = $o->monthly_breakdown;

        return $base;
    }
}