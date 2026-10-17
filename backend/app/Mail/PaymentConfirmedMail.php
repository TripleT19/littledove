<?php

namespace App\Mail;

use App\Models\Inquiry;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class PaymentConfirmedMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public Inquiry $inquiry,
        public float   $amountPaid,
        public string  $currency = 'MWK',
        public ?array  $coverage = null,
        public bool    $isTopUp = false,
        public array   $siteContact = [],
    ) {}

    public function envelope(): Envelope
    {
        $subject = $this->isTopUp
            ? "Additional payment received — {$this->inquiry->booking_code}"
            : "Payment confirmed — {$this->inquiry->booking_code}";

        return new Envelope(subject: $subject);
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.payment-confirmed',
            with: [
                'inquiry'    => $this->inquiry,
                'amountPaid' => $this->amountPaid,
                'currency'   => $this->currency,
                'coverage'   => $this->coverage,
                'isTopUp'    => $this->isTopUp,
                'contact'    => $this->siteContact ?: [
                    'name'     => config('app.name'),
                    'email'    => config('mail.from.address'),
                    'phone'    => '',
                    'whatsapp' => '',
                ],
            ],
        );
    }
}