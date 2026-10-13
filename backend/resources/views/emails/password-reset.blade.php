<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Reset your Little Dove password</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f1f5f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(15,23,42,0.06);">

          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#0ea5e9,#10b981);padding:32px 28px;text-align:center;">
              <div style="color:#ffffff;font-size:20px;font-weight:800;letter-spacing:-0.02em;">Little Dove</div>
              <div style="color:rgba(255,255,255,0.85);font-size:11px;letter-spacing:0.2em;text-transform:uppercase;margin-top:4px;font-weight:600;">Multi-Service System</div>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:36px 32px 24px;">
              <h1 style="margin:0 0 8px;font-size:20px;font-weight:800;color:#0f172a;letter-spacing:-0.02em;">Reset your password</h1>
              <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">
                Hi {{ $fullName }}, we received a request to reset the password for your Little Dove account. Click the button below to choose a new password.
              </p>

              <!-- CTA -->
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:8px auto 24px;">
                <tr>
                  <td align="center" style="border-radius:12px;background:linear-gradient(135deg,#0ea5e9,#10b981);">
                    <a href="{{ $resetUrl }}"
                       style="display:inline-block;padding:14px 32px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px;">
                      Reset Password
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:0;font-size:12px;line-height:1.6;color:#94a3b8;text-align:center;">
                This link expires in <strong style="color:#475569;">{{ $expiresInMinutes }} minute{{ $expiresInMinutes === 1 ? '' : 's' }}</strong>.
              </p>
            </td>
          </tr>

          <!-- Divider -->
          <tr>
            <td style="padding:0 32px;">
              <div style="height:1px;background:#e2e8f0;"></div>
            </td>
          </tr>

          <!-- Fallback URL -->
          <tr>
            <td style="padding:24px 32px 32px;">
              <p style="margin:0 0 8px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;color:#94a3b8;">Or paste this link into your browser</p>
              <p style="margin:0;font-size:11px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#0ea5e9;word-break:break-all;line-height:1.5;">
                {{ $resetUrl }}
              </p>
            </td>
          </tr>

          <!-- Security note -->
          <tr>
            <td style="padding:0 32px 32px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#fffbeb;border:1px solid #fde68a;border-radius:12px;">
                <tr>
                  <td style="padding:14px 18px;">
                    <p style="margin:0;font-size:12px;line-height:1.6;color:#78350f;">
                      <strong>Didn't request this?</strong> You can safely ignore this email — your password won't change until you click the link above and set a new one.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#f8fafc;padding:20px 32px;text-align:center;">
              <p style="margin:0;font-size:11px;color:#94a3b8;line-height:1.6;">
                For your security, never share this link with anyone.<br>
                © {{ date('Y') }} Little Dove · Mzuzu, Malawi
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>