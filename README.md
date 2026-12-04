# Morning Brief

A small operations dashboard for the October 1–30, 2026 service usage snapshot. The first screen highlights the service with the largest increase in error rate across the latest two weeks. Select that service to inspect its traffic and failures.

## Run it

With Node.js 22 or newer, run:

```sh
node server.js
```

Open [the dashboard](http://127.0.0.1:3000). The [JSON endpoint](http://127.0.0.1:3000/api/usage) returns the same summary, coverage, and comparison used by the page. There are no packages to install.

## Data decisions

- Removed one duplicate for payments-api on October 12.
- Normalized service names to lowercase. Two rows then shared the payments-api key for October 19 but disagreed on the measurements. Excluded both and reported incomplete coverage for payments-api and web-gateway. The source file is preserved.
- The page uses requests and errors. Two missing latency values and one negative cost are preserved in the source but do not enter these metrics.
- Error rate is the sum of errors divided by the sum of requests. The weekly callout compares October 17–23 with October 24–30. It requires seven recorded days in each week and ranks positive changes in percentage points. The month totals use available rows, so incomplete coverage can understate traffic and failure counts.

## Checks

Run `node --test` to verify duplicate and conflict handling, the search callout, and request-weighted error rates.

## What I would change

Show the change in failed request counts alongside the change in error rate. That would help the lead judge the impact of a rise on services with very different traffic volumes.

## Trends and chat

The opening cards compare the final day in the selected range with the preceding day. Select Latest day, Last 7 days, Last 30 days, or Custom dates for the trend and service table. The trend shows daily failures as a rate or daily request volume. A dashed line compares the preceding period when available. Open **View the numbers** for counts and dates. The chart leaves a gap wherever a selected service lacks data. The full-page shoreline starts with a photographic poster. Optional motion layers animate the surf, canopy, clouds, and birds while the dashboard is stationary. Native scrolling advances the camera toward the final table and drives the offshore breach. Pause motion freezes the scene and remembers the setting. Reduced motion and data saver use the still image.

The chat can answer common usage questions using the same cleaned data without any API key. For broader questions and follow-ups, set `OPENAI_API_KEY` in the Vercel server environment or local shell. The optional `OPENAI_MODEL` overrides the default model. An enabled model receives the sample dataset, question, and recent conversation. Configure access and usage limits before enabling paid inference on a public deployment. Read-aloud uses the browser's speech synthesis when available.

Set `SARVAM_API_KEY` on the server for the default read-aloud voice and `DEEPGRAM_API_KEY` for dictation. When only Deepgram is configured, it also handles read-aloud. Start locally with `node --env-file=.env server.js` when using a local environment file. Dictation stops after a speaking pause and fills the question field.
