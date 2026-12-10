# Security policy

## Reporting a vulnerability

Please do **not** report security vulnerabilities in public issues or pull requests. When repository private vulnerability reporting is enabled, use GitHub's private reporting flow:

[Report a vulnerability privately](https://github.com/Utkrsh2405/E-com/security/advisories/new)

Include the affected component, impact, and concise reproduction details. Avoid including real customer data or credentials. The maintainers will coordinate a fix and disclosure through the advisory.

If the private reporting link is unavailable, contact the repository owner privately through GitHub without posting technical details publicly. The owner must enable **Private vulnerability reporting** in the repository's security settings for the link to work.

## Scope and supported versions

The `main` branch is the currently supported development version. Do not test against systems you do not own or have explicit permission to assess.

## Secret handling

Never commit `.env` files, live payment keys, OAuth secrets, database credentials, or customer data. Use provider sandbox credentials for local testing and rotate any credential that may have been exposed.
