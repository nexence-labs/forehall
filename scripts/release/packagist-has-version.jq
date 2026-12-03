# True when Packagist's p2 metadata for $name lists release $v.
#
#   curl -fsS https://repo.packagist.org/p2/<name>.json \
#     | jq -e --arg name <name> --arg v 0.1.0-beta.1 -f packagist-has-version.jq
#
# Packagist keeps the tag's own spelling as `version` ("v0.1.0-beta.1" for
# the tag v0.1.0-beta.1), so both spellings count.
any(.packages[$name][]?; .version == $v or .version == "v\($v)")
