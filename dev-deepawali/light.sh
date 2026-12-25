#!/bin/bash
# After finish.sh: small copies (about 24 MB each) that are easy to stream, preview and share.
set -e; cd "$(dirname "$0")/out"; C="-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv"
V="-vf hqdn3d=1.2:1:2.5:2.5 -c:v libx264 -preset slow -b:v 3150k -maxrate 7M -bufsize 10M -profile:v high -level 4.0 -pix_fmt yuv420p -r 30 -g 60 $C -passlogfile p2"
ffmpeg -nostdin -y -loglevel error -f concat -safe 0 -i list.txt -an $V -pass 1 -f null /dev/null
ffmpeg -nostdin -y -loglevel error -f concat -safe 0 -i list.txt -an $V -pass 2 light.mp4
for v in "music with-music" "effects effects-only"; do set -- $v; ffmpeg -nostdin -y -loglevel error -i light.mp4 -i $1.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -t 58 -movflags +faststart dev-deepawali-$2-light.mp4; done
python3 ../check.py dev-deepawali-with-music-light.mp4 dev-deepawali-effects-only-light.mp4
