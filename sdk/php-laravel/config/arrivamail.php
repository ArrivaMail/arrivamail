<?php

return [
    'api_key' => env('ARRIVAMAIL_API_KEY'),
    'base_url' => env('ARRIVAMAIL_BASE_URL', 'https://api.arrivamail.com'),
    // Which address Laravel's mail leaves from: an inbox id, or an address.
    'from_inbox_id' => env('ARRIVAMAIL_FROM_INBOX_ID'),
    'from_address' => env('ARRIVAMAIL_FROM_ADDRESS'),
];
