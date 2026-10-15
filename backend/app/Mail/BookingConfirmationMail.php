<?php

namespace App\Mail;

use App\Models\Inquiry;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class BookingConfirmationMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public Inquiry $inquiry) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'Your Little Dove Hostel Booking — ' . $this->inquiry->booking_code,
        );
    }

    public function content(): Content
    {
        $frontend = rtrim(
            config('app.website_url', env('WEBSITE_URL', env('APP_URL', 'http://localhost:3001'))),
            '/',
        );

        return new Content(
            view: 'emails.booking-confirmation',
            with: [
                'inquiry'      => $this->inquiry,
                'statusUrl'    => $frontend . '/booking-status/' . $this->inquiry->access_token,
                'bookingCode'  => $this->inquiry->booking_code,
                'hostelName'   => $this->inquiry->hostel?->name ?? 'Hostel',
                'roomNumber'   => $this->inquiry->room?->room_number,
                'checkIn'      => $this->inquiry->check_in?->toDateString(),
                'semesterName' => $this->inquiry->semester_name,
                'semesterStart'=> $this->inquiry->semester_start?->toDateString(),
                'semesterEnd'  => $this->inquiry->semester_end?->toDateString(),
                'expiresAt'    => $this->inquiry->reserved_until?->toIso8601String(),
                'hoursLeft'    => $this->inquiry->hoursUntilExpiry(),
                'frontend'     => $frontend,
            ],
        );
    }
}