# Ondine architecture

Created by Harikrishnan Rajaram.

## Summary

Azure runs the product (edge, web, API, catalog, audio delivery, events). AWS provides Claude on
Amazon Bedrock for the AI mix and an off-cloud backup of audio masters. Google Cloud runs listening
analytics in BigQuery. Each cloud does the job it is strongest at, and no cloud is on the playback path
except Azure, so an outage in AWS or Google Cloud never stops music from playing.

## Request flows

1. **Browse and search:** browser -> Front Door (WAF) -> Static Web Apps for the page, Container Apps API for `/api/*` -> Cosmos DB.
2. **Playback:** API returns an HLS manifest URL -> Front Door caches `/audio/*` from private Blob Storage over Private Link.
3. **Play events:** browser -> API -> Event Hubs -> Capture (Avro, every 5 min) -> ADLS -> Storage Transfer Service (hourly) -> GCS -> BigQuery.
4. **AI mix:** browser -> API -> rule-based pre-filter to 40 candidates -> Claude on Amazon Bedrock picks 10 and explains each -> validated against the candidate list -> local ranking on any failure.
5. **New music:** label uploads a master to `masters` -> Event Grid triggers the transcode job -> HLS renditions land in `audio/<track>/`.

## Key decisions

| Decision | Why |
|---|---|
| Container Apps over AKS | Scale to demand with HTTP rules, no cluster to run. Move to AKS later if the team already runs Kubernetes. |
| Cosmos DB for NoSQL, autoscale | Catalog and playlists are document shaped, read heavy and global. Partition keys: tracks `/genre`, playlists `/userId`. |
| HLS from Blob behind Front Door | Cheap, cacheable, works on every browser and phone. DRM (Widevine/FairPlay) is a later phase if labels require it. |
| Claude on Bedrock behind a pre-filter | Keeps prompts small and cheap, keeps answers inside the real catalog, and lets the rules engine take over on failure. |
| OIDC federation everywhere | GitHub -> Azure, Azure managed identity -> AWS. No cloud keys stored in code, CI or app settings. |
| BigQuery for analytics | Serverless SQL over event history, partitioned by day and clustered by track and user. |

## Security

- Entra External ID for listener sign-in; Front Door passes the validated token to the API.
- WAF (default rule set + bot manager) in prevention mode on every route.
- Cosmos DB and Event Hubs with local keys turned off; access only through managed identity and RBAC.
- Audio container is private and reached only through Front Door Private Link.
- Key Vault with purge protection for any third-party secrets (for example the Storage Transfer SAS).

## Reliability and scale targets (starting point)

| Item | Target |
|---|---|
| API availability | 99.9% (zone-redundant Container Apps environment, Cosmos DB with a second region) |
| Audio start time | under 1.5 s at p95 from cache |
| AI mix response | under 4 s at p95, local fallback under 100 ms |
| Recovery | Cosmos DB failover to the second region; audio masters restorable from S3 |

## Cost levers

- Front Door caching for audio and the static site carries most traffic.
- Container Apps scale down to 1 replica outside peak hours.
- Claude calls use low effort and a 40-track candidate list; cache popular mood combinations in the API if volume grows.
- BigQuery tables partitioned by day so queries scan only what they need.
