<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Your Little Dove password has been reset</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f1f5f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(15,23,42,0.06);">
          <tr>
            <td style="background:linear-gradient(135deg,#0ea5e9,#10b981);padding:32px 28px;text-align:center;">
              <div style="color:#ffffff;font-size:20px;font-weight:800;letter-spacing:-0.02em;">Little Dove</div>
              <div style="color:rgba(255,255,255,0.85);font-size:11px;letter-spacing:0.2em;text-transform:uppercase;margin-top:4px;font-weight:600;">Multi-Service System</div>
            </td>
          </tr>
          <tr>
            <td style="padding:36px 32px 24px;">
              <h1 style="margin:0 0 8px;font-size:20px;font-weight:800;color:#0f172a;letter-spacing:-0.02em;">Password reset</h1>
              <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">
                Hi {{ $fullName }}, an administrator has reset your Little Dove password. Please log in with the temporary password below.
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:12px;margin:0 0 20px;">
                <tr>
                  <td style="padding:16px 20px;">
                    <div style="font-size:10px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#0369a1;margin-bottom:6px;">Temporary password</div>
                    <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:18px;font-weight:700;color:#0f172a;letter-spacing:0.05em;">
                      {{ $temporaryPassword }}
                    </div>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 20px;font-size:13px;line-height:1.6;color:#475569;">
                You'll be asked to choose a new password immediately after logging in.
              </p>

              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto;">
                <tr>
                  <td align="center" style="border-radius:12px;background:linear-gradient(135deg,#0ea5e9,#10b981);">
                    <a href="{{ rtrim(config('app.frontend_url', env('FRONTEND_URL', env('APP_URL'))), '/') }}/login"
                       style="display:inline-block;padding:14px 32px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px;">
                      Sign In Now
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:0 32px;">
              <div style="height:1px;background:#e2e8f0;"></div>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px 28px;">
              <p style="margin:0;font-size:12px;line-height:1.6;color:#94a3b8;">
                If you didn't expect this change, contact your administrator immediately.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#f8fafc;padding:20px 32px;text-align:center;">
              <p style="margin:0;font-size:11px;color:#94a3b8;line-height:1.6;">
                For your security, never share this password with anyone.<br>
                © {{ date('Y') }} Little Dove. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>