<?php
/**
 * Development provider: every operation succeeds and nothing leaves anyone's bank.
 * Set MOCK_PAYMENTS_FAIL=1 to make authorisations fail (to test the "card declined" path).
 */
class MockPaymentProvider implements PaymentProvider {
    public function name() { return 'mock'; }

    public function authorize($userId, $amount, array $meta = []) {
        if (getenv('MOCK_PAYMENTS_FAIL') === '1') {
            throw new DomainException('Your card was declined. Try another payment method.', 402);
        }
        return 'mock_' . bin2hex(random_bytes(8));
    }
    public function capture($ref, $amount) { return true; }
    public function release($ref) { return true; }
    public function refund($ref, $amount) { return true; }
}
