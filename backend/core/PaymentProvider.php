<?php
/**
 * What Kora needs from a payment processor. Amounts are euros.
 * authorize() holds money on the player's card; capture() takes it; release() drops the hold;
 * refund() returns (part of) captured money. Each returns true or throws.
 */
interface PaymentProvider {
    public function name();
    /** @return string provider reference for the hold */
    public function authorize($userId, $amount, array $meta = []);
    public function capture($ref, $amount);
    public function release($ref);
    public function refund($ref, $amount);
}
