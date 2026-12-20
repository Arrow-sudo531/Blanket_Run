package com.warmmesh.util;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Arrays;
import java.util.Locale;
import java.util.UUID;

public final class Ids {

    private Ids() {
    }

    /**
     * Derives a stable ID from its parts. Because a retried request derives the same ID, DynamoDB's
     * {@code attribute_not_exists} condition is enough to make creation idempotent.
     */
    public static String derived(String prefix, String... parts) {
        byte[] hash = sha256(lengthPrefixed((Object[]) parts));
        // 80 bits as 16 base-32 characters: short enough to read out, far too many to collide.
        String text = new BigInteger(1, Arrays.copyOf(hash, 10)).toString(32).toUpperCase(Locale.ROOT);
        return prefix + "-" + "0".repeat(16 - text.length()) + text;
    }

    public static String random(String prefix) {
        return derived(prefix, UUID.randomUUID().toString());
    }

    public static String fingerprint(Object... parts) {
        return new BigInteger(1, sha256(lengthPrefixed(parts))).toString(16);
    }

    /** Length prefixes keep ("ab", "c") distinct from ("a", "bc"). */
    private static String lengthPrefixed(Object... parts) {
        StringBuilder joined = new StringBuilder();
        for (Object part : parts) {
            String text = String.valueOf(part);
            joined.append(text.length()).append(':').append(text);
        }
        return joined.toString();
    }

    private static byte[] sha256(String text) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
