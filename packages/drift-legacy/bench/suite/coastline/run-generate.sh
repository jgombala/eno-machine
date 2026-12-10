#!/bin/bash

# Script to generate expected OSC output from TidalCycles
# Requires: GHC, TidalCycles library installed

set -e

echo "=== Generating Expected OSC Output for Coastline ==="
echo ""

# Check if TidalCycles is installed
if ! ghc-pkg list | grep -q tidal; then
    echo "ERROR: TidalCycles not installed"
    echo "Install with: cabal install tidal"
    exit 1
fi

# Check if aeson is installed
if ! ghc-pkg list | grep -q aeson; then
    echo "ERROR: aeson not installed"
    echo "Install with: cabal install aeson aeson-pretty"
    exit 1
fi

echo "Compiling Haskell script..."
ghc -o generate-expected generate-expected.hs \
    -package tidal \
    -package hosc \
    -package aeson \
    -package aeson-pretty \
    -package text \
    -package bytestring \
    -package containers

if [ $? -ne 0 ]; then
    echo "ERROR: Compilation failed"
    exit 1
fi

echo "Running generator..."
./generate-expected

if [ $? -eq 0 ]; then
    echo ""
    echo "SUCCESS: expected-osc.json generated"
    echo ""
    echo "Output preview:"
    head -50 expected-osc.json
else
    echo "ERROR: Generation failed"
    exit 1
fi

# Cleanup
rm -f generate-expected generate-expected.hi generate-expected.o

echo ""
echo "Done!"
