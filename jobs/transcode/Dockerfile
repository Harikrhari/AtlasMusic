FROM mcr.microsoft.com/azure-cli:latest
RUN tdnf install -y ffmpeg || (apk add --no-cache ffmpeg)
COPY transcode.sh /usr/local/bin/transcode.sh
ENTRYPOINT ["/usr/local/bin/transcode.sh"]
