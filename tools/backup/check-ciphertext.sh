#!/usr/bin/env bash
# Check an age file without decrypting it: it starts with the age v1 header, names exactly ONE recipient,
# and (with AZAL_BACKUP_EXPECT_STANZA set) that recipient is of the expected type, e.g. mlkem768x25519.
set -Eeuo pipefail
f="${1:?file}"
head -c 21 "$f" | grep -qx 'age-encryption.org/v1' || { echo "STOP: $f is not an age v1 file" >&2; exit 4; }
# The header is text up to the '---' line; read only that part.
header="$(head -c 65536 "$f" | LC_ALL=C sed -n '1,/^---/p' | LC_ALL=C tr -cd '\11\12\15\40-\176')"
stanzas="$(printf '%s\n' "$header" | grep -c '^-> ' || true)"
types="$(printf '%s\n' "$header" | sed -n 's/^-> \([^ ]*\).*/\1/p' | sort -u | tr '\n' ' ')"
if [[ "$stanzas" != 1 ]]; then echo "STOP: expected exactly 1 recipient, found $stanzas ($types)" >&2; exit 4; fi
if [[ -n "${AZAL_BACKUP_EXPECT_STANZA:-}" && "$types" != "$AZAL_BACKUP_EXPECT_STANZA " ]]; then
  echo "STOP: recipient type is '$types', expected '$AZAL_BACKUP_EXPECT_STANZA'" >&2; exit 4
fi
if head -c 4096 "$f" | grep -aq 'PGDMP'; then echo "STOP: clear dump bytes found in the encrypted file" >&2; exit 4; fi
echo "ciphertext ok: 1 recipient ($types)"
