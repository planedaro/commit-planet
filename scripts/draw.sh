#!/usr/bin/env bash
# Draws planet.svg from planet.json. Needs: WORK, DATA, CAT, COLLAR, EYES, TAIL.
set -euo pipefail

blender="$WORK/venv/bin/python"
render="$(dirname "$0")/../render"
"$blender" "$render/draw.py" --data "$DATA" --out "$WORK/layers" --cat "$CAT" --collar "$COLLAR" --eyes "$EYES" --tail "$TAIL"
"$blender" "$render/svg.py" --data "$DATA" --layers "$WORK/layers" --out "$WORK/planet.svg"
