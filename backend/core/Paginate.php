<?php
class Paginate {
    /**
     * ?page= (1-based) & ?limit= (default 50, max 100). Sets X-Total-Count / X-Page headers so
     * list responses stay plain arrays for older clients.
     */
    public static function slice(array $rows, array $f) {
        $limit = isset($f['limit']) ? max(1, min(100, (int)$f['limit'])) : 50;
        $page = isset($f['page']) ? max(1, (int)$f['page']) : 1;
        if (!headers_sent()) {
            header('X-Total-Count: ' . count($rows));
            header('X-Page: ' . $page);
            header('Access-Control-Expose-Headers: X-Total-Count, X-Page');
        }
        return array_slice(array_values($rows), ($page - 1) * $limit, $limit);
    }
}
