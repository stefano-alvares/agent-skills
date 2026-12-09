#!/usr/bin/env bash
# design-ban-audit: the default design-ban greps, as one command.
#
#   audit.sh [repo]                 whole-repo mode (the lead's once-per-round audit)
#   audit.sh --base <ref> [repo]    review mode: only lines ADDED since <ref>, plus untracked files
#   --strict                        exit 1 when any candidate is found (for `npm run check` or a hook)
#   --count                         print only "<rule> <count>" lines
#
# Read-only. A hit is a CANDIDATE, not a verdict: the skill (skills/design-ban-audit/SKILL.md) says which
# hits to set aside (comments, permitted tokens, ratified exceptions) and lists the manual checks.
# The rules are the single source: change a ban here, not in the skill text.

set -u
BASE= STRICT=0 COUNT=0 REPO=.
while [ $# -gt 0 ]; do
  case $1 in
    --base) BASE=${2:?--base needs a ref}; shift 2 ;;
    --strict) STRICT=1; shift ;;
    --count) COUNT=1; shift ;;
    -h|--help) sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) REPO=$1; shift ;;
  esac
done
cd "$REPO" || { echo "audit.sh: cannot cd to $REPO" >&2; exit 2; }

EXCL='node_modules .next dist build out coverage .vercel .turbo .crew .git'
SKIP='^([^:]*/)?(node_modules|\.next|dist|build|out|coverage|\.vercel|\.turbo|\.crew|\.git)/'
EM=$(printf '\342\200\224')                                   # em dash, U+2014
EMOJI="$(printf '\360\237')|$(printf '\342\234\250')"         # 4-byte emoji lead byte, sparkles

# ---- where to look -------------------------------------------------------------------------------------
if [ -z "$BASE" ]; then
  DIRS=$(for d in src app components pages styles lib public; do [ -d "$d" ] && echo "$d"; done)
  ROOTF=$(find . -maxdepth 1 -type f \( -name '*.css' -o -name '*.scss' -o -name '*.html' -o -name '*.astro' \
          -o -name '*.js' -o -name '*.mjs' -o -name '*.tsx' \) | sed 's#^\./##')
  SCOPE=$(printf '%s\n%s\n' "$DIRS" "$ROOTF" | grep -v '^$')
  SCOPE=${SCOPE:-.}
