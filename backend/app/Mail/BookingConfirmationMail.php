<?php

namespace App\Mail;

use App\Models\HostelBooking;
use App\Support\Settings;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class BookingConfirmationMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public HostelBooking $booking) {}

    public function envelope(): Envelope
    {
        $manual = $this->booking->payment_method === 'manual';

        return new Envelope(
            subject: ($manual
                ? 'Booking reserved — payment pending — '
                : 'Your Little Dove Hostel Booking — ')
                . $this->booking->booking_code,
        );
    }

    public function content(): Content
    {
        $frontend = rtrim(
            (string) config(
                'app.website_url',
                env('WEBSITE_URL', env('FRONTEND_URL', env('APP_URL', 'http://localhost:3001')))
            ),
            '/',
        );

        $isManual       = $this->booking->payment_method === 'manual';
        $whatsapp       = Settings::get('payment_proof_whatsapp', '');
        $expiryDays     = Settings::bookingExpiryDays();

        return new Content(
            view: 'emails.booking-confirmation',
            with: [
                'booking'         => $this->booking,
                'isManual'        => $isManual,
                'statusUrl'       => $frontend . '/booking-status?token=' . $this->booking->access_token,
                'bookingCode'     => $this->booking->booking_code,
                'hostelName'      => $this->booking->hostel?->name ?? 'Hostel',
                'roomNumber'      => $this->booking->room?->room_number,
                'checkIn'         => $this->booking->check_in?->toDateString(),
                'semesterName'    => $this->booking->semester_name ?? $this->booking->semester,
                'semesterStart'   => $this->booking->semester_start?->toDateString(),
                'semesterEnd'     => $this->booking->semester_end?->toDateString(),
                'expiresAt'       => ($this->booking->expires_at ?? $this->booking->reserved_until)?->toIso8601String(),
                'hoursLeft'       => $this->booking->hours_left,
                'expiryDays'      => $expiryDays,
                'whatsappNumber'  => $whatsapp,
                'paymentAmount'   => (float) ($this->booking->payment_amount ?? 0),
                'paymentCurrency' => $this->booking->payment_currency ?? 'MWK',
                'frontend'        => $frontend,
            ],
        );
    }
}