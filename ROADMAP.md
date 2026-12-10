# Roadmap

This is a directional list, not a delivery commitment. The application currently serves one store; tenant isolation is not implemented. Please discuss major data-model or API changes before opening a PR.

## Contributor-ready work

- [ ] [Validate the OpenAPI spec in CI](https://github.com/Utkrsh2405/E-com/issues/1) and keep the API reference synchronized.
- [ ] [Publish a Postman collection](https://github.com/Utkrsh2405/E-com/issues/2) for the documented REST API.
- [ ] [Extract checkout copy into English locale resources](https://github.com/Utkrsh2405/E-com/issues/3) as a bounded first i18n step.
- [ ] [Add low-stock notifications](https://github.com/Utkrsh2405/E-com/issues/4) using the existing notification patterns.
- [ ] [Add webhook delivery logs](https://github.com/Utkrsh2405/E-com/issues/5) with redaction and safe retry semantics.
- [ ] [Document tenant isolation](https://github.com/Utkrsh2405/E-com/issues/6) before changing the data model.
- [ ] [Capture real screenshots and a setup walkthrough](https://github.com/Utkrsh2405/E-com/issues/7).
- [ ] [Add payment adapter contract tests](https://github.com/Utkrsh2405/E-com/issues/8) without live provider calls.
- [ ] [Add REST API route contract tests](https://github.com/Utkrsh2405/E-com/issues/9).
- [ ] [Add a fresh-install smoke test](https://github.com/Utkrsh2405/E-com/issues/10) for migrations and the repeatable seed.

## Already available

- Product discounts support code-based and automatic discount methods.
- Markets support market-specific pricing and currencies.
- Payment adapters: Razorpay, Stripe, Cashfree, and cash on delivery.
- Courier adapters: Shiprocket and Delhivery.

See the repository's [open issues](https://github.com/Utkrsh2405/E-com/issues) for scoped tasks and acceptance criteria.

After a real demo is available, maintainers can also submit the repository to contributor-discovery directories and relevant curated lists, and evaluate seasonal open-source programs. Those submissions require maintainer review and should not be made before the demo and contributor workflow are ready.
