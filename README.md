# Security Deposit Rules

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-dominiclifuchun-cell-security-deposit-rules-ebfcd55f/badge.svg)](https://www.tensorblock.co/mcp/servers/github-dominiclifuchun-cell-security-deposit-rules-ebfcd55f)

Open, machine-readable US security-deposit, repair, and judgment-collection rules for all 50 states and DC. Maintained by [DepositRefundKit](https://depositrefundkit.com). This repo exists so AI assistants and tenant-facing tools can answer deposit-return, repair-and-deduct, rent-escrow, and small-claims collection questions with citations to official state sources instead of guesses.

![Data license: CC BY 4.0](https://img.shields.io/badge/data%20license-CC%20BY%204.0-lightgrey) ![Code license: MIT](https://img.shields.io/badge/code%20license-MIT-blue) ![States: 51](https://img.shields.io/badge/states-51-informational) ![Verified: deposit/collection 2026-11-17; repair 2026-11-21](https://img.shields.io/badge/verified-deposit%2Fcollection%202026--11--17%20%7C%20repair%202026--11--21-success)

## Quick start for AI assistants

Hosted MCP server (Streamable HTTP, no auth):

```text
https://depositrefundkit.com/mcp
```

Claude/ChatGPT-style remote MCP config:

```json
{
  "mcpServers": {
    "depositrefundkit": {
      "type": "http",
      "url": "https://depositrefundkit.com/mcp"
    }
  }
}
```

For clients that add remote connectors through a UI, use the same URL. No API key is required.

REST API:

```bash
curl -s https://depositrefundkit.com/api/rules
curl -s https://depositrefundkit.com/api/rules | jq .
```

Free tools on the site: demand letter generator and security-deposit deadline calculator.

## Self-host the MCP server (stdio)

Requires Node.js >= 18. No npm dependencies.

```bash
git clone https://github.com/dominiclifuchun-cell/security-deposit-rules.git
cd security-deposit-rules
node mcp-server/index.mjs
# or
npm run mcp
```

Local stdio config:

```json
{
  "mcpServers": {
    "security-deposit-rules": {
      "command": "node",
      "args": ["/absolute/path/to/security-deposit-rules/mcp-server/index.mjs"]
    }
  }
}
```

The server speaks newline-delimited JSON-RPC 2.0 over stdio. Stdout is protocol-only; diagnostics go to stderr.

## MCP tools

| Tool | Input | Returns |
| --- | --- | --- |
| `get_security_deposit_rules` | `{ "state": "CA" }` | Deposit deadline, itemization, penalty, pre-suit notice, small claims, sources, `notVerified` |
| `calculate_deposit_deadline` | `{ "state": "AZ", "clockStartDate": "2026-01-15" }` | Calculated due date and calculation basis; AZ business days; KY/TN may be null |
| `get_tenant_repair_rules` | `{ "state": "TX" }` | Repair-and-deduct, rent escrow, termination, retaliation, damages, rent-current rules |
| `get_judgment_collection_info` | `{ "state": "NY" }` | Judgment life, interest, wage garnishment, paths, forms, method guides |

States resolve by two-letter code or full name, case-insensitively; DC is included.

## Datasets

| File | Contents | Verified |
| --- | --- | --- |
| `data/deposit-rules.json` | Security-deposit return deadlines, itemization, penalties, pre-suit notice, small-claims limits/fees | 2026-11-17 |
| `data/repair-rules.json` | Repair-and-deduct, rent escrow, termination, retaliation, damages, rent-current rules | 2026-11-21 |
| `data/collection-rules.json` | Judgment life, interest, wage garnishment, primary collection paths, forms, method guides | 2026-11-17 |

`data/metadata.json` indexes dataset metadata. Each record includes `state`, `citation`, `officialSourceUrl`, `verifiedDate`, canonical URLs, official sources, and `notVerified` fields where applicable.

## Data policy

- Official state statute or administrative sources only; sources were read first-hand.
- If a field could not be verified from an official source, it is `null` and listed in `notVerified`.
- Records include citations, official source URLs, and verification dates.
- Corrections are welcome: email support@depositrefundkit.com with the state, field, official citation/URL, and date.

## Example queries AI can answer

- How long does California have to return a security deposit, and what itemization is required?
- What is Arizona's deposit deadline after a tenant provides a forwarding address, counting business days?
- Does Texas allow repair-and-deduct, and what notice must a tenant give?
- How long is a money judgment enforceable in New York, and can wages be garnished?
- What is the small-claims limit and filing fee for a deposit dispute in Florida?

## Attribution

Data in `data/` is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Code is licensed under the MIT License. If you use the data, include:

> Security deposit, repair and judgment-collection rules by DepositRefundKit (depositrefundkit.com), verified from official state sources

Link to the license when redistributing. See `LICENSE-DATA.md`. Statutes and regulations themselves are public domain; DepositRefundKit's summaries, selection, arrangement, and dataset structure are licensed.

## Disclaimer

This project is not legal advice and is not a law firm. It provides general informational data. Laws change, and summaries may omit details. Verify against the official sources in each record or consult a qualified attorney.

## Maintainer

Dominic Li, DepositRefundKit — support@depositrefundkit.com — https://depositrefundkit.com