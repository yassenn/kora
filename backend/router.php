<?php
/**
 * Router for PHP built-in development server
 * Maps clean URLs like /api/v1/health to .php files
 */

$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

// Strip trailing slash
$uri = rtrim($uri, '/');

// If empty, serve a default response
if ($uri === '') {
    header('Content-Type: application/json');
    echo json_encode(['status' => 'ok', 'message' => 'Kora API']);
    return true;
}

// Never execute anything inside uploads/ (user files).
if (strpos($uri, '/uploads/') === 0 && preg_match('/\.(php|phtml|phar)$/i', $uri)) {
    http_response_code(403);
    return true;
}

// Build the file path
$file = __DIR__ . '/' . ltrim($uri, '/');
if (substr($file, -4) !== '.php') {
    $file .= '.php';
}

if (file_exists($file)) {
    // Change to the directory of the target file so relative includes resolve correctly
    $origDir = getcwd();
    chdir(dirname($file));
    require $file;
    chdir($origDir);
    return true;
}

// If the requested resource is a static file, serve it
if ($uri !== '/' && file_exists(__DIR__ . $uri)) {
    return false;
}

// Default: 404
http_response_code(404);
header('Content-Type: application/json');
echo json_encode(['error' => 'Not Found', 'path' => $uri]);