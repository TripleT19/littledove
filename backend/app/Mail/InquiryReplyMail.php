<?php

namespace App\Mail;

use App\Models\Inquiry;
use App\Models\InquiryReply;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class InquiryReplyMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public Inquiry $inquiry,
        public InquiryReply $reply,
        public array $contact = [],
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: "Re: {$this->inquiry->subject} — {$this->contact['name']}",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.inquiry-reply',
            with: [
                'inquiry' => $this->inquiry,
                'reply'   => $this->reply,
                'contact' => $this->contact,
            ],
        );
    }
}