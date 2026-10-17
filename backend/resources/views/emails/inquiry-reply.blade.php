@extends('emails.layouts.base')

@section('title', 'Reply from ' . ($contact['name'] ?? 'Little Dove'))
@section('preheader', 'You have a reply to your enquiry ' . $inquiry->reference)

@section('content')
  <h1 style="margin:0 0 8px;font-size:20px;font-weight:800;color:#0f172a;">
    You have a reply
  </h1>
  <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">
    Hi {{ $inquiry->full_name }}, the {{ $contact['name'] ?? 'Little Dove' }} team has replied to your enquiry.
  </p>

  <div style="font-size:10px;letter-spacing:1.5px;text-transform:uppercase;color:#64748b;font-weight:800;margin-bottom:8px;">
    Reply
  </div>
  <div style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:12px;padding:16px 20px;margin:0 0 24px;font-size:14px;color:#0c4a6e;line-height:1.7;white-space:pre-line;">
    {{ $reply->body }}
  </div>

  <div style="font-size:10px;letter-spacing:1.5px;text-transform:uppercase;color:#64748b;font-weight:800;margin-bottom:8px;">
    Your original message
  </div>
  <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 20px;font-size:13px;color:#64748b;line-height:1.6;white-space:pre-line;">
    {{ $inquiry->message }}
  </div>

  <p style="margin:24px 0 0;font-size:14px;font-weight:700;color:#0f172a;">
    — The {{ $contact['name'] ?? 'Little Dove' }} team
  </p>
@endsection