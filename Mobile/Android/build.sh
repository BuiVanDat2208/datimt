#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
bt=${BUILD_TOOLS:-"$ANDROID_HOME/build-tools/35.0.0"}
jar=${ANDROID_JAR:-"$ANDROID_HOME/platforms/android-35/android.jar"}
build=$(mktemp -d)
trap 'rm -rf "$build"' EXIT
mkdir "$build/dex" "$build/classes"
"$bt/aapt2" compile --dir res -o "$build/res.zip"
"$bt/aapt2" link --java "$build" -I "$jar" --manifest AndroidManifest.xml -o "$build/app.apk" "$build/res.zip"
javac --release 8 -encoding UTF-8 -classpath "$jar" -d "$build/classes" "$build/vn/datimt/records/R.java" src/*.java
"$bt/d8" --lib "$jar" --min-api 26 --output "$build/dex" "$build/classes/vn/datimt/records/"*.class
python3 - "$build" <<'PY'
import sys,zipfile
b=sys.argv[1]
with zipfile.ZipFile(b+'/app.apk','a') as z:z.write(b+'/dex/classes.dex','classes.dex')
PY
"$bt/zipalign" -f -p 4 "$build/app.apk" "$build/aligned.apk"
"$bt/apksigner" sign --ks "$KEYSTORE" --ks-pass "file:$PASSFILE" --out IMT_Management_3.9.1.apk "$build/aligned.apk"
"$bt/apksigner" verify --verbose IMT_Management_3.9.1.apk
"$bt/aapt" dump badging IMT_Management_3.9.1.apk | head -13
