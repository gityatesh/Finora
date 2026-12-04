#!/usr/bin/env bash
# Needs Java, Graphviz (dot) and plantuml.jar (https://github.com/plantuml/plantuml/releases).
# Usage: PLANTUML_JAR=/path/to/plantuml.jar ./render.sh
set -e
cd "$(dirname "$0")/src"
mkdir -p ../png
for f in *.puml; do java -DPLANTUML_LIMIT_SIZE=8192 -jar "${PLANTUML_JAR:-plantuml.jar}" -tpng -o ../png "$f"; done
for f in *.dot; do dot -Tpng -Gdpi=110 "$f" -o "../png/${f%.dot}.png"; done
