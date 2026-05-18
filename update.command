#!/bin/bash
# Double-click to commit & push every pending change to GitHub.
# Vercel will see the push and redeploy the live site within ~30 seconds.

set -e
cd "$(dirname "$0")"

if [ ! -d ".git" ]; then
    echo "This folder isn't a git repo yet."
    echo "Follow the one-time setup steps in the chat first."
    read -p "Press Enter to close..." _
    exit 1
fi

echo "----------------------------------------"
echo "Pending changes:"
echo "----------------------------------------"
git status --short
if [ -z "$(git status --short)" ]; then
    echo "Nothing to push — everything is already up to date."
    read -p "Press Enter to close..." _
    exit 0
fi
echo

read -p "Commit message (Enter for timestamp default): " msg
if [ -z "$msg" ]; then
    msg="Update $(date '+%Y-%m-%d %H:%M')"
fi

git add .
git commit -m "$msg"
git push

echo
echo "----------------------------------------"
echo "Pushed. Vercel will redeploy in ~30 seconds."
echo "Open vercel.com to watch the build, or just refresh your live URL."
echo "----------------------------------------"
read -p "Press Enter to close..." _
