<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CarBooking;
use App\Models\Vehicle;
use App\Models\VehicleIssue;
use App\Models\VehicleLog;
use App\Models\VehicleMaintenance;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class CarHireController extends Controller
{
    /* ══════════════════════════════════════════════════════════════════
       VEHICLES
       ══════════════════════════════════════════════════════════════════ */
    public function vehicles(Request $request)
    {
        $query = Vehicle::with(['assignedDriver:id,full_name'])
            ->orderBy('plate_no');

        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }
        if ($request->filled('search')) {
            $s = $request->string('search')->toString();
            $query->where(function ($q) use ($s) {
                $q->where('plate_no', 'like', "%{$s}%")
                  ->orWhere('make', 'like', "%{$s}%")
                  ->orWhere('model', 'like', "%{$s}%")
                  ->orWhere('vin', 'like', "%{$s}%");
            });
        }

        return $query->get()->map(fn (Vehicle $v) => $this->serializeVehicle($v));
    }

    public function storeVehicle(Request $request)
    {
        $data = $request->validate([
            'plate_no'             => ['required', 'string', 'max:30', 'unique:vehicles,plate_no'],
            'vin'                  => ['nullable', 'string', 'max:60'],
            'make'                 => ['required', 'string', 'max:60'],
            'model'                => ['required', 'string', 'max:60'],
            'year'                 => ['required', 'integer', 'min:1970', 'max:2100'],
            'color'                => ['nullable', 'string', 'max:40'],
            'seats'                => ['required', 'integer', 'min:1', 'max:60'],
            'daily_rate'           => ['required', 'numeric', 'min:0'],
            'current_mileage'      => ['nullable', 'numeric', 'min:0'],
            'next_service_due'     => ['nullable', 'date'],
            'next_service_mileage' => ['nullable', 'numeric', 'min:0'],
            'insurance_expiry'     => ['nullable', 'date'],
            'fitness_expiry'       => ['nullable', 'date'],
            'fuel_type'            => ['nullable', 'string', 'max:30'],
            'notes'                => ['nullable', 'string', 'max:1000'],
            'assigned_driver_id'   => ['nullable', 'exists:users,id'],
            'status'               => ['sometimes', 'string', 'max:30', 'in:available,on_trip,maintenance,out_of_service'],
        ]);

        $data['status'] = $data['status'] ?? 'available';

        $vehicle = Vehicle::create($data);

        $this->log($vehicle->id, $request->user()->id, 'created',
            "Vehicle {$vehicle->plate_no} added ({$vehicle->make} {$vehicle->model})");

        return response()->json($this->serializeVehicle($vehicle->load('assignedDriver')), 201);
    }

    public function updateVehicle(Request $request, Vehicle $vehicle)
    {
        $data = $request->validate([
            'plate_no'             => ['sometimes', 'string', 'max:30', "unique:vehicles,plate_no,{$vehicle->id}"],
            'vin'                  => ['nullable', 'string', 'max:60'],
            'make'                 => ['sometimes', 'string', 'max:60'],
            'model'                => ['sometimes', 'string', 'max:60'],
            'year'                 => ['sometimes', 'integer', 'min:1970', 'max:2100'],
            'color'                => ['nullable', 'string', 'max:40'],
            'seats'                => ['sometimes', 'integer', 'min:1', 'max:60'],
            'daily_rate'           => ['sometimes', 'numeric', 'min:0'],
            'current_mileage'      => ['nullable', 'numeric', 'min:0'],
            'next_service_due'     => ['nullable', 'date'],
            'next_service_mileage' => ['nullable', 'numeric', 'min:0'],
            'insurance_expiry'     => ['nullable', 'date'],
            'fitness_expiry'       => ['nullable', 'date'],
            'fuel_type'            => ['nullable', 'string', 'max:30'],
            'notes'                => ['nullable', 'string', 'max:1000'],
            'assigned_driver_id'   => ['nullable', 'exists:users,id'],
            'status'               => ['sometimes', 'string', 'max:30', 'in:available,on_trip,maintenance,out_of_service'],
        ]);

        $before = $vehicle->only(array_keys($data));
        $vehicle->update($data);

        /* Build a human summary of what changed */
        $changed = [];
        foreach ($data as $k => $v) {
            if ((string) ($before[$k] ?? '') !== (string) ($v ?? '')) $changed[] = $k;
        }
        if (!empty($changed)) {
            $this->log($vehicle->id, $request->user()->id, 'updated',
                "Vehicle {$vehicle->plate_no} updated: " . implode(', ', $changed));
        }

        return $this->serializeVehicle($vehicle->fresh()->load('assignedDriver'));
    }

    public function destroyVehicle(Request $request, Vehicle $vehicle)
    {
        $hasActive = $vehicle->bookings()
            ->whereIn('status', ['pending', 'confirmed', 'ongoing'])
            ->exists();

        if ($hasActive) {
            return response()->json([
                'error' => 'Cannot delete — vehicle has active or pending bookings.',
            ], 422);
        }

        $plate = $vehicle->plate_no;
        $this->log(null, $request->user()->id, 'deleted', "Vehicle {$plate} deleted");
        $vehicle->delete();

        return response()->json(['message' => 'Vehicle deleted']);
    }

    /* ══════════════════════════════════════════════════════════════════
       BOOKINGS
       ══════════════════════════════════════════════════════════════════ */
    public function index(Request $request)
    {
        $query = CarBooking::with(['user:id,full_name,email', 'vehicle', 'driver:id,full_name'])
            ->orderByDesc('created_at');

        $user = $request->user();
        if ($user->role === 'customer') $query->where('user_id', $user->id);
        if ($user->role === 'driver')   $query->where('driver_id', $user->id);

        if ($request->filled('status'))     $query->where('status', $request->string('status'));
        if ($request->filled('vehicle_id')) $query->where('vehicle_id', $request->integer('vehicle_id'));
        if ($request->filled('from'))       $query->where('start_datetime', '>=', $request->date('from'));
        if ($request->filled('to'))         $query->where('end_datetime', '<=', $request->date('to'));

        if ($request->filled('search')) {
            $s = $request->string('search')->toString();
            $query->where(function ($q) use ($s) {
                $q->where('booking_no', 'like', "%{$s}%")
                  ->orWhere('customer_name', 'like', "%{$s}%")
                  ->orWhere('driver_name', 'like', "%{$s}%")
                  ->orWhere('pickup_location', 'like', "%{$s}%")
                  ->orWhere('dropoff_location', 'like', "%{$s}%");
            });
        }

        return $query->get()->map(fn (CarBooking $b) => $this->serializeBooking($b));
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'vehicle_id'       => ['required', 'exists:vehicles,id'],
            'start_datetime'   => ['required', 'date'],
            'end_datetime'     => ['required', 'date', 'after:start_datetime'],
            'pickup_location'  => ['required', 'string', 'max:255'],
            'dropoff_location' => ['nullable', 'string', 'max:255'],
            'with_driver'      => ['boolean'],
            'customer_name'    => ['nullable', 'string', 'max:255'],
            'driver_name'      => ['nullable', 'string', 'max:255'],
            'notes'            => ['nullable', 'string', 'max:1000'],
            'user_id'          => ['nullable', 'exists:users,id'],
            'driver_id'        => ['nullable', 'exists:users,id'],
        ]);

        $user = $request->user();

        /* If a walk-in customer (no linked user), require a typed name — unless
           the caller IS the customer (self-booking). */
        if (empty($data['user_id'])
            && empty($data['customer_name'])
            && $user->role !== 'customer') {
            return response()->json([
                'error' => 'Please provide a customer name.',
            ], 422);
        }

        /* If a driver is requested, require either an existing driver record
           or a typed driver name. */
        if (!empty($data['with_driver'])
            && empty($data['driver_id'])
            && empty($data['driver_name'])) {
            return response()->json([
                'error' => 'Please enter the driver name or assign an existing driver.',
            ], 422);
        }

        return DB::transaction(function () use ($data, $request, $user) {
            $vehicle = Vehicle::findOrFail($data['vehicle_id']);

            if (in_array($vehicle->status, ['maintenance', 'out_of_service'])) {
                return response()->json([
                    'error' => "Vehicle is currently {$vehicle->status}. Choose another or clear the issue first.",
                ], 422);
            }

            $start = Carbon::parse($data['start_datetime']);
            $end   = Carbon::parse($data['end_datetime']);

            /* Reject overlapping bookings on the same vehicle */
            $overlap = CarBooking::where('vehicle_id', $vehicle->id)
                ->whereIn('status', ['pending', 'confirmed', 'ongoing'])
                ->where(function ($q) use ($start, $end) {
                    $q->whereBetween('start_datetime', [$start, $end])
                      ->orWhereBetween('end_datetime', [$start, $end])
                      ->orWhere(function ($q2) use ($start, $end) {
                          $q2->where('start_datetime', '<=', $start)
                             ->where('end_datetime', '>=', $end);
                      });
                })
                ->exists();

            if ($overlap) {
                return response()->json([
                    'error' => 'Vehicle is already booked for an overlapping period.',
                ], 422);
            }

            $days       = max(1, $start->diffInDays($end));
            $withDriver = (bool) ($data['with_driver'] ?? false);
            $total      = $vehicle->daily_rate * $days + ($withDriver ? 2500 * $days : 0);

            /* If the caller is a customer, force their id and name.
               Otherwise accept the staff-provided user_id / customer_name. */
            if ($user->role === 'customer') {
                $userId       = $user->id;
                $customerName = $data['customer_name'] ?? $user->full_name;
            } else {
                $userId       = $data['user_id'] ?? null;
                $customerName = $data['customer_name'] ?? null;

                /* If a user_id was supplied but no name, pull it from the user */
                if ($userId && !$customerName) {
                    $linked = \App\Models\User::find($userId);
                    $customerName = $linked?->full_name;
                }
            }

            $booking = CarBooking::create([
                'booking_no'       => 'CH-' . strtoupper(uniqid()),
                'user_id'          => $userId,
                'customer_name'    => $customerName,
                'vehicle_id'       => $vehicle->id,
                'driver_id'        => $data['driver_id'] ?? null,
                'driver_name'      => $withDriver ? ($data['driver_name'] ?? null) : null,
                'start_datetime'   => $data['start_datetime'],
                'end_datetime'     => $data['end_datetime'],
                'pickup_location'  => $data['pickup_location'],
                'dropoff_location' => $data['dropoff_location'] ?? null,
                'with_driver'      => $withDriver,
                'total'            => $total,
                'status'           => 'pending',
                'payment_status'   => 'unpaid',
                'notes'            => $data['notes'] ?? null,
            ]);

            $this->log($vehicle->id, $request->user()->id, 'booked',
                "Booking {$booking->booking_no} created for {$vehicle->plate_no}",
                ['booking_id' => $booking->id, 'total' => $total]);

            return response()->json(
                $this->serializeBooking($booking->load(['user', 'vehicle', 'driver'])),
                201
            );
        });
    }

    public function updateStatus(Request $request, CarBooking $carBooking)
    {
        $data = $request->validate([
            'status'         => ['required', 'string', 'max:30', 'in:pending,confirmed,ongoing,completed,cancelled'],
            'payment_status' => ['sometimes', 'string', 'max:30', 'in:unpaid,partial,paid'],
            'driver_id'      => ['nullable', 'exists:users,id'],
            'driver_name'    => ['nullable', 'string', 'max:255'],
        ]);

        return DB::transaction(function () use ($data, $carBooking, $request) {
            $oldStatus = $carBooking->status;

            $patch = ['status' => $data['status']];
            if (array_key_exists('payment_status', $data) && $data['payment_status'] !== null) {
                $patch['payment_status'] = $data['payment_status'];
            }
            if (array_key_exists('driver_id', $data) && $data['driver_id'] !== null) {
                $patch['driver_id'] = $data['driver_id'];
            }
            if (array_key_exists('driver_name', $data) && $data['driver_name'] !== null) {
                $patch['driver_name'] = $data['driver_name'];
            }

            $carBooking->update($patch);

            /* Sync vehicle status */
            $vehicle = $carBooking->vehicle;
            if ($vehicle) {
                if ($data['status'] === 'ongoing') {
                    $vehicle->update(['status' => 'on_trip']);
                } elseif (in_array($data['status'], ['completed', 'cancelled'])) {
                    $vehicle->update(['status' => 'available']);
                }
            }

            if ($vehicle) {
                $this->log($vehicle->id, $request->user()->id, 'status_change',
                    "Booking {$carBooking->booking_no} changed from {$oldStatus} to {$data['status']}",
                    ['booking_id' => $carBooking->id]);
            }

            return response()->json(
                $this->serializeBooking($carBooking->fresh()->load(['user', 'vehicle', 'driver']))
            );
        });
    }

    /* ══════════════════════════════════════════════════════════════════
       MAINTENANCE
       ══════════════════════════════════════════════════════════════════ */
    public function maintenance(Request $request)
    {
        $query = VehicleMaintenance::with(['vehicle:id,plate_no,make,model', 'recorder:id,full_name'])
            ->orderByDesc('scheduled_date');

        if ($request->filled('vehicle_id')) $query->where('vehicle_id', $request->integer('vehicle_id'));
        if ($request->filled('status'))     $query->where('status', $request->string('status'));
        if ($request->filled('type'))       $query->where('type', $request->string('type'));
        if ($request->filled('from'))       $query->where('scheduled_date', '>=', $request->date('from'));
        if ($request->filled('to'))         $query->where('scheduled_date', '<=', $request->date('to'));

        return $query->limit(500)->get()->map(fn ($m) => $this->serializeMaintenance($m));
    }

    public function storeMaintenance(Request $request)
    {
        $data = $request->validate([
            'vehicle_id'         => ['required', 'exists:vehicles,id'],
            'type'               => ['required', 'string', 'max:60', 'in:routine_service,tyre_change,oil_change,brake_service,engine_repair,bodywork,electrical,inspection,other'],
            'title'              => ['required', 'string', 'max:255'],
            'description'        => ['nullable', 'string', 'max:2000'],
            'scheduled_date'     => ['required', 'date'],
            'completed_date'     => ['nullable', 'date'],
            'mileage_at_service' => ['nullable', 'numeric', 'min:0'],
            'cost'               => ['nullable', 'numeric', 'min:0'],
            'vendor'             => ['nullable', 'string', 'max:255'],
            'reference'          => ['nullable', 'string', 'max:100'],
            'status'             => ['sometimes', 'string', 'max:30', 'in:scheduled,in_progress,completed,cancelled'],
            'priority'           => ['sometimes', 'string', 'max:20', 'in:low,normal,high,urgent'],
            'notes'              => ['nullable', 'string', 'max:1000'],
            'set_vehicle_maintenance' => ['boolean'],
        ]);

        $data['recorded_by'] = $request->user()->id;
        $data['status']      = $data['status'] ?? 'scheduled';
        $data['priority']    = $data['priority'] ?? 'normal';
        $data['cost']        = $data['cost'] ?? 0;

        if ($data['status'] === 'completed' && empty($data['completed_date'])) {
            $data['completed_date'] = now()->toDateString();
        }

        $maintenance = VehicleMaintenance::create($data);

        /* Put vehicle into maintenance mode if requested */
        if ($request->boolean('set_vehicle_maintenance') && $data['status'] !== 'completed') {
            Vehicle::where('id', $data['vehicle_id'])->update(['status' => 'maintenance']);
        }

        /* Update vehicle's mileage when service completes */
        if ($data['status'] === 'completed' && !empty($data['mileage_at_service'])) {
            Vehicle::where('id', $data['vehicle_id'])
                ->update(['current_mileage' => $data['mileage_at_service']]);
        }

        $this->log($data['vehicle_id'], $request->user()->id, 'maintenance',
            "Maintenance '{$data['title']}' scheduled for " . $data['scheduled_date']);

        return response()->json(
            $this->serializeMaintenance($maintenance->load(['vehicle', 'recorder'])),
            201
        );
    }

    public function updateMaintenance(Request $request, VehicleMaintenance $maintenance)
    {
        $data = $request->validate([
            'title'              => ['sometimes', 'string', 'max:255'],
            'description'        => ['nullable', 'string', 'max:2000'],
            'scheduled_date'     => ['sometimes', 'date'],
            'completed_date'     => ['nullable', 'date'],
            'mileage_at_service' => ['nullable', 'numeric', 'min:0'],
            'cost'               => ['nullable', 'numeric', 'min:0'],
            'vendor'             => ['nullable', 'string', 'max:255'],
            'reference'          => ['nullable', 'string', 'max:100'],
            'status'             => ['sometimes', 'string', 'max:30', 'in:scheduled,in_progress,completed,cancelled'],
            'priority'           => ['sometimes', 'string', 'max:20', 'in:low,normal,high,urgent'],
            'notes'              => ['nullable', 'string', 'max:1000'],
        ]);

        if (($data['status'] ?? null) === 'completed' && empty($data['completed_date'])) {
            $data['completed_date'] = now()->toDateString();
        }

        $maintenance->update($data);

        /* If completed, restore vehicle if there are no other open jobs */
        if (($data['status'] ?? null) === 'completed') {
            $stillPending = VehicleMaintenance::where('vehicle_id', $maintenance->vehicle_id)
                ->whereIn('status', ['scheduled', 'in_progress'])
                ->where('id', '!=', $maintenance->id)
                ->exists();

            if (!$stillPending) {
                $vehicle = Vehicle::find($maintenance->vehicle_id);
                if ($vehicle && $vehicle->status === 'maintenance') {
                    $vehicle->update(['status' => 'available']);
                }
            }

            if (!empty($data['mileage_at_service'])) {
                Vehicle::where('id', $maintenance->vehicle_id)
                    ->update(['current_mileage' => $data['mileage_at_service']]);
            }
        }

        $this->log($maintenance->vehicle_id, $request->user()->id, 'maintenance',
            "Maintenance '{$maintenance->title}' updated");

        return $this->serializeMaintenance(
            $maintenance->fresh()->load(['vehicle', 'recorder'])
        );
    }

    public function destroyMaintenance(Request $request, VehicleMaintenance $maintenance)
    {
        if ($maintenance->status === 'completed') {
            return response()->json(['error' => 'Completed maintenance cannot be deleted.'], 422);
        }

        $this->log($maintenance->vehicle_id, $request->user()->id, 'maintenance',
            "Maintenance '{$maintenance->title}' deleted");

        $maintenance->delete();

        return response()->json(['message' => 'Maintenance record deleted']);
    }

    /* ══════════════════════════════════════════════════════════════════
       ISSUES
       ══════════════════════════════════════════════════════════════════ */
    public function issues(Request $request)
    {
        $query = VehicleIssue::with([
                'vehicle:id,plate_no,make,model',
                'reporter:id,full_name',
                'resolver:id,full_name',
                'booking:id,booking_no',
            ])
            ->orderByDesc('created_at');

        if ($request->filled('vehicle_id')) $query->where('vehicle_id', $request->integer('vehicle_id'));
        if ($request->filled('status'))     $query->where('status', $request->string('status'));
        if ($request->filled('severity'))   $query->where('severity', $request->string('severity'));

        return $query->limit(500)->get()->map(fn ($i) => $this->serializeIssue($i));
    }

    public function storeIssue(Request $request)
    {
        $data = $request->validate([
            'vehicle_id'            => ['required', 'exists:vehicles,id'],
            'booking_id'            => ['nullable', 'exists:car_bookings,id'],
            'title'                 => ['required', 'string', 'max:255'],
            'description'           => ['required', 'string', 'max:2000'],
            'severity'              => ['required', 'string', 'max:30', 'in:minor,moderate,major,critical'],
            'mileage_when_reported' => ['nullable', 'numeric', 'min:0'],
        ]);

        $data['reported_by'] = $request->user()->id;

        $issue = VehicleIssue::create($data);

        /* Critical or major issues take the vehicle out of service */
        if (in_array($data['severity'], ['critical', 'major'])) {
            Vehicle::where('id', $data['vehicle_id'])->update(['status' => 'out_of_service']);
        }

        $this->log($data['vehicle_id'], $request->user()->id, 'issue',
            "Issue reported: {$data['title']} ({$data['severity']})");

        return response()->json(
            $this->serializeIssue(
                $issue->load(['vehicle', 'reporter', 'resolver', 'booking'])
            ),
            201
        );
    }

    public function updateIssue(Request $request, VehicleIssue $issue)
    {
        $data = $request->validate([
            'title'            => ['sometimes', 'string', 'max:255'],
            'description'      => ['sometimes', 'string', 'max:2000'],
            'severity'         => ['sometimes', 'string', 'max:30', 'in:minor,moderate,major,critical'],
            'status'           => ['sometimes', 'string', 'max:30', 'in:open,in_review,resolved,dismissed'],
            'repair_cost'      => ['nullable', 'numeric', 'min:0'],
            'resolution_notes' => ['nullable', 'string', 'max:2000'],
        ]);

        if (($data['status'] ?? null) === 'resolved') {
            $data['resolved_by'] = $request->user()->id;
            $data['resolved_at'] = now();
        }

        $issue->update($data);

        /* If resolved, restore vehicle when no other blocking issues remain */
        if (($data['status'] ?? null) === 'resolved') {
            $stillBlocked = VehicleIssue::where('vehicle_id', $issue->vehicle_id)
                ->whereIn('status', ['open', 'in_review'])
                ->whereIn('severity', ['major', 'critical'])
                ->where('id', '!=', $issue->id)
                ->exists();

            $inMaintenance = VehicleMaintenance::where('vehicle_id', $issue->vehicle_id)
                ->whereIn('status', ['scheduled', 'in_progress'])
                ->exists();

            if (!$stillBlocked && !$inMaintenance) {
                Vehicle::where('id', $issue->vehicle_id)
                    ->where('status', 'out_of_service')
                    ->update(['status' => 'available']);
            }

            $this->log($issue->vehicle_id, $request->user()->id, 'issue_resolved',
                "Issue resolved: {$issue->title}");
        }

        return $this->serializeIssue(
            $issue->fresh()->load(['vehicle', 'reporter', 'resolver', 'booking'])
        );
    }

    public function destroyIssue(Request $request, VehicleIssue $issue)
    {
        if ($issue->status === 'resolved') {
            return response()->json(['error' => 'Resolved issues cannot be deleted.'], 422);
        }

        $issue->delete();
        return response()->json(['message' => 'Issue deleted']);
    }

    /* ══════════════════════════════════════════════════════════════════
       LOGS
       ══════════════════════════════════════════════════════════════════ */
    public function logs(Request $request)
    {
        $query = VehicleLog::with(['vehicle:id,plate_no,make,model', 'user:id,full_name'])
            ->orderByDesc('created_at');

        if ($request->filled('vehicle_id')) $query->where('vehicle_id', $request->integer('vehicle_id'));
        if ($request->filled('event'))      $query->where('event', $request->string('event'));
        if ($request->filled('from'))       $query->whereDate('created_at', '>=', $request->date('from'));
        if ($request->filled('to'))         $query->whereDate('created_at', '<=', $request->date('to'));

        return $query->limit(500)->get()->map(fn ($l) => [
            'id'         => $l->id,
            'event'      => $l->event,
            'summary'    => $l->summary,
            'meta'       => $l->meta,
            'created_at' => $l->created_at,
            'vehicle'    => $l->vehicle ? [
                'id'       => $l->vehicle->id,
                'plate_no' => $l->vehicle->plate_no,
                'make'     => $l->vehicle->make,
                'model'    => $l->vehicle->model,
            ] : null,
            'user'       => $l->user ? [
                'id'        => $l->user->id,
                'full_name' => $l->user->full_name,
            ] : null,
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       STATS
       ══════════════════════════════════════════════════════════════════ */
    public function stats(Request $request)
    {
        $vehicleStatus = Vehicle::selectRaw('status, COUNT(*) as count')
            ->groupBy('status')->pluck('count', 'status');

        $bookingStatus = CarBooking::selectRaw('status, COUNT(*) as count')
            ->groupBy('status')->pluck('count', 'status');

        $revenue = CarBooking::whereIn('status', ['completed', 'ongoing'])
            ->sum('total');

        $thisMonthRevenue = CarBooking::whereIn('status', ['completed', 'ongoing'])
            ->whereBetween('created_at', [now()->startOfMonth(), now()->endOfMonth()])
            ->sum('total');

        /* Compliance warnings — a month ahead */
        $in30Days = now()->addDays(30)->toDateString();
        $todayISO = now()->toDateString();

        $insuranceExpiring = Vehicle::whereNotNull('insurance_expiry')
            ->where('insurance_expiry', '<=', $in30Days)
            ->count();

        $insuranceExpired = Vehicle::whereNotNull('insurance_expiry')
            ->where('insurance_expiry', '<', $todayISO)
            ->count();

        $fitnessExpiring = Vehicle::whereNotNull('fitness_expiry')
            ->where('fitness_expiry', '<=', $in30Days)
            ->count();

        $fitnessExpired = Vehicle::whereNotNull('fitness_expiry')
            ->where('fitness_expiry', '<', $todayISO)
            ->count();

        $serviceOverdue = Vehicle::where(function ($q) use ($todayISO) {
            $q->where(function ($q2) use ($todayISO) {
                $q2->whereNotNull('next_service_due')
                   ->where('next_service_due', '<', $todayISO);
            })->orWhere(function ($q2) {
                $q2->whereNotNull('next_service_mileage')
                   ->whereColumn('current_mileage', '>=', 'next_service_mileage');
            });
        })->count();

        return response()->json([
            'vehicles' => [
                'total'          => (int) $vehicleStatus->sum(),
                'available'      => (int) ($vehicleStatus['available'] ?? 0),
                'on_trip'        => (int) ($vehicleStatus['on_trip'] ?? 0),
                'maintenance'    => (int) ($vehicleStatus['maintenance'] ?? 0),
                'out_of_service' => (int) ($vehicleStatus['out_of_service'] ?? 0),
            ],
            'bookings' => [
                'total'     => (int) $bookingStatus->sum(),
                'pending'   => (int) ($bookingStatus['pending'] ?? 0),
                'confirmed' => (int) ($bookingStatus['confirmed'] ?? 0),
                'ongoing'   => (int) ($bookingStatus['ongoing'] ?? 0),
                'completed' => (int) ($bookingStatus['completed'] ?? 0),
                'cancelled' => (int) ($bookingStatus['cancelled'] ?? 0),
            ],
            'issues' => [
                'open'     => VehicleIssue::where('status', 'open')->count(),
                'critical' => VehicleIssue::where('severity', 'critical')
                              ->whereIn('status', ['open', 'in_review'])->count(),
                'major'    => VehicleIssue::where('severity', 'major')
                              ->whereIn('status', ['open', 'in_review'])->count(),
            ],
            'maintenance' => [
                'scheduled'   => VehicleMaintenance::where('status', 'scheduled')->count(),
                'in_progress' => VehicleMaintenance::where('status', 'in_progress')->count(),
                'overdue'     => VehicleMaintenance::where('status', 'scheduled')
                                ->where('scheduled_date', '<', $todayISO)->count(),
            ],
            'compliance' => [
                'insurance_expiring' => $insuranceExpiring,
                'insurance_expired'  => $insuranceExpired,
                'fitness_expiring'   => $fitnessExpiring,
                'fitness_expired'    => $fitnessExpired,
                'service_overdue'    => $serviceOverdue,
            ],
            'revenue' => [
                'total'      => (float) $revenue,
                'this_month' => (float) $thisMonthRevenue,
            ],
        ]);
    }

    /* ══════════════════════════════════════════════════════════════════
       HELPERS
       ══════════════════════════════════════════════════════════════════ */
    private function log(?int $vehicleId, ?int $userId, string $event, string $summary, ?array $meta = null): void
    {
        VehicleLog::create([
            'vehicle_id' => $vehicleId,
            'user_id'    => $userId,
            'event'      => $event,
            'summary'    => $summary,
            'meta'       => $meta,
        ]);
    }

    private function serializeVehicle(Vehicle $v): array
    {
        return [
            'id'                    => $v->id,
            'plate_no'              => $v->plate_no,
            'vin'                   => $v->vin,
            'make'                  => $v->make,
            'model'                 => $v->model,
            'year'                  => (int) $v->year,
            'color'                 => $v->color,
            'seats'                 => (int) $v->seats,
            'daily_rate'            => (float) $v->daily_rate,
            'current_mileage'       => (float) $v->current_mileage,
            'next_service_due'      => $v->next_service_due?->toDateString(),
            'next_service_mileage'  => $v->next_service_mileage !== null ? (float) $v->next_service_mileage : null,
            'insurance_expiry'      => $v->insurance_expiry?->toDateString(),
            'fitness_expiry'        => $v->fitness_expiry?->toDateString(),
            'fuel_type'             => $v->fuel_type,
            'notes'                 => $v->notes,
            'status'                => $v->status,
            'assigned_driver'       => $v->assignedDriver ? [
                'id'        => $v->assignedDriver->id,
                'full_name' => $v->assignedDriver->full_name,
            ] : null,
            'open_issues_count'     => $v->open_issues_count,
            'upcoming_maintenance'  => $v->upcoming_maintenance_count,
            'service_overdue'       => $v->service_overdue,
            'insurance_expired'     => $v->insurance_expired,
            'fitness_expired'       => $v->fitness_expired,
        ];
    }

    private function serializeBooking(CarBooking $b): array
    {
        return [
            'id'               => $b->id,
            'booking_no'       => $b->booking_no,
            'start_datetime'   => $b->start_datetime?->toIso8601String(),
            'end_datetime'     => $b->end_datetime?->toIso8601String(),
            'pickup_location'  => $b->pickup_location,
            'dropoff_location' => $b->dropoff_location,
            'with_driver'      => (bool) $b->with_driver,
            'total'            => (float) $b->total,
            'status'           => $b->status,
            'payment_status'   => $b->payment_status,
            'notes'            => $b->notes ?? null,
            'created_at'       => $b->created_at,
            'customer_name'    => $b->customer_name ?? $b->user?->full_name,
            'driver_name'      => $b->driver_name ?? $b->driver?->full_name,
            'user'             => $b->user ? [
                'id'        => $b->user->id,
                'full_name' => $b->user->full_name,
                'email'     => $b->user->email,
            ] : null,
            'vehicle'          => $b->vehicle ? [
                'id'       => $b->vehicle->id,
                'plate_no' => $b->vehicle->plate_no,
                'make'     => $b->vehicle->make,
                'model'    => $b->vehicle->model,
                'year'     => (int) $b->vehicle->year,
            ] : null,
            'driver'           => $b->driver ? [
                'id'        => $b->driver->id,
                'full_name' => $b->driver->full_name,
            ] : null,
        ];
    }

    private function serializeMaintenance(VehicleMaintenance $m): array
    {
        return [
            'id'                 => $m->id,
            'type'               => $m->type,
            'title'              => $m->title,
            'description'        => $m->description,
            'scheduled_date'     => $m->scheduled_date?->toDateString(),
            'completed_date'     => $m->completed_date?->toDateString(),
            'mileage_at_service' => $m->mileage_at_service !== null ? (float) $m->mileage_at_service : null,
            'cost'               => (float) $m->cost,
            'vendor'             => $m->vendor,
            'reference'          => $m->reference,
            'status'             => $m->status,
            'priority'           => $m->priority,
            'notes'              => $m->notes,
            'created_at'         => $m->created_at,
            'vehicle'            => $m->vehicle ? [
                'id'       => $m->vehicle->id,
                'plate_no' => $m->vehicle->plate_no,
                'make'     => $m->vehicle->make,
                'model'    => $m->vehicle->model,
            ] : null,
            'recorder'           => $m->recorder ? [
                'id'        => $m->recorder->id,
                'full_name' => $m->recorder->full_name,
            ] : null,
        ];
    }

    private function serializeIssue(VehicleIssue $i): array
    {
        return [
            'id'                     => $i->id,
            'title'                  => $i->title,
            'description'            => $i->description,
            'severity'               => $i->severity,
            'status'                 => $i->status,
            'mileage_when_reported'  => $i->mileage_when_reported !== null ? (float) $i->mileage_when_reported : null,
            'repair_cost'            => $i->repair_cost !== null ? (float) $i->repair_cost : null,
            'resolution_notes'       => $i->resolution_notes,
            'resolved_at'            => $i->resolved_at,
            'created_at'             => $i->created_at,
            'vehicle'                => $i->vehicle ? [
                'id'       => $i->vehicle->id,
                'plate_no' => $i->vehicle->plate_no,
                'make'     => $i->vehicle->make,
                'model'    => $i->vehicle->model,
            ] : null,
            'reporter'               => $i->reporter ? [
                'id'        => $i->reporter->id,
                'full_name' => $i->reporter->full_name,
            ] : null,
            'resolver'               => $i->resolver ? [
                'id'        => $i->resolver->id,
                'full_name' => $i->resolver->full_name,
            ] : null,
            'booking'                => $i->booking ? [
                'id'         => $i->booking->id,
                'booking_no' => $i->booking->booking_no,
            ] : null,
        ];
    }
}