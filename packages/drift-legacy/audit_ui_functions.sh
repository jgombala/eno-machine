#!/bin/bash
# Systematic audit of UI.hs functions vs Drift implementation
# Purpose: Identify the actual 61 missing functions

echo "=== DRIFT UI.HS FUNCTION AUDIT ==="
echo ""

# Extract all function signatures from UI.hs
echo "Extracting UI.hs functions..."
grep "^[a-z][a-zA-Z0-9_']*\s*::" reference-tidal/tidal-core/src/Sound/Tidal/UI.hs | \
  sed 's/\s*::.*$//' | \
  sed "s/'$/Prime/" | \
  sort -u > /tmp/ui_functions.txt

UI_COUNT=$(wc -l < /tmp/ui_functions.txt)
echo "Found $UI_COUNT functions in UI.hs"
echo ""

# Extract all exported functions from Drift
echo "Extracting Drift exports..."
grep -h "^export {" src/patterns/primitives.ts | \
  sed 's/export { //' | \
  sed 's/ } from.*//' | \
  tr ',' '\n' | \
  sed 's/^ *//' | \
  sed 's/ *$//' | \
  grep -v "^$" | \
  sort -u > /tmp/drift_exports.txt

# Also get direct exports from all pattern files
grep -h "^export function\|^export const" src/patterns/*.ts | \
  grep -v ".test.ts" | \
  sed 's/export function //' | \
  sed 's/export const //' | \
  sed 's/<.*//' | \
  sed 's/(.*//' | \
  sed 's/:.*//' | \
  sed 's/ =.*//' | \
  sort -u >> /tmp/drift_exports.txt

# Deduplicate
sort -u /tmp/drift_exports.txt > /tmp/drift_exports_unique.txt
DRIFT_COUNT=$(wc -l < /tmp/drift_exports_unique.txt)
echo "Found $DRIFT_COUNT unique exports in Drift"
echo ""

# Find missing functions
echo "=== MISSING FUNCTIONS ==="
comm -23 /tmp/ui_functions.txt /tmp/drift_exports_unique.txt > /tmp/missing_functions.txt
MISSING_COUNT=$(wc -l < /tmp/missing_functions.txt)
echo "Missing: $MISSING_COUNT functions"
echo ""
cat /tmp/missing_functions.txt
echo ""

# Find extra functions (in Drift but not in UI.hs)
echo "=== EXTRA FUNCTIONS (in Drift but not UI.hs) ==="
comm -13 /tmp/ui_functions.txt /tmp/drift_exports_unique.txt > /tmp/extra_functions.txt
EXTRA_COUNT=$(wc -l < /tmp/extra_functions.txt)
echo "Extra: $EXTRA_COUNT functions"
echo ""

# Summary
echo "=== SUMMARY ==="
echo "UI.hs functions: $UI_COUNT"
echo "Drift exports: $DRIFT_COUNT"
echo "Missing from Drift: $MISSING_COUNT"
echo "Extra in Drift: $EXTRA_COUNT"
echo "Coverage: $(( (UI_COUNT - MISSING_COUNT) * 100 / UI_COUNT ))%"
