# The commands for this repository.

# List the recipes
default:
    @just --list

# Format every file (treefmt.toml). `just fmt --check` only reports (CI uses it).
fmt *flags:
    treefmt {{ if flags == "--check" { "--ci" } else { flags } }}

# Type-check and run the tests. Reads only.
check:
    bun install --frozen-lockfile --silent
    bun run check
    bun run test

# Write the macchina block into README.md (CI runs it on a schedule)
readme:
    bun run readme
