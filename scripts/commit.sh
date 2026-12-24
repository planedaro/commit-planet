#!/usr/bin/env bash
# Commits the README and the data file, and only those two. Needs: README, DATA_FILE.
set -euo pipefail
cd "$GITHUB_WORKSPACE"

bot=(-c user.name="github-actions[bot]" -c user.email="41898282+github-actions[bot]@users.noreply.github.com")
git add -- "$README" "$DATA_FILE"
if git diff --cached --quiet -- "$README" "$DATA_FILE"; then
  echo "No changes"
  exit 0
fi
git "${bot[@]}" commit --quiet --message "chore: update commit planet" -- "$README" "$DATA_FILE"

# somebody else may have pushed while the planet was being drawn
branch="$(git symbolic-ref --short HEAD)"
for _ in 1 2 3; do
  git "${bot[@]}" pull --quiet --rebase --autostash origin "$branch" && git push --quiet origin "HEAD:refs/heads/$branch" && exit 0
  sleep 5
done
echo "::error title=Commit planet::Could not push to $branch. If it is protected, let GitHub Actions push to it."
exit 1