else
  git rev-parse --verify --quiet "$BASE^{commit}" >/dev/null || { echo "audit.sh: bad base ref $BASE" >&2; exit 2; }
  D() { git diff -U0 --no-prefix --no-color "$@"; }
  ADDED=$({ D "$BASE"...HEAD -- .; D HEAD -- .
            git ls-files -o --exclude-standard | grep -vE "$SKIP" | while IFS= read -r f; do D --no-index -- /dev/null "$f"; done
          } | awk '/^diff /{h=0; next} /^@@/{h=1; split($3,a,","); n=substr(a[1],2)+0; next}
                   !h && /^\+\+\+ /{f=substr($0,5); next} h && /^\+/{print f":"n":"substr($0,2); n++}' \
            | grep -vE "$SKIP")
fi

# ---- one search: hits <exts comma-separated> <grep flags or ''> <pattern> ---------------------------------
hits() {
  local exts=$1 flags=$2 pat=$3 e inc= ex
  if [ -z "$BASE" ]; then
    for e in $(echo "$exts" | tr ',' ' '); do inc="$inc --include=*.$e"; done
    for e in $EXCL; do inc="$inc --exclude-dir=$e"; done
    printf '%s\n' "$SCOPE" | while IFS= read -r d; do
      # shellcheck disable=SC2086
      grep -rnE $flags $inc -e "$pat" "$d" 2>/dev/null
    done
  else
    ex=$(echo "$exts" | tr ',' '|')
    # shellcheck disable=SC2086
    printf '%s\n' "$ADDED" | grep -E "^[^:]*\.($ex):[0-9]+:" | grep -E $flags -e "^[^:]*:[0-9]+:.*($pat)"
  fi
}

TOTAL=0 RULES=0
rule() {  # rule <id> <what it catches> <exts> <flags> <pattern> [post-filter grep -v pattern]
  local id=$1 what=$2 out n
  out=$(hits "$3" "$4" "$5")
  [ -n "${6:-}" ] && out=$(printf '%s\n' "$out" | grep -v "$6")
  out=$(printf '%s\n' "$out" | grep -v '^$')
  n=$(printf '%s' "$out" | grep -c '' )
  [ -z "$out" ] && n=0
  if [ "$COUNT" = 1 ]; then printf '%s %s\n' "$id" "$n"
  elif [ "$n" -gt 0 ]; then printf '\n== %s (%s): %s\n%s\n' "$id" "$n" "$what" "$out"; fi
  TOTAL=$((TOTAL + n)); [ "$n" -gt 0 ] && RULES=$((RULES + 1))
}

UI='css,scss,astro,tsx,jsx,html'
# em dashes: review mode leaves md and mdx out (docs are not visitor copy)
if [ -z "$BASE" ]; then EMX='tsx,jsx,html,md,mdx'; else EMX='tsx,jsx,html'; fi

rule gradient-text   'gradient text'                                   "$UI" '' 'background-clip: ?text|bg-clip-text'
rule glass           'glassmorphism: fine on overlays above scrolling content with contrast checked; a finding on static cards' "$UI" '' 'backdrop-filter|backdrop-blur'
rule layout-anim     'layout animation'                                'css,scss' '' 'transition:.*\b(height|width|top|left|margin|padding)\b'
rule transition-all  'animate-everything'                              "$UI" '' 'transition-all|transition: ?all'
rule thick-border    'decorative thick borders'                        'css,scss' '' 'border(-(top|right|bottom|left))?(-width)?[[:space:]]*:[[:space:]]*[2-9]px'
rule raw-colour      'raw colours outside the tokens file'             'css,scss' '' '#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|oklch\(' 'tokens\|variables'
rule vh              'h-screen or 100vh: use min-h-[100dvh]'           "$UI" '' 'h-screen|100vh'
rule scroll-pace     'scroll pace changed (scrolljacking); ScrollTrigger and plain scroll listeners are fine' 'js,jsx,ts,tsx,astro,css,scss' '-i' "lenis|locomotive|smooth-?scroll|ScrollSmoother|scroll-behavior: ?smooth|preventDefault\(\).*(wheel|scroll)|addEventListener\(['\"]wheel"
rule em-dash         'em dashes in copy (house style): drop hits in comments, docs and tests' "$EMX" '' "$EM"
rule ai-copy         'AI-tell copy'                                    'tsx,jsx,ts,html,astro,md,mdx' '-i' '\b(elevate|seamless|unleash|next-gen|revolutioni[sz]e)\b|quietly (trusted|in use)|scroll to explore|john doe|lorem ipsum'
LC_ALL=C rule emoji  'emoji and sparkles in copy'                      'tsx,jsx,html,astro,md,mdx' '' "$EMOJI"
rule hover-loop      'hover-scale cards, looping pulses, marquees'     'tsx,jsx,html,astro,css,scss' '' 'hover:scale-|animate-(pulse|ping|bounce)|marquee'
rule a11y-overlay    'accessibility overlay widgets'                   'tsx,jsx,ts,js,html,astro' '-i' 'accessibe|acsbapp|userway|audioeye|equalweb'
rule clip-round      'rounding by clip-path cuts the focus ring: a finding on any focusable element' "$UI" '' 'clip-path:[^;]*round'

MODE='whole repo'; [ -n "$BASE" ] && MODE="added since $BASE"
[ "$COUNT" = 1 ] || printf '\ndesign-ban-audit (%s): %s candidates across %s rules. Candidates, not verdicts: set aside comments, permitted tokens and ratified exceptions; then the project bans and the manual checks in the skill.\n' "$MODE" "$TOTAL" "$RULES"
[ "$STRICT" = 1 ] && [ "$TOTAL" -gt 0 ] && exit 1
exit 0
