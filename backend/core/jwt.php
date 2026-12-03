<?php
/**
 * Minimal HS256 JWT. Hardened: fixed algorithm (rejects "none"/other algs), constant-time
 * signature check, strict base64url, required exp, nbf/iat sanity, secret length check.
 * (A drop-in replacement for firebase/php-jwt's encode/decode for this one algorithm.)
 */
class SimpleJWT {
    private static $secret;
    const LEEWAY = 30; // seconds of clock skew allowed

    private static function init() {
        $secret = getenv('JWT_SECRET');
        if (empty($secret)) {
            throw new RuntimeException('JWT_SECRET is not set in environment variables');
        }
        if (strlen($secret) < 32) {
            error_log('[Kora] JWT_SECRET is shorter than 32 characters; use a long random value.');
        }
        self::$secret = $secret;
    }

    public static function encode($payload) {
        self::init();
        $payload = (array)$payload;
        $payload['iat'] = $payload['iat'] ?? time();
        if (!isset($payload['exp'])) $payload['exp'] = time() + 3600;
        $h = self::b64e(json_encode(['typ' => 'JWT', 'alg' => 'HS256']));
        $p = self::b64e(json_encode($payload));
        $sig = self::b64e(hash_hmac('sha256', "$h.$p", self::$secret, true));
        return "$h.$p.$sig";
    }

    /** @return object|false payload, or false if the token is invalid/expired */
    public static function decode($jwt) {
        self::init();
        if (!is_string($jwt) || strlen($jwt) > 4096) return false;
        $parts = explode('.', $jwt);
        if (count($parts) !== 3) return false;
        [$h, $p, $s] = $parts;

        $header = json_decode(self::b64d($h) ?: '', true);
        if (!is_array($header) || ($header['alg'] ?? null) !== 'HS256') return false;

        $expected = hash_hmac('sha256', "$h.$p", self::$secret, true);
        $given = self::b64d($s);
        if ($given === false || !hash_equals($expected, $given)) return false;

        $payload = json_decode(self::b64d($p) ?: '');
        if (!is_object($payload) || !isset($payload->exp) || !is_numeric($payload->exp)) return false;
        $now = time();
        if ($payload->exp < $now - self::LEEWAY) return false;
        if (isset($payload->nbf) && $payload->nbf > $now + self::LEEWAY) return false;
        if (isset($payload->iat) && $payload->iat > $now + self::LEEWAY) return false;
        return $payload;
    }

    private static function b64e($data) {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }

    private static function b64d($data) {
        if (!preg_match('/^[A-Za-z0-9_-]*$/', $data)) return false;
        $pad = strlen($data) % 4;
        if ($pad) $data .= str_repeat('=', 4 - $pad);
        return base64_decode(strtr($data, '-_', '+/'), true);
    }
}
