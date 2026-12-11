{
  description = "powerprompt: presentations written as source";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs =
    { self, nixpkgs }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "x86_64-darwin"
        "aarch64-darwin"
      ];
      each = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      packages = each (pkgs: {
        # The parser as one npm package for browsers and Node: wasm-bindgen's web build plus the wrappers in
        # crates/pp-syntax/js. nixpkgs' rustc ships the wasm32-unknown-unknown standard library.
        pp-syntax-wasm = pkgs.rustPlatform.buildRustPackage {
          pname = "pp-syntax-wasm";
          version = "0.1.0";
          src = pkgs.lib.fileset.toSource {
            root = ./.;
            fileset = pkgs.lib.fileset.unions [
              ./Cargo.toml
              ./Cargo.lock
              ./crates/pp-syntax
            ];
          };
          cargoLock.lockFile = ./Cargo.lock;
          nativeBuildInputs = [
            pkgs.wasm-bindgen-cli_0_2_130
            pkgs.binaryen
            # nixpkgs' rustc links wasm32 through an `lld` on PATH.
            pkgs.lld
          ];
          buildPhase = ''
            runHook preBuild
            cargo build --release --offline --target wasm32-unknown-unknown -p pp-syntax
            runHook postBuild
          '';
          doCheck = false;
          installPhase = ''
            runHook preInstall
            wasm-bindgen --target web --out-dir $out --out-name pp_syntax --no-typescript \
              target/wasm32-unknown-unknown/release/pp_syntax.wasm
            wasm-opt -Oz --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext \
              --enable-mutable-globals --enable-reference-types --enable-multivalue \
              -o $out/pp_syntax_bg.wasm $out/pp_syntax_bg.wasm
            cp crates/pp-syntax/js/* $out/
            runHook postInstall
          '';
        };
        # The web client as static files: serve the folder under any host and path, with the model endpoint's
        # OpenAI-style API reachable at the relative path v1/ beside index.html.
        web = pkgs.stdenv.mkDerivation (finalAttrs: {
          pname = "powerprompt-web";
          version = "0.1.0";
          src = pkgs.lib.fileset.toSource {
            root = ./.;
            # A flake's source holds only tracked files, so node_modules, dist and .syntax stay out.
            # Tests, docs and mock material change nothing in what is built, so they leave the source and never force
            # a rebuild.
            fileset = pkgs.lib.fileset.difference (pkgs.lib.fileset.unions [
              ./package.json
              ./pnpm-lock.yaml
              ./pnpm-workspace.yaml
              ./crates/pp-syntax/js
              ./packages/player
              ./packages/web
              # The lockfile lists the extension's dependencies too; pnpm installs only with every workspace package.
              ./packages/vscode/package.json
              # The generator reads the pipeline's prompts as text.
              ./proto/pipeline/prompts
            ]) (pkgs.lib.fileset.unions [
              (pkgs.lib.fileset.maybeMissing ./packages/web/test)
              (pkgs.lib.fileset.maybeMissing ./packages/player/test)
              (pkgs.lib.fileset.maybeMissing ./packages/vscode/test)
              (pkgs.lib.fileset.maybeMissing ./packages/web/README.md)
              (pkgs.lib.fileset.maybeMissing ./packages/player/README.md)
            ]);
          };
          nativeBuildInputs = [
            pkgs.nodejs
            pkgs.pnpm
            pkgs.pnpmConfigHook
          ];
          pnpmDeps = pkgs.fetchPnpmDeps {
            inherit (finalAttrs) pname version src;
            pnpm = pkgs.pnpm;
            fetcherVersion = 5;
            hash = "sha256-r82wiBRhehnsPUz5MAkF0RT1l6btzAnLm2azhhYj+oQ=";
          };
          buildPhase = ''
            runHook preBuild
            ln -s ${self.packages.${pkgs.stdenv.hostPlatform.system}.pp-syntax-wasm} packages/web/.syntax
            # The commit every error report names (src/report).
            export PP_BUILD=${self.rev or self.dirtyRev or "unknown"}
            pnpm --dir packages/player run build
            pnpm --dir packages/web run build
            runHook postBuild
          '';
          installPhase = ''
            runHook preInstall
            cp -r packages/web/dist $out
            runHook postInstall
          '';
        });
        # The VS Code extension as a .vsix (powerprompt.vsix in the output): install it with "Install from VSIX…".
        vscode-extension = pkgs.stdenv.mkDerivation (finalAttrs: {
          pname = "powerprompt-vscode";
          version = "0.1.0";
          src = pkgs.lib.fileset.toSource {
            root = ./.;
            # Tests, docs and mock material change nothing in what is built, so they leave the source and never force
            # a rebuild.
            fileset = pkgs.lib.fileset.difference (pkgs.lib.fileset.unions [
              ./package.json
              ./pnpm-lock.yaml
              ./pnpm-workspace.yaml
              ./LICENSE
              ./crates/pp-syntax/js
              ./packages/player
              ./packages/web
              ./packages/vscode
              ./proto/pipeline/prompts
            ]) (pkgs.lib.fileset.unions [
              (pkgs.lib.fileset.maybeMissing ./packages/web/test)
              (pkgs.lib.fileset.maybeMissing ./packages/player/test)
              (pkgs.lib.fileset.maybeMissing ./packages/vscode/test)
              (pkgs.lib.fileset.maybeMissing ./packages/web/README.md)
              (pkgs.lib.fileset.maybeMissing ./packages/player/README.md)
            ]);
          };
          nativeBuildInputs = [
            pkgs.nodejs
            pkgs.pnpm
            pkgs.pnpmConfigHook
            pkgs.vsce
          ];
          inherit (self.packages.${pkgs.stdenv.hostPlatform.system}.web) pnpmDeps;
          buildPhase = ''
            runHook preBuild
            ln -s ${self.packages.${pkgs.stdenv.hostPlatform.system}.pp-syntax-wasm} packages/web/.syntax
            pnpm --dir packages/player run build
            pnpm --dir packages/vscode run build
            (cd packages/vscode && vsce package --no-dependencies --out powerprompt.vsix)
            runHook postBuild
          '';
          installPhase = ''
            runHook preInstall
            install -Dm644 packages/vscode/powerprompt.vsix $out/powerprompt.vsix
            runHook postInstall
          '';
        });
        default = self.packages.${pkgs.stdenv.hostPlatform.system}.pp-syntax-wasm;
      });

      checks = each (pkgs: {
        # The built package loads in Node and parses the showcase.
        pp-syntax-wasm-node =
          pkgs.runCommand "pp-syntax-wasm-node"
            {
              nativeBuildInputs = [ pkgs.nodejs ];
            }
            ''
              node ${./crates/pp-syntax/js-test/node.mjs} ${self.packages.${pkgs.stdenv.hostPlatform.system}.pp-syntax-wasm} ${./examples/showcase.typ}
              touch $out
            '';
      });

      devShells = each (pkgs: {
        default = pkgs.mkShell (
          {
            packages = [
              pkgs.cargo
              pkgs.rustc
              pkgs.clippy
              pkgs.rustfmt
              pkgs.rust-analyzer
              pkgs.wasm-bindgen-cli_0_2_130
              pkgs.binaryen
              pkgs.lld
              pkgs.nodejs
              pkgs.pnpm
            ];
          }
          # The player's browser tests drive this Chromium through Playwright (packages/player/playwright.config.ts).
          // pkgs.lib.optionalAttrs pkgs.stdenv.hostPlatform.isLinux {
            PP_CHROMIUM = "${pkgs.chromium}/bin/chromium";
          }
        );
      });
    };
}
