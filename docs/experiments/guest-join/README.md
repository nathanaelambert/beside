# Concurrent guest joins

## Bilingual QR test · 2026-12-15

[Watch the full second run (MP4, 3:29)](bilingual-run-2.mp4) ·
[Run 1 measurements (CSV)](bilingual-run-1.csv) ·
[Run 2 measurements (CSV)](bilingual-run-2.csv)

**Both bilingual runs met the 25-second p95 limit.** Each used the same
Expo web build from `961c6d1`, a new host and a fresh local PostgreSQL 17
database. We decoded the QR from the host screen and opened its link in 30
independent Chrome contexts. Automatic language selection used Spanish
(`es-CL`, odd guest numbers) and English (`en-US`, even guest numbers).
We verified each form and the localized count of 31, including the host.

| Observed metric                             |    Run 1 |    Run 2 |
| ------------------------------------------- | -------: | -------: |
| Guest registrations, HTTP 201               |    30/30 |    30/30 |
| First to last guest POST                    |    36 ms |   131 ms |
| Click to registration response, p95         |  1.240 s |  0.982 s |
| Click to first visible member count, median |  9.641 s |  5.392 s |
| Click to first visible member count, p95    | 14.196 s | 21.225 s |
| Spanish p95 (15 guests)                     | 14.214 s | 20.900 s |
| English p95 (15 guests)                     | 14.042 s | 22.053 s |
| Slowest guest, click to first count         | 14.214 s | 22.053 s |
| Guests over 15 s / over 25 s                |    0 / 0 |    9 / 0 |
| Guests seeing 31 members on the same island |    30/30 |    30/30 |
| Live event streams, including the host      |    31/31 |    31/31 |
| API errors (HTTP 4xx/5xx) / JS exceptions   |    0 / 0 |    0 / 0 |
| Minimum available memory on the machine     |   53 MiB |  539 MiB |

**Run 1** stopped after synchronization, when Playwright rejected the quality
setting for additional screenshots. The latency measurements were complete.
**Run 2** used an explicit JPEG format without changing the app or thresholds.
It exceeded the internal 15-second p95 target but completed all checks: 30
greetings, 30 unique guest aliases, a visible count while the QR stayed open,
and a guest reload and invitation reopen without a duplicate registration.

The video shows the host, two representative guests and the 30-session
timeline. Jump to 00:16 for submission, 02:12 for the roster, 02:33 for
reload, 02:50 for reopening and 03:09 for all 30 guest screens. Frames are
sampled; the last image is held between samples. QR and sign-up data are masked.

In the CSVs, `click_ms`, `ready_ms`, `post_ms` and `final_ms` are offsets
from the start of the run. `form_ms` is preparation time. `join_ms` and
`roster_ms` measure elapsed time from each click to the registration response
and first visible member count, respectively. Sort `roster_ms` ascending and
take the 29th of 30 values for p95 (15th of 15 for each language).

Forms were ready before simultaneous submission. This does not measure
scanning, cold starts or full map rendering. The server and browsers shared
one machine that reached 100% CPU in both runs. These results do not certify
venue Wi-Fi, physical devices or production capacity.

## Earlier runs before the language selector

Both earlier runs admitted 30 guests without HTTP or JavaScript errors. **Neither
met the 25-second p95 limit for showing the island's member count.** These
recordings document a regression check, not production capacity.

| Observed metric                              | [Run 1 (MP4)](run-1.mp4) | [Run 2 (MP4)](run-2.mp4) |
| -------------------------------------------- | -----------------------: | -----------------------: |
| First to last guest POST                     |                   254 ms |                   312 ms |
| Successful guest registrations               |                    30/30 |                    30/30 |
| Click to registration response, p95          |                  1.861 s |                  3.778 s |
| Registrations over 2 s / over 5 s            |                    0 / 0 |                   19 / 0 |
| Garden and event stream responses, HTTP 200  |                    62/62 |                    62/62 |
| Guests who saw 31 members on the same island |                    30/30 |                    30/30 |
| Click to first visible member count, p95     |                 27.624 s |                 29.297 s |
| Longest observed connection checkout         |                  7.770 s |                  7.619 s |

### Method and limits

1. Start the Expo web build and NestJS API with a fresh, migrated PostgreSQL
   17 database. Register a test host and read the invitation from the QR image.
2. Open the invitation in 30 independent Chrome contexts at five mobile
   viewport sizes. Fill the guest forms before releasing all submits together.
   This tests simultaneous registration, not simultaneous cold starts.
3. Check one HTTP 201 per guest, the island identity, the live streams and
   the roster. Measure registration and the first visible roster from each
   click. Seeing the final count of 31 is a separate assertion.

The videos show sampled host and guest screens at real-time speed, holding the
last frame between samples. The grid reflects measured session events. Sign-up
details, QR codes and invite links are masked.

The browser, API, database and recorder shared one machine. CPU reached 100%
and available memory fell below 20 MB in each run. Both runs stopped at the
latency gate, before checking all greetings, individual aliases, reload and
invite reopening. Repeat with the load generator on a separate machine before
drawing conclusions about end-user latency.

## Isolated connection check

With all five pooled connections held for 5.5 seconds, start authenticated
garden and event stream requests in parallel. With the former 5-second
acquisition budget both returned HTTP 500. With the new default they returned
HTTP 200 after 5.564 and 5.569 seconds respectively. The acquisition budget
is separate from statement execution and does not guarantee an end-to-end
request deadline. See the [API configuration](../../../apps/api/README.md).
