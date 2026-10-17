@extends('emails.layouts.base')

@section('title', 'New inquiry received')
@section('preheader', $inquiry->full_name . ' — ' . $inquiry->subject)

@section('content')
  <h1 style="margin:0 0 8px;font-size:20px;font-weight:800;color:#0f172a;">
    New {{ $inquiry->type }} enquiry
  </h1>
  <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">
    A new message was submitted through the website contact form.
  </p>

  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
         style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 20px;margin:0 0 20px;">
    <tr><td style="padding:4px 0;font-size:12px;color:#64748b;" width="35%">From</td>
        <td style="padding:4px 0;font-size:13px;font-weight:700;color:#0f172a;text-align:right;">
          {{ $inquiry->full_name }}
        </td></tr>
    @if($inquiry->email)
      <tr><td style="padding:4px 0;font-size:12px;color:#64748b;">Email</td>
          <td style="padding:4px 0;font-size:13px;font-weight:600;color:#0ea5e9;text-align:right;">
            <a href="mailto:{{ $inquiry->email }}" style="color:#0ea5e9;text-decoration:none;">{{ $inquiry->email }}</a>
          </td></tr>
    @endif
    @if($inquiry->phone)
      <tr><td style="padding:4px 0;font-size:12px;color:#64748b;">Phone</td>
          <td style="padding:4px 0;font-size:13px;font-weight:600;color:#0f172a;text-align:right;">
            {{ $inquiry->phone }}
          </td></tr>
    @endif
    <tr><td style="padding:4px 0;font-size:12px;color:#64748b;">Type</td>
        <td style="padding:4px 0;font-size:13px;font-weight:700;color:#0f172a;text-align:right;text-transform:capitalize;">
          {{ str_replace('_', ' ', $inquiry->type) }}
        </td></tr>
    <tr><td style="padding:4px 0;font-size:12px;color:#64748b;">Reference</td>
        <td style="padding:4px 0;font-size:12px;font-family:monospace;font-weight:700;color:#0f172a;text-align:right;">
          {{ $inquiry->reference }}
        </td></tr>
  </table>

  <div style="font-size:10px;letter-spacing:1.5px;text-transform:uppercase;color:#64748b;font-weight:800;margin-bottom:8px;">
    Subject
  </div>
  <p style="margin:0 0 20px;font-size:14px;font-weight:600;color:#0f172a;">
    {{ $inquiry->subject ?: 'No subject' }}
  </p>

  <div style="font-size:10px;letter-spacing:1.5px;text-transform:uppercase;color:#64748b;font-weight:800;margin-bottom:8px;">
    Message
  </div>
  <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 20px;margin:0 0 24px;font-size:13.5px;color:#334155;line-height:1.7;white-space:pre-line;">
    {{ $inquiry->message }}
  </div>

  <div style="text-align:center;margin:24px 0 8px;">
    <a href="{{ $adminUrl }}"
       style="display:inline-block;background:linear-gradient(135deg,#0ea5e9,#10b981);color:#fff;text-decoration:none;font-weight:700;padding:14px 28px;border-radius:12px;">
      Open inbox &amp; reply
    </a>
  </div>

  <p style="margin:16px 0 0;font-size:11px;color:#94a3b8;text-align:center;">
    Tip: hit <strong>Reply</strong> in your email app to respond directly — replies go to the customer.
  </p>
@endsection