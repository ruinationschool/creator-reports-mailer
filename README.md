# Creator Reports Mailer

A private, self-hosted Google Apps Script template for indie creators. Get recurring email reports from your own Steamworks, Facebook Page Insights, itch.io and optionally X accounts, with no third-party analytics server. The project runs on **your** Google account, uses credentials you configure, and sends reports to an email address you select. This is a downloadable template, not a hosted service or Marketplace app.

## Features

| Source | Report |
| --- | --- |
| Steamworks Financial API | Previous complete month, net USD sales before revenue share, net packages, per-app breakdown, top 3 country codes, explicitly labeled share estimate and optional estimate of carryover/shortfall to $100. |
| Meta Page Insights | Monthly views, prior-month comparison, unique audience over last 28 days, current followers and likes. |
| X (optional, paid API) | Previous UTC month's published posts, current followers, cumulative impressions and engagement, top 3 posts. Disabled by default. |
| itch.io | Cumulative project earnings, views, downloads and purchases, plus changes between privately saved monthly snapshots. |

Actual payout receipts, historical itch.io monthly earnings, and traffic referrers are **not** magically available through these endpoints. Steam Traffic Breakdown and itch.io [Analytics](https://itch.io/dashboard/analytics) are useful manual sources. BOOTH payouts can be read from the shop's payout notice email, or the [sales portal](https://manage.booth.pm/sales); BOOTH, Patreon, DuskPlay and Unity Asset Store do not have integrations in this template. No Gmail inbox read permission is requested.

## Setup (v0.5 beta)

1. Create a new **private** Apps Script project at https://script.google.com/home. Do not use the template as a publicly deployed web app. In the editor, replace the default Code.gs with the contents of this repository's Code.gs. Create an additional script file named SocialPlatforms.gs and paste the matching file from this repository. Create another script file named `RevenuePlatforms.gs` for optional Gumroad and YouTube revenue reports.
2. In Project Settings enable **Show appsscript.json manifest file in editor** and replace its contents with the included appsscript.json. Save.
3. In Project Settings → Script Properties, add the settings below. Only configure platforms you actually use. Never commit keys in code or send them through chat.
4. In the editor select and run each applicable test function (**testSteamReport**, **testFacebookReport**, **testItchReport**, **testXReport** only after enabling paid X API). When asked to authorize Google services, review the scopes. Check your email for a clearly labeled real-data test.
5. Run **installMonthlyReports** once. It creates daily-window monthly triggers: all enabled Steam, Facebook, itch.io and X reports on day 25 at 11:00–12:00 in REPORT_TIMEZONE. Confirm the trigger list. The first itch test creates a baseline; later reports show change between dated snapshots, not calendar-month totals. Existing users with scheduled triggers from earlier versions should edit their trigger dates to day 25 (installers intentionally avoid duplicates). No computer needs to remain on.
6. To stop reports, delete the corresponding time trigger in Apps Script and revoke the platform key if no longer needed. To change a schedule, edit the trigger in Apps Script. To replace a key, update Script Properties; do not publish your configured project.

| Script property | Value |
| --- | --- |
| REPORT_EMAIL | Your own recipient email (required). |
| REPORT_TIMEZONE | IANA timezone, e.g. UTC or Asia/Bangkok. |
| STEAM_FINANCIAL_API_KEY | Financial API Group key from [Steamworks Manage Groups](https://partner.steamgames.com/pub/groups/). Ordinary consumer keys are not enough. |
| STEAM_REVENUE_SHARE_PCT | Your contractual share; default 70% is only an estimate. |
| STEAM_CARRYOVER_START_MONTH | Optional YYYY-MM: first unpaid month, if known. No automatic assumption about payments; remove/update after payouts. |
| FB_PAGE_ID | Numeric Page ID which you own/manage. |
| FB_PAGE_TOKEN | Page token with read_insights, pages_read_engagement, pages_show_list as needed. Use [Graph API Explorer](https://developers.facebook.com/tools/explorer/) and confirm expiry with the [Access Token Debugger](https://developers.facebook.com/tools/debug/accesstoken/). A user token is exchanged in memory for the selected Page if required; long-lived tokens should be preferred. |
| X_ENABLE_PAID_API | Optional; set to `true` only if you accept billed API reads. Blank or false disables X. |
| X_BEARER_TOKEN | Optional X API v2 Bearer Token from your [Developer Console](https://console.x.com/). Leave absent until ready. |
| X_USERNAME | Your own account handle, without @. |
| ITCH_API_KEY | Your own [itch.io account API key](https://itch.io/user/settings/api-keys). The API key is unscoped; this script only performs read requests to /profile and /profile/games. |

Never share the project after configuring it. Your private script properties hold credentials; your email body contains reporting data. No credentials or real account identifiers are included here. The template stores only minimal itch.io cumulative metrics for comparison. Do not paste keys into GitHub issues, logs, or public screenshots. Tokens may expire and platform APIs may change; inspect Apps Script Executions on errors and update keys yourself.

## Where to obtain credentials

Use the official account and developer pages below. Some links require sign-in. Create credentials using the account that owns the storefront or channel, and store them only in Apps Script → Project Settings → Script Properties.

| Platform | Credential setup / official links | Required access |
| --- | --- | --- |
| Steam | [Steamworks Financial API groups](https://partner.steamgames.com/pub/groups/) · [Financial API documentation](https://partner.steamgames.com/doc/webapi/IPartnerFinancialsService) | Financial API Group key with access to the relevant games. |
| Facebook Pages | [Meta developer apps](https://developers.facebook.com/apps/) · [Graph API Explorer](https://developers.facebook.com/tools/explorer/) · [Token Debugger](https://developers.facebook.com/tools/debug/accesstoken/) | `pages_show_list`, `pages_read_engagement`, `read_insights`; select your Page. |
| Instagram | [Meta developer apps](https://developers.facebook.com/apps/) · [Instagram Insights setup](https://developers.facebook.com/documentation/instagram-platform/insights) | Professional account and mode-specific insights permissions listed below. |
| itch.io | [Account API Keys](https://itch.io/user/settings/api-keys) | Own account key; script only reads account and game statistics. |
| X | [X Developer Console](https://console.x.com/) · [API pricing](https://docs.x.com/x-api/getting-started/pricing) | Bearer token, public read access; explicitly opt into billed API reads. |
| DeviantArt | [Register an application](https://www.deviantart.com/developers/register) · [OAuth documentation](https://deviantart.readme.io/docs/authentication) | Client ID and secret, client credentials grant. |
| YouTube public statistics | [Google Cloud credentials](https://console.cloud.google.com/apis/credentials) · [Enable YouTube Data API](https://console.cloud.google.com/apis/library/youtube.googleapis.com) | API key restricted to YouTube Data API v3. |
| YouTube revenue | [Google Cloud OAuth credentials](https://console.cloud.google.com/apis/credentials) · [Enable YouTube Analytics API](https://console.cloud.google.com/apis/library/youtubeAnalytics.googleapis.com) · [Authorization instructions](https://developers.google.com/youtube/reporting/guides/authorization) · [OAuth Playground](https://developers.google.com/oauthplayground/) | Own OAuth client credentials and refresh token with `yt-analytics-monetary.readonly`; use offline access, not an API key. OAuth apps in testing can have short-lived refresh tokens. |
| Gumroad | [Advanced settings](https://gumroad.com/settings/advanced) · [API documentation](https://gumroad.com/api) · [Authorized applications](https://gumroad.com/settings/authorized_applications) | Register an app and create an access token; grant `view_sales` and `view_payouts` where configurable. |
| Bluesky | [Bluesky](https://bsky.app/) | Public handle only, no credentials. |

Only configure the features you actually use. Never commit keys, put API tokens in links, or share a configured project. Public dashboards and APIs can have different definitions and billing.

## Optional promotion channels (v0.2)

These sources have separate settings and a separate installer. Leave properties absent to skip them. After configuring a supported source, run `testOptionalSocialReports`, then `installOptionalSocialReports` to schedule day 25 at 11:00–12:00. Do not share credentials. No extra Google OAuth scopes are needed.

| Channel | Settings | Data |
| --- | --- | --- |
| [Instagram](https://developers.facebook.com/documentation/instagram-platform/insights) | `IG_ACCOUNT_ID`, `IG_ACCESS_TOKEN`, optional `IG_LOGIN_MODE=instagram` (otherwise Facebook login) | Professional account prior UTC month views, reach, profile visits, interactions, current followers. Permissions: Instagram login `instagram_business_basic`, `instagram_business_manage_insights`; Facebook login `instagram_basic`, `instagram_manage_insights`, `pages_read_engagement`. |
| [DeviantArt](https://deviantart.readme.io/reference/user_profile) | `DA_CLIENT_ID`, `DA_CLIENT_SECRET`, `DA_USERNAME` | Public profile stats snapshot; client credentials flow; no private analytics or earnings. |
| [YouTube](https://developers.google.com/youtube/data/reference/rest/v3/channels/list) | `YOUTUBE_API_KEY`, `YOUTUBE_CHANNEL_ID` | Public subscriber count, cumulative views, public video count. |
| [Bluesky](https://github.com/bluesky-social/bsky-docs/blob/main/docs/advanced-guides/api-directory.mdx) | `BLUESKY_HANDLE` (no API key required) | Public follower, following, and post counts. |
| [pixiv](https://www.pixiv.help/hc/en-us/articles/54499251340825-What-are-Access-Analytics) | Not supported by verified public creator analytics API. | Access Analytics is a Premium dashboard feature. |
| DLsite | No verified public seller analytics API. | Use official creator reporting tools; no private endpoints or scraping. |

Optional integrations have mock coverage only until you supply your own credentials. All reported values are clearly labeled as monthly or snapshot data. Missing metrics are unavailable, not zero. API limits, access and token expiration may vary.

## Optional revenue integrations (v0.3)

Configure only the sources you use. Run `testOptionalRevenueReports`, then `installOptionalRevenueReports` to schedule a report on day 25, after month-end reporting latency. No trigger or network call occurs when credentials are absent.

| Source | Settings | Report |
| --- | --- | --- |
| [Gumroad API](https://gumroad.com/api) | `GUMROAD_ACCESS_TOKEN` with read-only `view_sales` and `view_payouts` permissions | Gross sales, refunds, after-refund sales, per-product breakdown, payout records and status; cash and sales are distinct. |
| [YouTube Analytics API](https://developers.google.com/youtube/analytics/reference/reports/query) | `YT_REVENUE_CLIENT_ID`, `YT_REVENUE_CLIENT_SECRET`, `YT_REVENUE_REFRESH_TOKEN`; optional `YT_REVENUE_CHANNEL_ID`, `YT_REVENUE_CURRENCY` (USD) | Prior calendar month's estimated total/ad revenue and top 3 countries by estimated revenue, not confirmed AdSense payments. Use OAuth with `https://www.googleapis.com/auth/yt-analytics-monetary.readonly` and offline access. Enable the YouTube Analytics API in your Google Cloud project; obtain your own refresh token via an approved OAuth flow. Do not share or commit credentials. |

Gumroad uses the official aggregate sales summary and payout endpoints, with no customer email or bank destination data in the report. Sales after refunds are not cash received and do not subtract all deductions; completed payouts are platform status and scoped to records created in that reporting month. If a scope is missing, that section is unavailable. YouTube revenue requires a monetized channel and authorization from its owner; recent estimates may lag or change. Optional modules are mock-tested; live requests require your own token.

## Data limitations

- X is optional and disabled by default. No X requests or scheduled trigger unless explicitly enabled and a token is set. X uses [pay-per-use API billing](https://docs.x.com/x-api/getting-started/pricing); check credit spending limits before enabling. Each report reads at most 500 posts and indicates truncation. Post metrics are cumulative at retrieval for posts published in the previous UTC month, not total monthly account impressions, link clicks or unique reach. Current followers are a snapshot. Public data only; no posts are created.

- Steam net revenue estimates are not official final payments, cash received or tax guidance. Payout threshold is modeled at US$100, and carryover is only estimated from the month you specify. Package counts may include bundles and DLC; not unique customers.
- Facebook views are impressions/events, not unique users. The 28-day unique count is separate from full-month views. Page identity is validated; if data is incomplete the report fails rather than inventing zeros. Standard Meta developer access may be limited to Pages you manage.
- itch.io API totals are cumulative. Differences are measured between dated snapshots, not the official monthly ledger. Missing earnings are unavailable, not zero. Other currencies are listed separately. Projects outside the account's own itch.io URL (custom domains or collaborators) are excluded.
- This public template has **mock tests**, not a guarantee of a successful connection with every account. Test your own setup before relying on it. It does not advertise products, change content, request payouts, or write to any store.

## Testing

With Node.js, run `node test.js` in this repository. No real network calls or credentials are needed. The Apps Script platform itself is exercised by the individual live test functions above.

Unofficial community template, not affiliated with Valve, Meta, Google or itch.io.


## Optional discovery, community and paid-ad reports (v0.5)

Create a script file named **DiscoveryPlatforms.gs** and paste the matching source. Use Script Properties only. Each source is disabled until all required settings are supplied. Run `testDiscoveryReports` for a clearly labeled real-data test, then `installDiscoveryReports` to schedule day 25, 11:00–12:00. No new privileges or ad spend are enabled by installing the file. Test with your own account before relying on it.

| Source | Script Properties | Metrics / how to enable |
|---|---|---|
| Google Search Console | `DISCOVERY_GOOGLE_CLIENT_ID`, `DISCOVERY_GOOGLE_CLIENT_SECRET`, `DISCOVERY_GOOGLE_REFRESH_TOKEN`, `GSC_PROPERTIES` (comma-separated exact siteUrl values; including platform properties) | Top 10 actual queries and pages/posts, top 3 countries by clicks, clicks/impressions/CTR; [Search Console](https://search.google.com/search-console), [enable API](https://console.cloud.google.com/apis/library/searchconsole.googleapis.com), [OAuth credentials](https://console.cloud.google.com/apis/credentials), [API reference](https://developers.google.com/webmaster-tools/v1/searchanalytics/query). Use `webmasters.readonly`. Verify your own property first. |
| Google Analytics 4 | same DISCOVERY_GOOGLE credentials with `analytics.readonly`, `GA4_PROPERTY_ID`, optional `GA4_TIMEZONE` | Top 10 session source/medium, engaged sessions, configured key events. [GA4 Data API](https://console.cloud.google.com/apis/library/analyticsdata.googleapis.com). Only your verified own website/property, not Steam's store. |
| TikTok | `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`, `TIKTOK_REFRESH_TOKEN` | Profile and public-video stats for previous month's posts, cumulative at retrieval. [Developer portal](https://developers.tiktok.com/apps/), [Display API](https://developers.tiktok.com/doc/display-api-get-started); own app approval and consent for user.info.basic, user.info.stats, video.list; refresh tokens may rotate. |
| Discord | `DISCORD_GUILD_ID`, `DISCORD_BOT_TOKEN` | Approximate member/online snapshot for your server; no member or message collection. [Developer portal](https://discord.com/developers/applications), [Guild API](https://docs.discord.com/developers/resources/guild#get-guild). Invite your own bot with minimal permissions; no administrator or message-content access needed. |
| Twitch | `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`, `TWITCH_REFRESH_TOKEN`, `TWITCH_BROADCASTER_ID` | Own current follower count. [Developer console](https://dev.twitch.tv/console/apps), [OAuth](https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/), [channel reports](https://dev.twitch.tv/docs/api/reference/channels#get-channel-followers). Authorize the broadcaster, moderator:read:followers scope. No user identities in report. |
| Newsletter (Mailchimp) | `MAILCHIMP_API_KEY` | Campaigns sent in previous UTC month, sends, open/click rates and unique clicks as of retrieval. [API keys](https://mailchimp.com/help/about-api-keys/), [reports](https://mailchimp.com/developer/marketing/api/reports/list). API key is broadly scoped; script uses only GET aggregate reports. |
| Meta Ads | `META_ADS_ACCOUNT_ID`, `META_ADS_ACCESS_TOKEN`, optional `META_ADS_API_VERSION` (v27.0), `META_ADS_TIMEZONE` | Campaign spend, impressions, link clicks, CTR and CPC. [Meta Apps](https://developers.facebook.com/apps/), [Ads Insights](https://developers.facebook.com/docs/marketing-api/insights/), use ads_read on own ad account; no ad-management permissions required. |
| Google Ads | `GOOGLE_ADS_CUSTOMER_ID`, `GOOGLE_ADS_CLIENT_ID`, `GOOGLE_ADS_CLIENT_SECRET`, `GOOGLE_ADS_REFRESH_TOKEN`, optional `GOOGLE_ADS_API_VERSION` (v26), `GOOGLE_ADS_TIMEZONE`, `GOOGLE_ADS_LOGIN_CUSTOMER_ID`, `GOOGLE_ADS_DEVELOPER_TOKEN` if needed by your access model | Campaign spend, impressions, clicks, CTR, CPC and configured conversion metrics. [API access setup](https://developers.google.com/google-ads/api/docs/api-policy/developer-token), [OAuth](https://developers.google.com/google-ads/api/docs/oauth/overview), [reporting](https://developers.google.com/google-ads/api/docs/reporting/overview). OAuth adwords scope grants broader capability to the authorized app, but this module only runs read-only GAQL reports; no ad creation or budget changes. |

Do not use a token issued to a mismatched account. OAuth refresh tokens must be stored privately; obtain them through authorized offline access of your own application, with only required scopes. Google OAuth apps in testing may have short-lived refresh tokens. Set account time zones to match reporting portals. No source infers sales from clicks, or Steam wishlists from a configured ad conversion. Google Search Console suppresses some queries; absent rows are not necessarily zero. Distinguish snapshots, cumulative metrics on cohorts, and previous-calendar-month metrics.

### Sources without a supported automatic integration

- Reddit commercial API use requires explicit approval/contract: [policy](https://support.reddithelp.com/hc/en-us/articles/14945211791892-Developer-Platform-Accessing-Reddit-Data). No API or scraping workaround is included. Use permitted own analytics and tagged links.
- For Facebook game groups, game forums, creator outreach, podcasts, newsletters outside Mailchimp, or curated lists, use individual campaign links tagged with UTM parameters, where permitted. Do not scrape groups or collect member identities.
- [Steam UTM Analytics](https://partner.steamgames.com/doc/marketing/utm_analytics) tracks visits and certain conversions for tagged store links, subject to attribution and login limitations. Use unique utm_source, utm_medium, utm_campaign and distinguish paid vs organic. Compare tracked wishlists and purchases, not just clicks. The Financial API does not provide all these marketing reports.
- Pixiv, DLsite and BOOTH: use official creator dashboards, exports or payout e-mails when permitted. This template does not claim unsupported private analytics APIs.
- Paid marketing cost must be tracked separately from store revenue, and results must use a compatible attribution window. No automatic ad purchases or posts.
- Run `node test-discovery.js` for mock tests covering disabled defaults, report calculations, eight optional sources, scheduling and dedupe. Live connections require configured credentials.

