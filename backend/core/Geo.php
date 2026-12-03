<?php
class Geo {
    /** Great-circle distance in km. */
    public static function km($lat1, $lng1, $lat2, $lng2) {
        $r = 6371.0;
        $dLat = deg2rad($lat2 - $lat1);
        $dLng = deg2rad($lng2 - $lng1);
        $a = sin($dLat / 2) ** 2 + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLng / 2) ** 2;
        return $r * 2 * atan2(sqrt($a), sqrt(1 - $a));
    }

    /**
     * With ?lat=&lng= adds distance_km to each row (rows need latitude/longitude), drops rows beyond
     * ?radius_km= and sorts nearest first when ?sort=distance (default when coordinates are given).
     * Rows without coordinates are kept, at the end.
     */
    public static function applyDistance(array $rows, array $f) {
        if (!isset($f['lat'], $f['lng']) || !is_numeric($f['lat']) || !is_numeric($f['lng'])) return $rows;
        $lat = (float)$f['lat'];
        $lng = (float)$f['lng'];
        $radius = isset($f['radius_km']) && is_numeric($f['radius_km']) ? (float)$f['radius_km'] : null;
        foreach ($rows as $r) {
            $r->distance_km = ($r->latitude !== null && $r->longitude !== null)
                ? round(self::km($lat, $lng, (float)$r->latitude, (float)$r->longitude), 1) : null;
        }
        if ($radius !== null) {
            $rows = array_values(array_filter($rows, fn($r) => $r->distance_km === null || $r->distance_km <= $radius));
        }
        if (($f['sort'] ?? 'distance') === 'distance') {
            usort($rows, function ($a, $b) {
                if ($a->distance_km === null) return $b->distance_km === null ? 0 : 1;
                if ($b->distance_km === null) return -1;
                return $a->distance_km <=> $b->distance_km;
            });
        }
        return $rows;
    }
}
