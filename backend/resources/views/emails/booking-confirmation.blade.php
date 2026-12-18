@extends('emails.layouts.base')

@section('title', $isManual ? 'Booking reserved — payment pending' : 'Your booking is reserved')
@section('preheader', $isManual
    ? "Room held — upload your receipt to confirm"
    : "Room held for 24 hours — pending payment")

@section('content')
  <h1 style="margin:0 0 8px;font-size:22px;font-weight:800;color:#0f172a;">
    {{ $isManual ? 'Room reserved — payment pending' : 'Your booking is reserved' }}
  </h1>
  <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">
    @if ($isManual)
      Upload your receipt within {{ $expiryDays }} days to confirm.
    @else
      Room held for 24 hours — pending payment.
    @endif
  </p>

  <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#334155;">
    Hi <strong>{{ $booking->full_name }}</strong>,<br>
    @if ($isManual)
      Thanks for choosing Little Dove. We&apos;ve reserved your room. To confirm your bed, please send us your proof of payment — either via WhatsApp or by uploading it on your booking page.
    @else
      Thanks for choosing Little Dove. We&apos;ve reserved your room. Complete payment within 24 hours to confirm your bed — after that the room is released to other students.
    @endif
  </p>

  {{-- Booking code --}}
  <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
    <tr>
      <td style="background:#f0f9ff;border:2px dashed #0ea5e9;border-radius:12px;padding:20px;text-align:center;">
        <div style="font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#0369a1;font-weight:700;margin-bottom:8px;">Your booking code</div>
        <div style="font-size:32px;font-weight:800;letter-spacing:0.15em;color:#0c4a6e;font-family:monospace;">{{ $bookingCode }}</div>
        <div style="font-size:12px;color:#0369a1;margin-top:8px;">Keep this safe — you&apos;ll need it to check status</div>
      </td>
    </tr>
  </table>

  {{-- Booking details --}}
  <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;background:#f8fafc;border-radius:12px;overflow:hidden;">
    <tr><td style="padding:16px 20px;border-bottom:1px solid #e2e8f0;">
      <span style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#64748b;font-weight:700;">Hostel</span>
      <div style="font-size:15px;font-weight:700;color:#0f172a;margin-top:4px;">{{ $hostelName }}</div>
    </td></tr>

    @if ($roomNumber)
    <tr><td style="padding:16px 20px;border-bottom:1px solid #e2e8f0;">
      <span style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#64748b;font-weight:700;">Room</span>
      <div style="font-size:15px;font-weight:700;color:#0f172a;margin-top:4px;">{{ $roomNumber }}</div>
    </td></tr>
    @endif

    <tr><td style="padding:16px 20px;border-bottom:1px solid #e2e8f0;">
      <span style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#64748b;font-weight:700;">Move-in date</span>
      <div style="font-size:15px;font-weight:700;color:#0f172a;margin-top:4px;">{{ $checkIn }}</div>
    </td></tr>

    @if ($paymentAmount > 0)
    <tr><td style="padding:16px 20px;border-bottom:1px solid #e2e8f0;">
      <span style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#64748b;font-weight:700;">Amount due</span>
      <div style="font-size:15px;font-weight:700;color:#0f172a;margin-top:4px;">{{ number_format($paymentAmount) }} {{ $paymentCurrency }}</div>
    </td></tr>
    @endif

    @if ($semesterName)
    <tr><td style="padding:16px 20px;">
      <span style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#64748b;font-weight:700;">Payment covers</span>
      <div style="font-size:15px;font-weight:700;color:#0f172a;margin-top:4px;">
        {{ $semesterName }}
        @if ($semesterStart || $semesterEnd)
          <br><span style="font-size:13px;font-weight:500;color:#64748b;">{{ $semesterStart }} — {{ $semesterEnd }}</span>
        @endif
      </div>
    </td></tr>
    @endif
  </table>

  <p style="margin:0 0 20px;font-size:13px;line-height:1.6;color:#64748b;">
    Payment is per semester regardless of your move-in date. Early or late arrival doesn&apos;t change the price.
  </p>

  {{-- Manual payment instructions --}}
  @if ($isManual)
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;background:#ecfdf5;border-left:4px solid #10b981;border-radius:8px;">
      <tr>
        <td style="padding:16px 18px;">
          <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#065f46;">
            📤 How to confirm your booking
          </p>
          <ol style="margin:0;padding-left:20px;font-size:13px;line-height:1.7;color:#065f46;">
            <li>Pay via Airtel Money, Mpamba, or bank transfer.</li>
            <li>
              @if ($whatsappNumber)
                Send your proof of payment via WhatsApp to <strong>{{ $whatsappNumber }}</strong>, quoting code <strong>{{ $bookingCode }}</strong>.
              @else
                Send your proof of payment to our admin — reply to this email for the WhatsApp number.
              @endif
            </li>
            <li>Or upload the receipt directly on your booking page.</li>
          </ol>
        </td>
      </tr>
    </table>
  @endif

  <table width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td align="center">
        <a href="{{ $statusUrl }}" style="display:inline-block;background:linear-gradient(135deg,#0ea5e9,#10b981);color:#fff;text-decoration:none;padding:14px 32px;border-radius:12px;font-weight:700;font-size:14px;">
          {{ $isManual ? 'Open booking & upload receipt' : 'Check booking status' }}
        </a>
      </td>
    </tr>
  </table>

  <p style="margin:24px 0 0;font-size:12px;color:#94a3b8;text-align:center;">
    Or visit <strong>{{ $frontend }}/booking-status</strong> and enter your email + code.
  </p>

  {{-- Expiry warning --}}
  @if ($isManual)
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:20px;background:#fffbeb;border-left:4px solid #f59e0b;border-radius:8px;">
      <tr>
        <td style="padding:14px 18px;">
          <p style="margin:0;font-size:13px;color:#78350f;line-height:1.6;">
            <strong>⏰ Time-limited:</strong> Your reservation will be <strong>automatically cancelled after {{ $expiryDays }} days</strong> if payment is not confirmed. The room will be released to other students. A reminder will be emailed 24 hours before expiry.
          </p>
        </td>
      </tr>
    </table>
  @else
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:20px;background:#fffbeb;border-left:4px solid #f59e0b;border-radius:8px;">
      <tr>
        <td style="padding:14px 18px;">
          <p style="margin:0;font-size:13px;color:#78350f;line-height:1.6;">
            <strong>⏰ Time-limited:</strong> Your reservation expires in about {{ $hoursLeft }} hour{{ $hoursLeft == 1 ? '' : 's' }}. After that the room is offered to other students.
          </p>
        </td>
      </tr>
    </table>
  @endif
@endsection