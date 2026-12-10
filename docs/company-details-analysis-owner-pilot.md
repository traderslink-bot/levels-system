# Company Details AI Analysis

The Platform Company Details API owns user admission, the two owner subscriptions, request history, and in-app receipts. Runtime accepts a private authenticated read or start for an individual job. A boot-bound job ID allows reconnecting to a result or an in-flight request. Expired, changed or conflicting starts cannot replay the request. The Platform marks an uncertain job failed when Runtime restarts.

Company generation uses the current Admin Watchlist analysis format and shares its analysis service, eligible reference trade, current market history, candle context, catalyst research, session controls and daily budget. It has a separate cost-ledger trigger. Company requests do not add a ticker to the Watchlist, create or approve drafts, publish, or send notices from Runtime. Platform owns completion receipts.

Run the isolated test with `node_modules/.bin/tsx --test src/tests/member-analysis-executor.test.ts`. It covers both Watchlist format selections with a synthetic provider, current-session overnight reference trades, disabled generation, a closed budget, a failed request, repeated starts, expired requests and a Runtime replacement. Runtime uses no new database migration. Coordinate integration with Platform migration 0232/order 311 and the shared Company Details tab before a release.

The Company Details execution path identifies its private owner result destination before building the model request. Ordinary simplified Watchlist generation retains its owner review requirement. The regression in `src/tests/watchlist-simple-integration.test.ts` exercises the real generator, packet builder and response parser with an off-list symbol and the Watchlist set to simplified. Its market and model responses are local fixtures.

## Admin Watchlist overnight setting

Market Data has an owner-only Alpaca overnight data switch. Missing settings are Off. The Runtime persists the value in the existing provider settings file and applies it to Alpaca overnight polling and Company Details overnight reads. The Platform checks the same setting before requesting an Alpaca overnight Watchlist snapshot. Day-session feeds and other market tools retain their own provider settings.

## Watchlist storage

Admin Watchlist Storage lists completed analysis diagnostic copies, including the model response and supporting inputs. The owner can download redacted JSON or delete an eligible copy. A recent archive is held for one hour while retries can still update it. The runtime accepts only generated archive IDs and rechecks the listed modification time before deleting. Official analyses, approval records and delivery history live separately. The panel reads byte counts for selected active runtime files without opening their contents or the database.

Saved Watchlist analyses have a separate storage view. The total includes active and removed ticker review history and its generated image files. A removed ticker download contains its saved analyses, refreshes, owner edits and approval events across retained Watchlist runs. Deletion verifies inactivity, the listed file revisions and settled generation and delivery state. Active tickers also have their diagnostic copies protected from manual deletion. The totals use file metadata and only read the first event of each stored run for ticker identity.

The on-demand breakdown separates serialized AI request and response entries, other diagnostic records, the configured Watchlist candle cache, and Watchlist log file sizes. Removed ticker downloads link saved versions to captures by generation ID and group transport events by request ID. Expired, missing or mismatched captures are identified explicitly.

The owner can delete saved analyses, completed diagnostics, and generated candle cache files associated with removed tickers. The two authenticated mutation paths wait for the Runtime to load its Watchlist and recheck ticker status and the exact listed revision. Candle cleanup accepts only the Watchlist validation cache filename and directory format and is disabled in replay mode. Logs and shared market-data archives have no deletion action.
