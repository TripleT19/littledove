<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;

class AdminPasswordResetMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public string $fullName,
        public string $temporaryPassword,
    ) {}

    public function build()
    {
        return $this
            ->subject('Your Little Dove password has been reset')
            ->view('emails.admin-password-reset');
    }
}