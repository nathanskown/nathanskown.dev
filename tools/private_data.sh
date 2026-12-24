#!/usr/bin/env bash
# Private data (audit S-H1): raw sportsbook odds, pick logs, lab and history files live in the private repo
# nathanskown/nathanskown.dev-data, never in this public one (.gitignore keeps them out). The data bots run
#   tools/private_data.sh pull   before their jobs: copies the private files into data/ (same paths)
#   tools/private_data.sh push   after their jobs: copies them back and pushes any change to the private repo
# In GitHub Actions the key is the DATA_REPO_KEY secret (a deploy key with write access to that one repo only).
# On your own machine it uses your normal GitHub login.
# A failed pull stops the workflow: jobs must never run without their history, or they would publish numbers built
# from nothing.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIR="${PRIVATE_DATA_DIR:-$ROOT/../private-data}"
REPO="nathanskown/nathanskown.dev-data"
# the same list as .gitignore's private block; keep the two in step
PATHS=(data/sports/odds data/sports/lab data/sports/history data/sports/status-lab.json
       "data/sports/track/_*" "data/sports/model/_games_*" "data/sports/model/_sched_*"
       "data/sports/model/_totals_line_*" "data/sports/model/lines_*" data/sports/model/_tuned_market.json "data/sports/props/_book_*")

ssh_setup() {
  if [ -n "${DATA_REPO_KEY:-}" ]; then
    local k="$RUNNER_TEMP/data_repo_key"
    printf '%s\n' "$DATA_REPO_KEY" > "$k"; chmod 600 "$k"
    export GIT_SSH_COMMAND="ssh -i $k -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new"
    URL="git@github.com:$REPO.git"
  elif [ -n "${CI:-}" ]; then
    echo "::error::DATA_REPO_KEY secret is not set: can't load the private data, stopping before any job runs"; exit 1
  else
    URL="https://github.com/$REPO.git"
  fi
}

copy() {   # copy the private paths from $1 to $2 (both repo roots); files deleted at the source are deleted too
  local from="$1" to="$2" p
  (cd "$from" && for p in "${PATHS[@]}"; do compgen -G "$p" >/dev/null || continue; for f in $p; do
    mkdir -p "$to/$(dirname "$f")"
    if [ -d "$f" ]; then rsync -a --delete "$f/" "$to/$f/"; else cp -p "$f" "$to/$f"; fi
  done; done)
}

case "${1:-}" in
  pull)
    ssh_setup
    rm -rf "$DIR"
    git clone -q --depth 1 "$URL" "$DIR"
    copy "$DIR" "$ROOT"
    echo "private data loaded: $(cd "$DIR" && git log -1 --format='%h %cI')"
    ;;
  push)
    [ -d "$DIR/.git" ] || { echo "no private data was loaded in this run: nothing to save"; exit 0; }
    ssh_setup
    copy "$ROOT" "$DIR"
    cd "$DIR"
    git add -A data
    if git diff --cached --quiet; then echo "private data unchanged"; exit 0; fi
    git -c user.name="${GIT_AUTHOR_NAME:-sports-data-bot}" -c user.email="41898282+github-actions[bot]@users.noreply.github.com" \
      commit -q -m "data: ${2:-private data refresh}"
    # several workflows save here; merge status and pick logs key by key, as the public repo does
    git config merge.jsonkeys.driver "python3 $ROOT/tools/merge_json.py %O %A %B"
    for i in 1 2 3 4 5; do
      git pull -q --rebase -X theirs origin main && git push -q origin HEAD:main && { echo "private data saved"; exit 0; }
      sleep $((i * 5))
    done
    echo "::error::could not save the private data after 5 tries"; exit 1
    ;;
  *) echo "usage: $0 pull|push [message]"; exit 2 ;;
esac
