#!/usr/bin/env bash
# Pushes one prepared mirror tree to its read-only mirror, as one snapshot
# commit on top of the mirror's main, and tags it (spec R5).
#
#   scripts/release/push-mirror.sh <tree> <owner/repo> <tag> <monorepo-sha>
#
# Needs GH_TOKEN with contents:write on that mirror (the release app's
# token), and the commit identity in GIT_AUTHOR_* / GIT_COMMITTER_*.
#
# MIRROR_REMOTE overrides the remote (the unit test uses a local bare repo).
#
# Safe to run twice for the same tag: if the tag is already there with the
# same content it does nothing, and if it's there with different content it
# fails. It never force-pushes (the mirror's rulesets refuse that anyway).
set -euo pipefail

tree=$(cd "$1" && pwd)
repo=$2
tag=$3
sha=$4

remote=${MIRROR_REMOTE:-https://github.com/$repo.git}

if [[ -z "$tag" ]]; then
    echo "✗ A mirror push needs a tag; nothing pushed." >&2
    exit 1
fi

if [[ "$remote" == https://github.com/* ]]; then
    if [[ -z "${GH_TOKEN:-}" ]]; then
        echo "✗ GH_TOKEN is not set." >&2
        exit 1
    fi
    # The token goes in a header for this process only, never in .git/config
    # or a URL that could be printed.
    basic=$(printf 'x-access-token:%s' "$GH_TOKEN" | base64 | tr -d '\n')
    export GIT_CONFIG_COUNT=1
    export GIT_CONFIG_KEY_0=http.https://github.com/.extraheader
    export GIT_CONFIG_VALUE_0="AUTHORIZATION: basic $basic"
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

git clone --quiet --branch main "$remote" "$work/mirror"
cd "$work/mirror"

# The snapshot: the mirror's files become exactly the prepared tree.
find . -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
cp -a "$tree"/. .
# --force: the tree is exactly the files to publish, even any a .gitignore in
# it would otherwise hide.
git add --all --force
snapshot=$(git write-tree)

if git rev-parse --quiet --verify "refs/tags/$tag" > /dev/null; then
    existing=$(git rev-parse "refs/tags/$tag^{tree}")
    if [[ "$existing" == "$snapshot" ]]; then
        echo "✓ $repo already has $tag with this content; nothing to do."
        exit 0
    fi
    echo "✗ $repo already has $tag with different content. Tags are never moved; release a new version instead." >&2
    exit 1
fi

if git diff --cached --quiet; then
    echo "$repo main already has this content; tagging it."
else
    git commit --quiet --file - <<EOF
Release $tag

Published from https://github.com/nexence-labs/forehall/commit/$sha
by the release workflow. This repository is a read-only mirror.
EOF
fi

git tag --annotate "$tag" --message "Release $tag (nexence-labs/forehall@$sha)"
git push --quiet origin main
git push --quiet origin "refs/tags/$tag"
echo "✓ $repo: main and $tag pushed ($(git rev-parse --short HEAD))."
