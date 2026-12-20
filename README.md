# AtlasMusic

The solution is **MelodyAtlas: On-Demand Music Discovery Agents**, created by Harikrishnan Rajaram.

## What it does

A website that finds this week's music by language, genre, region, and mood. It shows album artwork and plays or downloads a song only when the music provider allows it.

## Features

- **Weekly pick:** A featured song of the week plus a ranked list, with the source and last refresh time
- **Search:** By song, artist, or album
- **Filters:** Language, genre, region, mood, release period, week, and explicit content
- **Playback:** Full free tracks, 30-second previews, or a link to the provider
- **Downloads:** Only when the provider grants permission, checked again on the server
- **Honest labels:** A real chart is named as such; anything else is called "MelodyAtlas weekly recommendation"
- **Usability:** Works on phones and with the keyboard, never autoplays, and explains empty results

## Agents (created only when a request needs them)

- **Discovery:** Finds chart entries or search matches
- **Metadata:** Fills in artwork, release dates, and genres
- **Availability:** Decides what can play or download, using provider data only
- **Recommendation:** Ranks songs with a documented score

## Models

- **No model:** Filters, lookups, permissions, and ranking all run as plain code
- **Claude Haiku 5.5:** Reads unclear typed requests and writes optional short explanations
- **Claude Opus 5.5:** Only when Haiku flags a request as contradictory
- Spending caps of $0.02 per session and $2 per day

## Tools and technologies

- **App:** Node.js 22, plain HTML, CSS, and JavaScript, Anthropic SDK
- **Music sources:** Deezer, Apple iTunes Search, Internet Archive, Jamendo
- **Deployment:** Docker, Render, GitHub Actions
- **Docs and testing:** Mermaid diagrams, headless Chrome for browser tests, esbuild for the preview

## Cost saving (estimate at 1,000 requests a day)

- Always using Opus 5.5: $847.06 a month
- MelodyAtlas routing: $11.28 a month, about 98.7% less
- Model cost alone: $840 down to $4.21, about 99.5% less
- **How:** Most requests need no model, cheap Haiku handles the rest, Opus only on contradictory requests, plus caching, limits, and audio streaming straight from the provider

These figures are estimates; real usage can be measured once a Claude key is added.
