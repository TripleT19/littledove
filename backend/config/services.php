<?php

return [
    'paychangu' => [
    'secret_key'     => env('PAYCHANGU_SECRET_KEY'),
    'webhook_secret' => env('PAYCHANGU_WEBHOOK_SECRET'),
    'currency'       => env('PAYCHANGU_CURRENCY', 'MWK'),
    'base_url'       => 'https://api.paychangu.com',

    // Explicit webhook URL — falls back to APP_URL-based url() if not set.
        'webhook_url'    => env('PAYCHANGU_WEBHOOK_URL'),
        'subscription_webhook_url' => env('PAYCHANGU_SUBSCRIPTION_WEBHOOK_URL'),
    ],
    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];
