# Bundled Tectonic

Both macOS executables come from the [Tectonic 0.17.0 release](https://github.com/tectonic-typesetting/tectonic/releases/tag/tectonic%400.17.0). They were stripped of debug and local symbols and ad hoc signed.

- `arm64/tectonic` came from `tectonic-0.17.0-aarch64-apple-darwin.tar.gz` (SHA-256 `a3f1cac7c5678f01661a92212f58480ae3b0634115d880dbc59e2953ded45667`).
- `x86_64/tectonic` came from `tectonic-0.17.0-x86_64-apple-darwin.tar.gz` (SHA-256 `7c90ef5b6ddb1eb1937e4337add5237b79338e4b9676459fa91187d24d6cdf80`).

[Tectonic source and dependency declarations](https://github.com/tectonic-typesetting/tectonic/tree/tectonic%400.17.0)

The OpenClip viewer was rebuilt from [LaTeX Preview commit `3b63ede`](https://github.com/AMR-aa1405465/latex-preview-popclip/commit/3b63ede685c78086529bac86ba4908a0c2502254) with the compiler timeout in `src/Compiler.swift` increased from 60 to 300 seconds to allow the first package downloads.
