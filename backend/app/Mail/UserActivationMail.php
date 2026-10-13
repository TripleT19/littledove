<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;

class UserActivationMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public string $fullName,
        public string $activationUrl,
        public int $expiresInDays = 7,
    ) {}

    public function build()
    {
        return $this
            ->subject('Activate your Little Dove account')
            ->view('emails.user-activation');
    }
}