# EP-06 · Subscription & Plans

**PRD Solution area:** cross-cutting: it gates the AI features of every other epic.

Reading Pro has two tiers. Free lets a learner try the whole study loop with small limits.
Pro raises those limits and unlocks the features that cost the most to run (AI meaning in
context, the AI review quiz). The learner always sees what their plan includes, what is left
and when it resets, and can upgrade without leaving the app.

Money flow (VietQR, SePay webhook, orders) is documented in [payment.md](../payment.md). This
epic owns the plan design: what a tier means, how limits are counted and why.

## US-17 · See what my plan includes and what I have used

As a learner, I can see my tier, when Pro ends, and how much of each limit I have used.

**Acceptance criteria**

```gherkin
Scenario: Usage meters
  Given I open "Mức sử dụng"
  Then each metered feature shows used / limit and when it resets
  And a feature the tier does not include shows as not part of the plan

Scenario: Plan state
  Given I open "Gói & thanh toán"
  Then I see one state: Free (never paid), Pro active, Pro ending soon, Pro expired,
    or Pro granted without payment
  And I see my paid orders
```

- The catalog (tiers, limits, periods, plan prices) lives in `src/shared/plan/plans.ts`. The
  server enforces those numbers and the client displays the same ones, so no doc or screen
  keeps its own copy.
- "Ending soon" starts a fixed number of days before Pro ends (`EXPIRING_SOON_DAYS`).

## US-18 · Hit a limit

As a learner on any tier, I am told clearly when a feature is outside my plan or used up.

**Acceptance criteria**

```gherkin
Scenario: Feature not in my tier
  Given a Pro-only feature has a limit of 0 on Free
  When I use it on Free
  Then the API refuses with plan.pro_required
  And the screen offers the plans

Scenario: Limit used up
  Given I have used all of a feature's limit in the current period
  When I use it again
  Then the API refuses with plan.quota_exceeded, with the limit and the reset time
  And nothing is generated

Scenario: Work that fails on our side
  Given a use was counted for an AI job that then fails
  Then the use is given back
```

- A use is counted **before** the work runs, in one atomic step, so parallel requests cannot
  pass the limit. Because a model call may still fail, the failure path gives the use back
  (`refundQuota`); today the AI review quiz does this.
- A limit of 0 means "not part of the tier", which is how Pro-only features are expressed
  without a second flag.
- Passage size (words per import, words per rewrite) is also a tier limit, in
  `PLAN_PASSAGE_LIMITS`; it is checked on import, not metered.

## US-19 · Upgrade to Pro

As a learner, I can buy Pro and have it active right after the transfer.

**Acceptance criteria**

```gherkin
Scenario: Buy a plan
  Given I pick a monthly or yearly plan on "/pricing"
  When I pay the QR on "/checkout/:orderId"
  Then the page turns to paid by itself, and my tier is Pro

Scenario: Buy again while Pro
  Given Pro is still active
  When I buy another plan
  Then the new months are added after the current end date

Scenario: Pro ends
  Given my paid period has passed
  Then my tier is Free again and Free limits apply
```

- Pro does not renew by itself; each purchase adds months.
- Refunds are only recorded, not processed. A real refund flow is out of scope for now.

## Design decisions

- **Tier is derived, not stored.** A user is Pro while a paid period runs, or when
  `User.tier` grants Pro outright (a complimentary account, e.g. for the e2e PRO login).
  Everything else is Free. See `loadPlan` in
  `src/server/modules/subscription/subscription-service.ts`.
- **Monthly limits follow the billing cycle**, not the calendar month. A cycle starts on the
  day Pro started (or the sign-up day on Free); an anchor on the 29th to 31st falls back to
  the last day of a short month. Buying Pro starts a fresh cycle and a fresh count. Daily
  limits (chat messages) reset at midnight in Vietnam time (UTC+7, no daylight saving). Rules:
  `src/server/modules/subscription/quota-period.ts`.
- **One counter row per (user, feature, period key).** The period key is the cycle start or
  the day, so a new period needs no cleanup job. Schema: `db/migrations/V4__subscription_and_quota.sql`.
- **Which features are metered** is the `METERED_FEATURES` list; adding a gated feature means
  adding it there with a period and a limit per tier, then calling `consumeQuota` before the
  work. Current callers: passage import, studio artifacts, passage chat, AI meaning in
  context, AI review quiz.

## Where to look

| Need | Owner |
|---|---|
| Tiers, limits, periods, prices, status schemas | `src/shared/plan/plans.ts` |
| Entitlement, counting, refund, status | `src/server/modules/subscription/subscription-service.ts` |
| Period boundaries | `src/server/modules/subscription/quota-period.ts` |
| Pricing, billing and usage screens | `src/client/features/subscription/` |
| Payment, webhook outcomes, deploy checklist | [payment.md](../payment.md) |

---
