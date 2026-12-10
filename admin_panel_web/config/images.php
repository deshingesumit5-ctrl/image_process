<?php

return [
    /*
    | Standard output sizes per orientation.
    | Confirm with the client before changing these pixel targets.
    */
    'horizontal' => [
        'width' => (int) env('IMAGE_H_WIDTH', 1600),
        'height' => (int) env('IMAGE_H_HEIGHT', 1200),
    ],
    'vertical' => [
        'width' => (int) env('IMAGE_V_WIDTH', 1200),
        'height' => (int) env('IMAGE_V_HEIGHT', 1600),
    ],
    'max_upload_kb' => (int) env('IMAGE_MAX_UPLOAD_KB', 20480),
   'allowed_mimes' => [
    'image/jpeg', 'image/jpg', 'image/png', 'image/webp',
    'image/gif', 'image/bmp', 'image/x-ms-bmp',
    'image/avif', 'image/heic', 'image/heif', 'image/tiff',
],
    'rembg_url' => env('REMBG_URL', 'https://image-processing-service-1ka9.onrender.com/remove'),
    'process_url' => env('PROCESS_URL', 'https://image-processing-service-1ka9.onrender.com'),
];
