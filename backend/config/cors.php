<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Cross-Origin Resource Sharing (CORS) Configuration
    |--------------------------------------------------------------------------
    */

    'paths' => [
        'api/*',
        'sanctum/csrf-cookie',
    ],

    'allowed_methods' => [
        '*',
    ],

    'allowed_origins' => [
        // Next.js frontend on GitHub Codespaces
        'https://upgraded-halibut-97q9gq9rr9rjc7gpg-3000.app.github.dev',
        'https://upgraded-halibut-97q9gq9rr9rjc7gpg-3001.app.github.dev',
        'https://fuzzy-orbit-69xgw469vr7jhwx7-3001.app.github.dev',
        'https://fuzzy-orbit-69xgw469vr7jhwx7-3000.app.github.dev',

        // Local frontend development
        'http://localhost:3000',
        'http://127.0.0.1:3000',
    ],

    'allowed_origins_patterns' => [],

    'allowed_headers' => [
        '*',
    ],

    'exposed_headers' => [],

    'max_age' => 0,

    /*
     * Your login uses a Sanctum bearer token in the
     * Authorization header, not cookie-based authentication.
     */
    'supports_credentials' => false,

];