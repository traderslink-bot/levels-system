# Company Details AI Analysis

The Platform Company Details API owns user admission, the two owner subscriptions, request history, and in-app receipts. Runtime accepts a private authenticated read or start for an individual job. A boot-bound job ID allows reconnecting to a result or an in-flight request. Expired, changed or conflicting starts cannot replay the request. The Platform marks an uncertain job failed when Runtime restarts.

Company generation uses the current Admin Watchlist analysis format and shares its analysis service, eligible reference trade, current market history, candle context, catalyst research, session controls and daily budget. It has a separate cost-ledger trigger. Company requests do not add a ticker to the Watchlist, create or approve drafts, publish, or send notices from Runtime. Platform owns completion receipts.

Run the isolated test with `node_modules/.bin/tsx --test src/tests/member-analysis-executor.test.ts`. It covers both Watchlist format selections with a synthetic provider, current-session overnight reference trades, disabled generation, a closed budget, a failed request, repeated starts, expired requests and a Runtime replacement. Runtime uses no new database migration. Coordinate integration with Platform migration 0232/order 311 and the shared Company Details tab before a release.

The Company Details execution path identifies its private owner result destination before building the model request. Ordinary simplified Watchlist generation retains its owner review requirement. The regression in `src/tests/watchlist-simple-integration.test.ts` exercises the real generator, packet builder and response parser with an off-list symbol and the Watchlist set to simplified. Its market and model responses are local fixtures.
