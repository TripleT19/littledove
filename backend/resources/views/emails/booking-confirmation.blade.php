<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Booking Confirmation</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 0;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 16px rgba(15,23,42,0.08);">

          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#0ea5e9,#10b981);padding:32px;text-align:center;color:#fff;">
              <div style="font-size:12px;letter-spacing:0.2em;text-transform:uppercase;opacity:0.85;font-weight:700;">Little Dove Investments</div>
              <h1 style="margin:8px 0 0;font-size:24px;font-weight:800;">Your booking is reserved</h1>
              <p style="margin:8px 0 0;font-size:14px;opacity:0.9;">Room held for 24 hours — pending payment</p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#334155;">
                Hi <strong>{{ $inquiry->full_name }}</strong>,<br>
                Thanks for choosing Little Dove. We&apos;ve reserved your room. Complete payment within 24 hours to confirm your bed — after that the room is released to other students.
              </p>

              <!-- Booking code -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
                <tr>
                  <td style="background:#f0f9ff;border:2px dashed #0ea5e9;border-radius:12px;padding:20px;text-align:center;">
                    <div style="font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#0369a1;font-weight:700;margin-bottom:8px;">Your booking code</div>
                    <div style="font-size:32px;font-weight:800;letter-spacing:0.15em;color:#0c4a6e;font-family:monospace;">{{ $bookingCode }}</div>
                    <div style="font-size:12px;color:#0369a1;margin-top:8px;">Keep this safe — you&apos;ll need it to check status</div>
                  </td>
                </tr>
              </table>

              <!-- Booking details -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;background:#f8fafc;border-radius:12px;overflow:hidden;">
                <tr><td style="padding:16px 20px;border-bottom:1px solid #e2e8f0;">
                  <span style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#64748b;font-weight:700;">Hostel</span>
                  <div style="font-size:15px;font-weight:700;color:#0f172a;margin-top:4px;">{{ $hostelName }}</div>
                </td></tr>
                @if($roomNumber)
                <tr><td style="padding:16px 20px;border-bottom:1px solid #e2e8f0;">
                  <span style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#64748b;font-weight:700;">Room</span>
                  <div style="font-size:15px;font-weight:700;color:#0f172a;margin-top:4px;">{{ $roomNumber }}</div>
                </td></tr>
                @endif
                <tr><td style="padding:16px 20px;border-bottom:1px solid #e2e8f0;">
                  <span style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#64748b;font-weight:700;">Move-in date</span>
                  <div style="font-size:15px;font-weight:700;color:#0f172a;margin-top:4px;">{{ $checkIn }}</div>
                </td></tr>
                @if($semesterName)
                <tr><td style="padding:16px 20px;">
                  <span style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#64748b;font-weight:700;">Payment covers</span>
                  <div style="font-size:15px;font-weight:700;color:#0f172a;margin-top:4px;">{{ $semesterName }}<br><span style="font-size:13px;font-weight:500;color:#64748b;">{{ $semesterStart }} — {{ $semesterEnd }}</span></div>
                </td></tr>
                @endif
              </table>

              <p style="margin:0 0 20px;font-size:13px;line-height:1.6;color:#64748b;">
                Payment is per semester regardless of your move-in date. Early or late arrival doesn&apos;t change the price.
              </p>

              <!-- CTA -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center">
                    <a href="{{ $statusUrl }}" style="display:inline-block;background:linear-gradient(135deg,#0ea5e9,#10b981);color:#fff;text-decoration:none;padding:14px 32px;border-radius:12px;font-weight:700;font-size:14px;">Check booking status</a>
                  </td>
                </tr>
              </table>

              <p style="margin:24px 0 0;font-size:12px;color:#94a3b8;text-align:center;">
                Or visit <strong>{{ $frontend }}/booking-status</strong> and enter your email + code.
              </p>
            </td>
          </tr>

          <!-- Warning -->
          <tr>
            <td style="background:#fffbeb;border-top:2px solid #f59e0b;padding:20px 32px;">
              <p style="margin:0;font-size:13px;color:#78350f;line-height:1.6;">
                <strong>⏰ Time-limited:</strong> Your reservation expires in about {{ $hoursLeft }} hour{{ $hoursLeft == 1 ? '' : 's' }}. After that the room is offered to other students.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#0f172a;color:#94a3b8;padding:24px 32px;text-align:center;font-size:11px;">
              <div style="font-weight:700;color:#fff;font-size:13px;margin-bottom:6px;">Little Dove Investments</div>
              <div>Restaurants · Cafés · Student Hostels · UNILIA</div>
              <div style="margin-top:12px;opacity:0.7;">This is an automated message. Please do not reply.</div>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>