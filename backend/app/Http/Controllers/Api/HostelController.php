<?php
namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Hostel;
use App\Models\HostelBooking;
use App\Models\Room;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class HostelController extends Controller
{
    public function index()
    {
        return Hostel::with(['rooms', 'outlet'])->orderBy('name')->get();
    }

    public function rooms()
    {
        return Room::with('hostel')
            ->whereIn('status', ['available', 'full'])
            ->orderBy('room_number')
            ->get();
    }

    public function bookings(Request $request)
    {
        $query = HostelBooking::with(['user', 'room.hostel'])->orderByDesc('created_at');

        if ($request->user()->role === 'customer') {
            $query->where('user_id', $request->user()->id);
        }

        return $query->get();
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'room_id'    => 'required|exists:rooms,id',
            'check_in'   => 'required|date',
            'semester'   => 'required|string|max:100',
        ]);

        return DB::transaction(function () use ($data, $request) {
            $room = Room::lockForUpdate()->findOrFail($data['room_id']);

            if ($room->occupied >= $room->capacity) {
                return response()->json(['error' => 'Room is full.'], 422);
            }

            $booking = HostelBooking::create([
                'booking_no'     => 'HB-' . strtoupper(uniqid()),
                'user_id'        => $request->user()->id,
                'room_id'        => $room->id,
                'check_in'       => $data['check_in'],
                'semester'       => $data['semester'],
                'amount'         => $room->price_per_semester,
                'status'         => 'confirmed',
                'payment_status' => 'unpaid',
            ]);

            $room->occupied += 1;
            if ($room->occupied >= $room->capacity) $room->status = 'full';
            $room->save();

            return $booking->load(['user', 'room.hostel']);
        });
    }
}