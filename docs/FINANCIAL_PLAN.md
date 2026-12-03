# Kora: financial plan

This replaces the old Year-1 plan. The pricing rule below is taken from the code. The projections are carried over from the previous plan and **have not been re-derived**; treat every figure in sections 3 to 5 as an unverified assumption.

## 1. Fee rule (implemented)
Source of truth: `backend/core/Fees.php`.

- Kora fee = `max(5 EUR, 10% of the pitch price)`, where the pitch price is the pitch's hourly price times `duration / 60`, rounded to cents. If the pitch cost is 0, the fee is 0.
- Total = pitch cost + fee. Players split the total evenly; each share is rounded **up** to the cent so the total is always covered.
- Overridable with `FEE_RATE` (default `0.10`) and `FEE_MIN` (default `5.00`) in `backend/.env`. The app reads the live values from `GET /api/v1/config.php`. Currency is EUR.
- Each share is held when a player joins and charged when the game reaches the organiser's minimum number of players. If the game does not fill by the deadline (`FILL_DEADLINE_HOURS`, default 3), all holds are released. Surplus collected above the total is refunded after the game.
- Payment provider: `mock` today. Stripe is a placeholder (see DEPLOY.md), so no real money moves yet.
- Pitch owners see their earnings from real bookings at `GET /api/v1/earnings.php`.

Example (derived from the rule, not from the old plan): a 60 EUR/hour pitch for 60 minutes gives a 6 EUR fee and a 66 EUR total. A 30 EUR pitch cost gives the 5 EUR minimum fee, because 10% would be 3 EUR.

## 2. Superseded assumptions
- The previous plan assumed a **5% commission** on bookings. The code charges `max(5 EUR, 10%)`, so every revenue figure built on 5% is out of date.
- The previous plan listed a "Premium Organizer Tier" ($9.99/mo) and "In-App Advertising" (featured pitch listings, $50/week). Nothing in `backend/` implements either. TODO: confirm whether they are still planned.
- The previous plan quoted dollars; the app charges in EUR. TODO: confirm the business currency.

## 3. Initial setup budget (previous plan, unverified)
Estimated total for launch: $15,000.

| Item | Description | Estimate |
| :--- | :--- | :--- |
| Cloud infrastructure | Servers, SSL, load balancers | $1,500 |
| Legal and compliance | Terms of Service, Privacy Policy, GDPR audit | $3,500 |
| Brand identity | Logo, UI/UX refinement, assets | $2,000 |
| Marketing materials | Pitch banners (QR codes), signage | $4,000 |
| Initial working capital | Emergency fund, small tool subscriptions | $4,000 |

## 4. Monthly operating costs at month 12 (previous plan, unverified)
About $8,500 per month: hosting and API fees $800 (server, FCM, SendGrid, Maps API), marketing and acquisition $5,000, maintenance and support $2,000, other $700.

## 5. Year-1 forecast (previous plan, unverified, built on the old 5% commission)

| Metric | Months 1-3 | Months 4-9 | Months 10-12 |
| :--- | :--- | :--- | :--- |
| Average monthly users | 1,500 | 25,000 | 100,000 |
| Revenue | $4,500 | $112,500 | $450,000 |
| Expenses | $18,000 | $36,000 | $25,500 |
| Gross profit | ($13,500) | $76,500 | $424,500 |

Previous annual summary: revenue $567,000, expenses $79,500, EBITDA $487,500, about 20% tax, net profit $390,000. Assumptions then: 15% of active users make 2+ bookings per month, $60 average booking value per pitch hour, and 2.9% + $0.30 payment processing fees.

TODO: confirm and rebuild the forecast on the actual fee rule (`max(5 EUR, 10%)`), real pricing and EUR before using any of these numbers.
