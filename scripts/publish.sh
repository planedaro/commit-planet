#!/usr/bin/env bash
# Puts planet.svg on its own branch. The branch is replaced every time (one commit, no history), so the nightly
# pictures never pile up in the repository. check-repo.mjs has already made sure that nothing else lives there.
# Needs: WORK, IMAGE_BRANCH, TOKEN, GITHUB_SERVER_URL, GITHUB_REPOSITORY.
set -euo pipefail

folder="$WORK/picture"
rm -rf "$folder"
mkdir "$folder"
cp "$WORK/planet.svg" "$folder"
cd "$folder"
git init --quiet --initial-branch=picture
git add planet.svg
git -c user.name="github-actions[bot]" -c user.email="41898282+github-actions[bot]@users.noreply.github.com" \
  commit --quiet --message "Commit planet picture"

# the token goes in through the environment, so it is in no command line and in no file
export GIT_CONFIG_COUNT=1
export GIT_CONFIG_KEY_0="http.${GITHUB_SERVER_URL}/.extraheader"
GIT_CONFIG_VALUE_0="AUTHORIZATION: basic $(printf 'x-access-token:%s' "$TOKEN" | base64 --wrap=0)"
export GIT_CONFIG_VALUE_0
git push --quiet --force "${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}.git" "HEAD:refs/heads/${IMAGE_BRANCH}"
