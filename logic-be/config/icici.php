<?php

return [
    'env' => env('ICICI_ENV', 'UAT'), // 'UAT' or 'LIVE'

    'simulate_fallback' => filter_var(env('ICICI_SIMULATE_FALLBACK', true), FILTER_VALIDATE_BOOLEAN),

    'frontend_callback_url' => env('ICICI_FRONTEND_CALLBACK_URL', 'http://localhost:3000/payment/callback'),

    'UAT' => [
        'merchant_id'   => env('ICICI_UAT_MERCHANT_ID', env('ICICI_MERCHANT_ID', '100000000007164')),
        'aggregator_id' => env('ICICI_UAT_AGGREGATOR_ID', env('ICICI_AGGREGATOR_ID', 'A100000000007164')),
        'key'           => env('ICICI_UAT_SECRET_KEY', env('ICICI_SECRET_KEY', 'db06cca0-838b-4e01-8b20-6ac446ffb6bd')),
        'api' => [
            'initiate_sale' => 'https://pgpayuat.icicibank.com/tsp/pg/api/v2/initiateSale',
            'status'        => 'https://pgpayuat.icicibank.com/tsp/pg/api/command',
            'refund'        => 'https://pgpayuat.icicibank.com/tsp/pg/api/command',
            'generate_qr'   => 'https://pgpayuat.icicibank.com/tsp/pg/api/generateQR',
        ],
        'return_url'    => env('ICICI_RETURN_URL', rtrim(env('APP_URL', 'http://127.0.0.1:8000'), '/') . '/api/v1/payment/callback'),
    ],

    'LIVE' => [
        'merchant_id'   => env('ICICI_LIVE_MERCHANT_ID', env('ICICI_MERCHANT_ID', '')),
        'aggregator_id' => env('ICICI_LIVE_AGGREGATOR_ID', env('ICICI_AGGREGATOR_ID', '')),
        'key'           => env('ICICI_LIVE_SECRET_KEY', env('ICICI_SECRET_KEY', '')),
        'api' => [
            'initiate_sale' => 'https://pgpay.icicibank.com/pg/api/v2/initiateSale',
            'status'        => 'https://pgpay.icicibank.com/pg/api/command',
            'refund'        => 'https://pgpay.icicibank.com/pg/api/command',
            'generate_qr'   => 'https://pgpay.icicibank.com/pg/api/generateQR',
        ],
        'return_url'    => env('ICICI_RETURN_URL', rtrim(env('APP_URL', 'https://api.logiclabz.com'), '/') . '/api/v1/payment/callback'),
    ],

    'timezone' => 'Asia/Kolkata',
];

