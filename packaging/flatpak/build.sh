#!/bin/sh
# Rebuild FileWheel's Flatpak test package from the current commit.
# Only FileWheel is compiled. The conversion engines are copied from the FileWheel
# Flatpak that is already installed, because building LibreOffice takes hours.
# See docs/FLATPAK.md for the one-time setup.
set -eu
cd -- "$(dirname -- "$0")/../.."

id=io.github.danny19862025.FileWheel
branch=full-test
repo=$PWD
out=$repo/dist
work=$repo/target/flatpak
bundle=FileWheel-$branch-x86_64.flatpak

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    echo "Commit your changes first: the package is built from the last commit." >&2
    exit 1
fi
previous=$(flatpak info --user --show-location "$id//$branch")
commit=$(git rev-parse HEAD)
SOURCE_DATE_EPOCH=$(git log -1 --format=%ct)
export SOURCE_DATE_EPOCH

rm -rf "$work"
mkdir -p "$work/src" "$out"
git archive "$commit" | tar -x -C "$work/src"
(
    cd "$work/src"
    cargo vendor --locked --quiet vendor
    mkdir .cargo
    printf '[source.crates-io]\nreplace-with = "vendored-sources"\n[source.vendored-sources]\ndirectory = "vendor"\n' > .cargo/config.toml
)

flatpak build-init "$work/app" "$id" org.gnome.Sdk org.gnome.Platform 51 \
    --sdk-extension=org.freedesktop.Sdk.Extension.rust-stable
cp -r "$previous/files/." "$work/app/files/"
rm -f "$work/app/files/bin/filewheel" "$work/app/files/.ref"

flatpak build --filesystem="$work/src" --build-dir="$work/src" \
    --env=APP_ID="$id" --env=CARGO_HOME="$work/src/cargo-home" --env=CARGO_NET_OFFLINE=true \
    --env=PKG_CONFIG_PATH=/app/lib/pkgconfig:/usr/lib/x86_64-linux-gnu/pkgconfig:/usr/share/pkgconfig \
    "$work/app" sh -euc '
        export PATH="$PATH:/usr/lib/sdk/rust-stable/bin"
        layer_libdir=$(pkg-config --variable=libdir gtk4-layer-shell-0)
        cargo rustc --release --frozen -- -L "native=$layer_libdir"
        python3 tests/formats_test.py
        install -Dm755 target/release/filewheel /app/bin/filewheel
        strip /app/bin/filewheel
        sh packaging/install-flatpak-metadata.sh /app
        install -Dm644 data/fonts/Ribeye-OFL.txt "/app/share/licenses/$APP_ID/Ribeye-OFL.txt"
        python3 /app/libexec/filewheel/verify-full-engines.py'

python3 packaging/flatpak/add_release.py "data/$id.metainfo.xml" \
    "$work/app/files/share/app-info/xmls/$id.xml.gz"
flatpak build-finish "$work/app" --command=filewheel --socket=wayland --socket=fallback-x11 \
    --share=ipc --device=dri --filesystem=home --talk-name=org.kde.StatusNotifierWatcher \
    --socket=pulseaudio --share=network
flatpak build-export --subject="FileWheel $commit" "$work/repo" "$work/app" "$branch"
flatpak build-bundle --runtime-repo=https://flathub.org/repo/flathub.flatpakrepo \
    "$work/repo" "$out/$bundle" "$id" "$branch"
(cd "$out" && sha256sum "$bundle" > "$bundle.sha256")
ls -l "$out/$bundle" "$out/$bundle.sha256"
