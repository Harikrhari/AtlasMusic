#!/usr/bin/env sh
# Turns one audio master into HLS (AAC 64k / 128k / 256k) and uploads it for Front Door to serve.
# Runs as an Azure Container Apps Job, triggered by a Blob-created event on the "masters" container.
# Usage: transcode.sh <track-id> <master-blob-name>
set -eu
TRACK_ID="$1"; MASTER="$2"
: "${MEDIA_ACCOUNT:?set MEDIA_ACCOUNT}"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
az login --identity --output none
az storage blob download --auth-mode login --account-name "$MEDIA_ACCOUNT" -c masters -n "$MASTER" -f "$WORK/master" --output none
for BR in 64 128 256; do
  mkdir -p "$WORK/out/$BR"
  ffmpeg -nostdin -loglevel error -i "$WORK/master" -vn -c:a aac -b:a "${BR}k" -ar 48000 \
    -f hls -hls_time 6 -hls_playlist_type vod -hls_segment_filename "$WORK/out/$BR/seg_%04d.ts" "$WORK/out/$BR/index.m3u8"
done
cat > "$WORK/out/master.m3u8" <<M3U
#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=72000,CODECS="mp4a.40.2"
64/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=140000,CODECS="mp4a.40.2"
128/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=270000,CODECS="mp4a.40.2"
256/index.m3u8
M3U
az storage blob upload-batch --auth-mode login --account-name "$MEDIA_ACCOUNT" -d "audio/$TRACK_ID" -s "$WORK/out" --overwrite --output none
echo "HLS ready for $TRACK_ID"
