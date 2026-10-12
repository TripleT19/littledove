<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Reset your password</title>
</head>
<body style="margin:0;padding:0;background:#f7f8fc;font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#1e293b;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;box-shadow:0 4px 20px rgba(0,0,0,0.05);overflow:hidden;">
          <!-- Header -->
          <tr>
            <td style="padding:32px 32px 8px 32px;text-align:center;">
              <div style="display:inline-block;padding:10px 20px;border-radius:12px;background:linear-gradient(135deg,#0ea5e9,#10b981);color:#ffffff;font-weight:800;font-size:18px;">
                🕊️ Little Dove
              </div>
              <h1 style="margin:24px 0 8px 0;font-size:22px;color:#0f172a;">Reset your password</h1>
              <p style="margin:0;color:#64748b;font-size:14px;">Hi {{ $fullName }},</p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:8px 32px 0 32px;">
              <p style="color:#475569;font-size:14px;line-height:1.6;margin:16px 0;">
                We received a request to reset the password for your Little Dove account.
                Click the button below to set a new password.
              </p>
            </td>
          </tr>

          <!-- CTA -->
          <tr>
            <td style="padding:24px 32px;" align="center">
              <a href="{{ $resetUrl }}"
                 style="display:inline-block;padding:14px 28px;border-radius:12px;background:linear-gradient(135deg,#0ea5e9,#10b981);color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;">
                Reset Password →
              </a>
            </td>
          </tr>

          <!-- Expiry note -->
          <tr>
            <td style="padding:0 32px 8px 32px;">
              <p style="color:#64748b;font-size:13px;line-height:1.6;margin:0;">
                This link expires in <strong>{{ $expiresInMinutes }} minutes</strong>. If you didn't
                request a password reset, you can safely ignore this email.
              </p>
            </td>
          </tr>

          <!-- Divider -->
          <tr>
            <td style="padding:24px 32px 0 32px;">
              <hr style="border:none;border-top:1px solid #e2e8f0;margin:0;" />
            </td>
          </tr>

          <!-- Fallback URL -->
          <tr>
            <td style="padding:16px 32px 32px 32px;">
              <p style="color:#94a3b8;font-size:11px;line-height:1.6;margin:0;word-break:break-all;">
                If the button doesn't work, copy this link:<br />
                <a href="{{ $resetUrl }}" style="color:#0ea5e9;">{{ $resetUrl }}</a>
              </p>
            </td>
          </tr>
        </table>
        <p style="color:#94a3b8;font-size:11px;margin-top:24px;text-align:center;">
          © {{ date('Y') }} Little Dove · Mzuzu, Malawi
        </p>
      </td>
    </tr>
  </table>
</body>
</html>