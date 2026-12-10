# Underscore

Replace spaces with underscores, and vice versa.

- If the selection contains spaces, every run of spaces becomes `_`.
- Otherwise, every run of `_` becomes a space.

Newlines are left alone, so multi-line text keeps its structure.

## Examples

- `annual report 2026` → `annual_report_2026`
- `OpenClip extensions` → `OpenClip_extensions`
- `user_profile_card` → `user profile card`
- `a_b_c__d` → `a b c d`

## Credit

Reverse direction and icon contributed by [@rogercrocha](https://github.com/rogercrocha).

## Requirements

- OpenClip 1.0.0 or later.
