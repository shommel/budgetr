#!/bin/sh
# Run Budgetr's logic tests with macOS's built-in JavaScriptCore (no install needed).
cd "$(dirname "$0")/.." || exit 1
exec /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m tests/logic.test.js
