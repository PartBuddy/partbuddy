# Sourced by every lefthook hook script (lefthook.yml, `rc`) before lefthook runs.
# Without dependencies the checks cannot run, so the Git action must not pass.
if [ ! -f node_modules/lefthook/package.json ]; then
  echo "Git hook aborted: dependencies are missing here. Run 'pnpm install' first." >&2
  exit 1
fi
