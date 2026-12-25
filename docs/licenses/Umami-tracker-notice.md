# Umami browser tracker attribution

Selected browser History API interception and DNT/keepalive concepts are adapted from
[Umami v3.5.1 src/tracker/index.ts](https://github.com/umami-software/umami/blob/4ec811d74d063710dc8f1785b629e8f02fe2c92b/src/tracker/index.ts),
commit 4ec811d74d063710dc8f1785b629e8f02fe2c92b; original file blob
614ed673eaa3abbf6354ca45590c8e853b7788f3.

MIT Copyright (c) 2022 Umami Software, Inc. <hello@umami.is>.
The unmodified [upstream MIT license](Umami-MIT.txt) has blob
eff41369347b0c5e88a96bd00c9266343b758e7a.

Adaptation in web/src/utils/visit-analytics-tracker.ts: only public committed
Swup routes; no full URL, title, screen, identity/session, cookies,
storage, error reporting, third-party transport, or arbitrary custom events.
Engagement is a separate local per-view, visible-time counter. No upstream server or
dashboard code is used by this adapter.

Optional configured click events adapt the upstream explicit data-attribute approach; no arbitrary event properties. Optional hard-document performance metrics use the unmodified official Apache-2.0 [web-vitals 5.1.0 standard module](../../web/src/vendor/web-vitals/README.md), not Umami’s performance implementation. Unsupported metrics are omitted. Swup soft navigation and BFCache restoration measurements are intentionally excluded, since this adapter does not attribute those metrics to a new document.
