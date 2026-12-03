<?php
class Payments {
    private static $provider = null;

    public static function provider() {
        if (self::$provider === null) {
            self::$provider = getenv('PAYMENT_PROVIDER') === 'stripe' ? new StripePaymentProvider() : new MockPaymentProvider();
        }
        return self::$provider;
    }
    public static function providerName() { return self::provider()->name(); }
    public static function deadlineHours() { return (int)(getenv('FILL_DEADLINE_HOURS') ?: 3); }
}
