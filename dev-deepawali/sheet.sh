#!/bin/bash
# sheet.sh out.png cols file... : contact sheet
o=$1; c=$2; shift 2; n=$#; r=$(( (n+c-1)/c )); ffmpeg -nostdin -y -loglevel error -f concat -safe 0 -i <(for f in "$@"; do echo "file '$(realpath $f)'"; echo "duration 1"; done) -vf "scale=${W:-540}:-1,tile=${c}x${r}" -frames:v 1 -update 1 $o
