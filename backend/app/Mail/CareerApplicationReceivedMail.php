<?php

namespace App\Mail;

use App\Models\CareerApplication;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class CareerApplicationReceivedMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public CareerApplication $application,
        public array $contact = [],
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: "Application received — {$this->application->job_title}",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.career-application-received',
            with: [
                'app'     => $this->application,
                'contact' => $this->contact ?: [
                    'name' => config('app.name'), 'email' => config('mail.from.address'),
                    'phone' => '', 'whatsapp' => '',
                ],
            ],
        );
    }
}