# Integration contracts

Provider integrations are isolated behind TypeScript contracts and registries; a new provider should not add provider-specific branches to checkout or order workflows.

## Payments

- Contract: [`PaymentAdapter`](../src/lib/payments/types.ts)
- Provider registry: [`src/lib/payments/registry.ts`](../src/lib/payments/registry.ts)
- Implementations: [`src/lib/payments/adapters/`](../src/lib/payments/adapters/)
- Add the provider ID to `PaymentProviderId` and register its factory in `factories`.

Implement `createPayment`, `verifyWebhook`, `refund`, and `getStatus`. Verify webhook signatures against the raw request body before accepting events. Normalize provider events to the shared statuses, throw explicit errors on failed verification/provider operations, and never return secret credentials to the browser. Amounts are represented in integer minor units.

## Couriers

- Contract: [`CourierAdapter`](../src/lib/couriers/types.ts)
- Provider registry: [`src/lib/couriers/registry.ts`](../src/lib/couriers/registry.ts)
- Implementations: [`src/lib/couriers/`](../src/lib/couriers/)
- Add the provider ID to `CourierProviderId` and register its factory in `factories`.

Implement serviceability, rates, shipment creation, labels, tracking, cancellation, and authenticated webhook normalization. Map provider-specific tracking states to the shared `NormalizedTrackingEvent` states; verify webhook authenticity before returning an event.

## Credentials and tests

Credentials belong in the encrypted IntegrationConfig vault, not in source files or committed environment examples. Use sandbox accounts for local work. New adapters should add focused tests for status mapping, validation, webhook signature handling, and provider error behavior. Do not call live provider APIs from automated tests.

See [the roadmap](../ROADMAP.md) for related adapter-contract and webhook logging work.
