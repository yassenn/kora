<?php
/**
 * The single source of truth for Kora's pricing.
 * Kora's fee = 10% of the pitch cost, never less than 5 €. Players split the total.
 * Override with FEE_RATE / FEE_MIN in .env.
 */
class Fees {
    public static function rate() { return (float)(getenv('FEE_RATE') ?: 0.10); }
    public static function minimum() { return (float)(getenv('FEE_MIN') ?: 5.00); }

    /** All amounts in euros, rounded to cents. per_player is rounded UP so the total is always covered. */
    public static function compute($pricePerHour, $durationMinutes, $players) {
        $pitchCost = round((float)$pricePerHour * ((int)$durationMinutes / 60), 2);
        $fee = $pitchCost > 0 ? round(max(self::minimum(), $pitchCost * self::rate()), 2) : 0.0;
        $total = round($pitchCost + $fee, 2);
        $players = max(1, (int)$players);
        $perPlayer = ceil(($total / $players) * 100) / 100;
        return [
            'pitch_cost' => $pitchCost,
            'fee' => $fee,
            'total' => $total,
            'per_player' => round($perPlayer, 2),
            'players' => $players,
        ];
    }

    public static function publicConfig() {
        return [
            'fee_rate' => self::rate(),
            'fee_min' => self::minimum(),
            'currency' => 'EUR',
            'payment_provider' => Payments::providerName(),
            'fill_deadline_hours' => Payments::deadlineHours(),
        ];
    }
}
