// app/Mail/BookingExpiringSoon.php
namespace App\Mail;

use App\Models\HostelBooking;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;

class BookingExpiringSoon extends Mailable
{
    use Queueable, SerializesModels;
    public function __construct(public HostelBooking $booking) {}

    public function build()
    {
        return $this->subject("Your booking {$this->booking->booking_code} expires soon")
            ->markdown('emails.bookings.expiring-soon', ['booking' => $this->booking]);
    }
}