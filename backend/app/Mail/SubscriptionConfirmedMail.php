<?php

namespace App\Mail;

use App\Models\Subscription;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class SubscriptionConfirmedMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public Subscription $subscription,
        public array $contact = [],
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: "Meal plan confirmed — {$this->subscription->reference}",
        );
    }

    public function content(): Content
    {
        $websiteUrl = rtrim((string) config('app.website_url',
            env('WEBSITE_URL', env('FRONTEND_URL', 'http://localhost:3001'))), '/');

        return new Content(
            view: 'emails.subscription-confirmed',
            with: [
                'sub'        => $this->subscription,
                'contact'    => $this->contact ?: [
                    'name' => config('app.name'), 'email' => config('mail.from.address'),
                    'phone' => '', 'whatsapp' => '',
                ],
                'statusUrl' => $websiteUrl . '/meal-plan-status?token=' . $this->subscription->access_token,
            ],
        );
    }
}