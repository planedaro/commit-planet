#!/usr/bin/env bash
# Installs Blender (as a Python package) into a virtual environment of its own, so the job's own Python stays as it was.
# Needs: PYTHON, WORK.
set -euo pipefail

"$PYTHON" -m venv "$WORK/venv"
blender="$WORK/venv/bin/python"
"$blender" -m pip install --quiet --disable-pip-version-check --requirement "$(dirname "$0")/../requirements.txt"

# GitHub's runners already have the few system libraries Blender wants; a bare container may not.
if ! "$blender" -c "import bpy"; then
  sudo apt-get update
  sudo apt-get install -y --no-install-recommends \
    libgl1 libice6 libsm6 libx11-6 libxext6 libxfixes3 libxi6 libxkbcommon0 libxrender1
  "$blender" -c "import bpy"
fi
