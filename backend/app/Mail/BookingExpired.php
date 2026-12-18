// app/Mail/BookingExpired.php
namespace App\Mail;

use App\Models\HostelBooking;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;

class BookingExpired extends Mailable
{
    use Queueable, SerializesModels;
    public function __construct(public HostelBooking $booking) {}

    public function build()
    {
        return $this->subject("Booking {$this->booking->booking_code} has been cancelled")
            ->markdown('emails.bookings.expired', ['booking' => $this->booking]);
    }
}