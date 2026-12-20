#!/bin/zsh
cd "${0:A:h}" || exit 1
export PATH="$HOME/.bun/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
exec bun run start
