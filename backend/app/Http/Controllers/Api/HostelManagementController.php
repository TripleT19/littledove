<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Hostel;
use App\Models\HostelOccupancy;
use App\Models\HostelPayment;
use App\Models\Room;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class HostelManagementController extends Controller
{
    /* ══════════════════════════════════════════════════════════════════
       OVERVIEW — hostels + rooms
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
       HOSTELS — CRUD + archive (blocked when occupied)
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

    /**
     * Archive / restore. Archiving is blocked if the hostel has any
     * active occupant across any of its rooms.
     */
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
       ROOMS — single CRUD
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

    /* ══════════════════════════════════════════════════════════════════
       ROOMS — BULK GENERATION
       ══════════════════════════════════════════════════════════════════ */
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

    /* ══════════════════════════════════════════════════════════════════
       ROOMS — BULK DELETE
       ══════════════════════════════════════════════════════════════════ */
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
        $query = HostelOccupancy::with(['user', 'room.hostel'])
            ->where('is_active', true)
            ->orderByDesc('created_at');

        if ($request->filled('room_id'))   $query->where('room_id', $request->integer('room_id'));
        if ($request->filled('hostel_id')) $query->whereHas('room', fn ($q) => $q->where('hostel_id', $request->integer('hostel_id')));

        if ($request->filled('search')) {
            $s = $request->string('search')->toString();
            $query->whereHas('user', function ($q) use ($s) {
                $q->where('full_name', 'like', "%{$s}%")
                  ->orWhere('email', 'like', "%{$s}%")
                  ->orWhere('username', 'like', "%{$s}%");
            });
        }

        return $query->get()->map(fn ($o) => $this->serializeOccupant($o));
    }

    public function occupantDetail(HostelOccupancy $occupancy)
    {
        return response()->json($this->serializeOccupantDetail($occupancy));
    }

    /* ══════════════════════════════════════════════════════════════════
       OCCUPANTS — single-store (legacy)
       ══════════════════════════════════════════════════════════════════ */
    public function storeOccupant(Request $request)
    {
        $data = $request->validate([
            'user_id'  => ['required', 'exists:users,id'],
            'room_id'  => ['required', 'exists:rooms,id'],
            'check_in' => ['required', 'date'],
            'notes'    => ['nullable', 'string', 'max:500'],
        ]);

        return DB::transaction(function () use ($data) {
            $room = Room::lockForUpdate()->findOrFail($data['room_id']);
            $activeCount = $room->occupancies()->where('is_active', true)->count();

            if ($activeCount >= $room->capacity) {
                return response()->json([
                    'error' => "Room {$room->room_number} is full ({$activeCount}/{$room->capacity}).",
                ], 422);
            }

            $exists = HostelOccupancy::where('user_id', $data['user_id'])
                ->where('is_active', true)->exists();

            if ($exists) {
                return response()->json([
                    'error' => 'This student already has an active hostel allocation.',
                ], 422);
            }

            $occupancy = HostelOccupancy::create([
                'user_id'                  => $data['user_id'],
                'room_id'                  => $room->id,
                'check_in'                 => $data['check_in'],
                'amount_per_bed_per_month' => $room->amount_per_bed_per_month,
                'is_active'                => true,
                'notes'                    => $data['notes'] ?? null,
            ]);

            $room->occupied = $activeCount + 1;
            if ($room->occupied >= $room->capacity) $room->status = 'full';
            $room->save();

            return response()->json(
                $this->serializeOccupant($occupancy->load(['user', 'room.hostel'])),
                201
            );
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       OCCUPANTS — BULK ADD (manually-typed names)
       ══════════════════════════════════════════════════════════════════ */
    public function storeOccupantsBulk(Request $request)
    {
        $data = $request->validate([
            'hostel_id'          => ['required', 'exists:hostels,id'],
            'check_in'           => ['required', 'date'],
            'students'           => ['required', 'array', 'min:1', 'max:100'],
            'students.*.name'    => ['required', 'string', 'max:255'],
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

        return DB::transaction(function () use ($data) {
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

                $user = $this->createManualStudent($name);

                $occupancy = HostelOccupancy::create([
                    'user_id'                  => $user->id,
                    'room_id'                  => $room->id,
                    'check_in'                 => $data['check_in'],
                    'amount_per_bed_per_month' => $room->amount_per_bed_per_month,
                    'is_active'                => true,
                    'notes'                    => $entry['notes'] ?? null,
                ]);

                $room->occupied = $active + 1;
                if ($room->occupied >= $room->capacity) $room->status = 'full';
                $room->save();

                $created[] = $this->serializeOccupant(
                    $occupancy->load(['user', 'room.hostel'])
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

    /**
     * Create a lightweight User record for a manually-typed student.
     */
    private function createManualStudent(string $name): User
    {
        $base = Str::slug($name, '.') ?: 'student';

        do {
            $suffix   = strtolower(Str::random(6));
            $username = $base . '.' . $suffix;
        } while (User::where('username', $username)->exists());

        return User::create([
            'full_name' => $name,
            'username'  => $username,
            'email'     => $username . '@hostel.local',
            'password'  => bcrypt(Str::random(24)),
            'role'      => 'customer',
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
       PAYMENTS — with automatic overpayment distribution
       ─────────────────────────────────────────────────────────────────
       When a payment exceeds the current month's remaining balance,
       the surplus is applied to the following months automatically,
       one monthly rate at a time, until the full amount is dispersed.

       Example — rate = 50,000, current month already 0 paid:
         Record 180,000 →
           current month  : 50,000
           next month     : 50,000
           month after    : 50,000
           month after    : 30,000   (remaining)

       Each month gets its own HostelPayment row, so the monthly
       breakdown and payment history reflect the split honestly.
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

        $startingMonth = Carbon::parse($data['period_month'])->startOfMonth();
        $rate          = (float) $occupancy->amount_per_bed_per_month;
        $totalAmount   = round((float) $data['amount'], 2);
        $userId        = $request->user()->id;

        /* Sanity cap — refuse absurd amounts up-front instead of silently
           dropping leftovers when the walk loop hits its guard. */
        if ($rate > 0) {
            $monthsNeeded = (int) ceil($totalAmount / $rate);
            if ($monthsNeeded > 240) {
                return response()->json([
                    'error' => 'Payment covers more than 20 years of future months. Please split it into smaller amounts.',
                ], 422);
            }
        }

        return DB::transaction(function () use ($occupancy, $data, $startingMonth, $rate, $totalAmount, $userId) {

            /* If the occupancy has no monthly rate, just record the whole
               amount against the chosen month — nothing to distribute. */
            if ($rate <= 0) {
                HostelPayment::create([
                    'occupancy_id'   => $occupancy->id,
                    'amount'         => $totalAmount,
                    'period_month'   => $startingMonth->toDateString(),
                    'payment_date'   => $data['payment_date'],
                    'payment_method' => $data['payment_method'],
                    'reference'      => $data['reference'] ?? null,
                    'notes'          => $data['notes'] ?? null,
                    'recorded_by'    => $userId,
                ]);

                return response()->json(
                    $this->serializeOccupantDetail(
                        $occupancy->fresh()->load(['user', 'room.hostel', 'payments.recorder'])
                    ),
                    201
                );
            }

            $remaining = $totalAmount;
            $cursor    = $startingMonth->copy();
            $guard     = 0;

            while ($remaining > 0.009 && $guard < 240) {
                $guard++;

                $monthKey = $cursor->format('Y-m-d');

                /* How much has already been paid for this specific month? */
                $alreadyPaid = (float) $occupancy->payments()
                    ->where('period_month', $monthKey)
                    ->sum('amount');

                $monthBalance = max(0, $rate - $alreadyPaid);

                /* Month already settled — overflow keeps moving forward. */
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
                    'reference'      => $data['reference'] ?? null,
                    'notes'          => $data['notes'] ?? null,
                    'recorded_by'    => $userId,
                ]);

                $remaining = round($remaining - $allocate, 2);
                $cursor->addMonth();
            }

            return response()->json(
                $this->serializeOccupantDetail(
                    $occupancy->fresh()->load(['user', 'room.hostel', 'payments.recorder'])
                ),
                201
            );
        });
    }

    /**
     * Delete a single payment.
     *
     * The `occupancy_id` guard uses an int cast because depending on the
     * DB driver the FK can come back as a string and break the strict
     * `!==` comparison even when the values are identical.
     */
    public function deletePayment(HostelOccupancy $occupancy, HostelPayment $payment)
    {
        if ((int) $payment->occupancy_id !== (int) $occupancy->id) {
            return response()->json(['error' => 'Payment does not belong to this occupant.'], 422);
        }

        $payment->delete();

        return response()->json(
            $this->serializeOccupantDetail(
                $occupancy->fresh()->load(['user', 'room.hostel', 'payments.recorder'])
            )
        );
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

        $paidThisMonth   = (float) $o->payments()->where('period_month', $currentMonth)->sum('amount');
        $prepaidTotal    = (float) $o->payments()->where('period_month', '>', $currentMonth)->sum('amount');
        $prepaidMonths   = (int)   $o->payments()->where('period_month', '>', $currentMonth)
                                                ->distinct()->count('period_month');
        $paidMonthsCount = (int)   $o->payments()->distinct()->count('period_month');
        $charge          = (float) $o->amount_per_bed_per_month;

        return [
            'id'                       => $o->id,
            'user_id'                  => $o->user_id,
            'user_name'                => $o->user?->full_name,
            'user_email'               => $o->user?->email,
            'user_username'            => $o->user?->username,
            'room_id'                  => $o->room_id,
            'room_number'              => $o->room?->room_number,
            'hostel_id'                => $o->room?->hostel?->id,
            'hostel_name'              => $o->room?->hostel?->name,
            'check_in'                 => $o->check_in?->toDateString(),
            'check_out'                => $o->check_out?->toDateString(),
            'is_active'                => (bool) $o->is_active,
            'amount_per_bed_per_month' => $charge,
            'current_month'            => $currentMonth,
            'paid_this_month'          => $paidThisMonth,
            'balance_this_month'       => max(0, $charge - $paidThisMonth),
            'total_paid'               => $o->total_paid,
            'prepaid_total'            => $prepaidTotal,
            'prepaid_months_count'     => $prepaidMonths,
            'paid_months_count'        => $paidMonthsCount,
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