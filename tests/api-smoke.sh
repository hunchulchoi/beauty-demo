#!/usr/bin/env bash
set -euo pipefail

base_url="${1:-http://127.0.0.1}"
health="$(curl --fail --silent --show-error "${base_url}/api/health")"
config="$(curl --fail --silent --show-error "${base_url}/api/public/config")"

[[ "$health" == *'"ok":true'* ]]
[[ "$config" == *'"schemaVersion":2'* ]]
