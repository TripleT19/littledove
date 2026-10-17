<?php

namespace App\Mail;

use App\Models\Inquiry;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class NewInquiryReceivedMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public Inquiry $inquiry,
        public array $contact = [],
    ) {}

    public function envelope(): Envelope
    {
        $tag = match ($this->inquiry->type) {
            'catering' => 'Event enquiry',
            'career'   => 'Careers',
            'hostel'   => 'Hostel enquiry',
            'meal_plan'=> 'Meal plan enquiry',
            default    => 'New inquiry',
        };

        return new Envelope(
            subject: "{$tag} — {$this->inquiry->full_name} ({$this->inquiry->reference})",
            replyTo: $this->inquiry->email
                ? [new \Illuminate\Mail\Mailables\Address($this->inquiry->email, $this->inquiry->full_name)]
                : [],
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.new-inquiry',
            with: [
                'inquiry' => $this->inquiry,
                'contact' => $this->contact,
                'adminUrl' => rtrim((string) config('app.frontend_url',
                    env('FRONTEND_URL', 'http://localhost:3001')), '/')
                    . '/inquiries',
            ],
        );
    }
}