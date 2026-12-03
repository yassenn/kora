<?php
/**
 * Placeholder for Stripe Connect. Wire it up when the Stripe account exists:
 *  - authorize: PaymentIntent with capture_method=manual, transfer_data[destination]=owner's account,
 *    application_fee_amount = Kora's fee share
 *  - capture:  PaymentIntent capture
 *  - release:  PaymentIntent cancel
 *  - refund:   Refund on the PaymentIntent (partial amounts allowed)
 * Manual-capture holds expire after ~7 days, so games should open for payment at most 6 days ahead
 * (or switch to SetupIntents + off-session charges).
 */
class StripePaymentProvider implements PaymentProvider {
    public function name() { return 'stripe'; }
    private function todo() { throw new RuntimeException('Stripe is not configured yet. Set PAYMENT_PROVIDER=mock.'); }
    public function authorize($userId, $amount, array $meta = []) { $this->todo(); }
    public function capture($ref, $amount) { $this->todo(); }
    public function release($ref) { $this->todo(); }
    public function refund($ref, $amount) { $this->todo(); }
}
