#!/bin/bash
# Join the rendered seconds, master both soundtracks, write the two deliverables, then check them.
set -e; cd "$(dirname "$0")/out"; D=${1:-chunks}; for i in $(seq -w 0 57); do [ -f $D/s$i.mkv ] || { echo "missing second $i"; exit 1; }; echo "file '$PWD/$D/s$i.mkv'"; done > list.txt
C="-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv"
ffmpeg -nostdin -y -loglevel error -f concat -safe 0 -i list.txt -an -c:v libx264 -preset medium -crf ${CRF:-18} -maxrate 24M -bufsize 48M -pix_fmt yuv420p -profile:v high -r 30 $C picture.mp4
master() { M=$(ffmpeg -nostdin -i $1_raw.wav -af loudnorm=I=$2:TP=-1.5:LRA=14:print_format=json -f null - 2>&1 | sed -n '/{/,/}/p'); v() { echo "$M" | grep "\"$1\"" | sed 's/.*: "\(.*\)".*/\1/'; }; ffmpeg -nostdin -y -loglevel error -i $1_raw.wav -af "loudnorm=I=$2:TP=-1.5:LRA=14:measured_I=$(v input_i):measured_TP=$(v input_tp):measured_LRA=$(v input_lra):measured_thresh=$(v input_thresh):offset=$(v target_offset):linear=true,aresample=48000,atrim=0:58" -c:a pcm_s24le $1.wav; }
master music -14 & master effects -18 & wait
for v in "music dev-deepawali-with-music" "effects dev-deepawali-effects-only"; do set -- $v; ffmpeg -nostdin -y -loglevel error -i picture.mp4 -i $1.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 320k -t 58 -movflags +faststart $2.mp4; done
python3 ../check.py dev-deepawali-with-music.mp4 dev-deepawali-effects-only.mp4
