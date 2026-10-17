<?php

namespace App\Mail;

use App\Models\Order;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class OrderPaidMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public Order $order,
        public array $contact = [],
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: "Order confirmed — {$this->order->order_no}",
        );
    }

    public function content(): Content
    {
        /* ── Ensure relations are present ──────────────────────
           Without this, the blade template can produce an empty
           line-item list or throw on $order->outlet->name.
           `loadMissing` is a no-op if they're already loaded. */
        $this->order->loadMissing(['items', 'outlet']);

        return new Content(
            view: 'emails.order-paid',
            with: [
                'order'   => $this->order,
                'contact' => $this->contact ?: [
                    'name'     => config('app.name'),
                    'email'    => config('mail.from.address'),
                    'phone'    => '',
                    'whatsapp' => '',
                ],
                'statusUrl' =>
                    rtrim(
                        (string) config(
                            'app.website_url',
                            env('WEBSITE_URL', env('FRONTEND_URL', 'http://localhost:3001')),
                        ),
                        '/',
                    )
                    . '/order-status?token=' . $this->order->access_token,
            ],
        );
    }
}