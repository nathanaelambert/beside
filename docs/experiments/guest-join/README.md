# Concurrent guest joins

Both local runs admitted 30 guests without HTTP or JavaScript errors. **Neither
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

## Method and limits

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
