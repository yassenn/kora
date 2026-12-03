// Pricing must match backend/core/Fees.php exactly — these cases mirror backend/tests/run.php.
import { computeBooking, playersForSize, formatPrice, setFeeRule, toLocalDateString } from '../src/utils/format';

describe('computeBooking', () => {
    afterEach(() => setFeeRule(0.1, 5));

    it('charges the 5 € minimum fee on cheap bookings', () => {
        const b = computeBooking(30, 60, '5v5');
        expect(b.pitchCost).toBe(30);
        expect(b.fee).toBe(5);
        expect(b.total).toBe(35);
        expect(b.players).toBe(10);
        expect(b.perPlayer).toBe(3.5);
    });

    it('charges 10% once that is above 5 €', () => {
        const b = computeBooking(60, 90, '7v7');
        expect(b.pitchCost).toBe(90);
        expect(b.fee).toBe(9);
        expect(b.total).toBe(99);
        expect(b.players).toBe(14);
    });

    it('splits over the organiser minimum and rounds each share up to the cent', () => {
        const b = computeBooking(60, 60, '5v5', 6);
        expect(b.total).toBe(66);
        expect(b.players).toBe(6);
        expect(b.perPlayer).toBe(11);
        const odd = computeBooking(50, 60, '5v5', 7); // 55 € / 7 = 7.857… → 7.86
        expect(odd.perPlayer).toBe(7.86);
        expect(odd.perPlayer * 7).toBeGreaterThanOrEqual(odd.total);
    });

    it('uses the fee rule from the server', () => {
        setFeeRule(0.15, 4);
        const b = computeBooking(100, 60, '5v5');
        expect(b.fee).toBe(15);
    });

    it('is free of fees when the pitch is free', () => {
        expect(computeBooking(0, 60, '5v5').fee).toBe(0);
    });
});

describe('helpers', () => {
    it('maps sizes to player counts', () => {
        expect(playersForSize('5v5')).toBe(10);
        expect(playersForSize('11v11')).toBe(22);
        expect(playersForSize(undefined)).toBe(10);
    });

    it('formats euros', () => {
        expect(formatPrice('abc')).toBe('—');
        expect(formatPrice(12.5)).toMatch(/12,50/);
    });

    it('formats local dates without timezone shifts', () => {
        expect(toLocalDateString(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
    });
});
