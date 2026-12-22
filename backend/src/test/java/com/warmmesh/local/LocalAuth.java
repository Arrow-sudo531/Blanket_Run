package com.warmmesh.local;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.warmmesh.model.Role;
import com.warmmesh.service.AccountDirectory;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Stream;

/**
 * DEVELOPMENT ONLY stand-in for Cognito. It lives in the test source tree, so it is not part of the
 * Lambda artifact, and its tokens are random strings that no deployed JWT authorizer would accept.
 * Accounts that sign up are kept in a file beside the local database; their addresses are not confirmed.
 */
public final class LocalAuth implements AccountDirectory {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final int MIN_PASSWORD = 12;

    /** @param group null until a role is granted */
    record Registered(String userId, String name, String email, String salt, String hash, String group) {
    }

    private final Map<String, String> userIdByToken = new ConcurrentHashMap<>();
    private final List<SeedData> seeds;
    private final Map<String, String> seedPasswords;
    private final Path file;
    private final List<Registered> registered;

    public LocalAuth(List<SeedData> seeds, Path file) {
        this.seeds = seeds;
        this.file = file;
        try {
            this.seedPasswords = loadSeedPasswords(file.resolveSibling("seed-passwords.local.json"));
            this.registered = Files.exists(file)
                    ? new ArrayList<>(JSON.readValue(file.toFile(), new TypeReference<List<Registered>>() { }))
                    : new ArrayList<>();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    // Each local data directory has its own credentials. Never print them or serve this file over HTTP.
    private Map<String, String> loadSeedPasswords(Path path) throws IOException {
        if (seeds.isEmpty()) {
            return Map.of();
        }
        Map<String, String> passwords = Files.exists(path)
                ? JSON.readValue(path.toFile(), new TypeReference<LinkedHashMap<String, String>>() { })
                : new LinkedHashMap<>();
        boolean changed = false;
        for (var user : seedUsers()) {
            if (!passwords.containsKey(user.email())) {
                passwords.put(user.email(), DemoData.password());
                changed = true;
            }
        }
        if (changed) {
            if (Files.notExists(path) && path.getFileSystem().supportedFileAttributeViews().contains("posix")) {
                Files.createFile(path, java.nio.file.attribute.PosixFilePermissions.asFileAttribute(
                        java.nio.file.attribute.PosixFilePermissions.fromString("rw-------")));
            }
            JSON.writerWithDefaultPrettyPrinter().writeValue(path.toFile(), passwords);
        }
        return Map.copyOf(passwords);
    }

    /** The new user ID. */
    public synchronized String signUp(String name, String email, String password) {
        if (name.isBlank() || !email.contains("@") || password.length() < MIN_PASSWORD) {
            throw new IllegalArgumentException("Enter a name, an email address and a password of 12 characters or more.");
        }
        boolean taken = registered.stream().anyMatch(r -> r.email().equalsIgnoreCase(email))
                || seedUsers().stream().anyMatch(u -> u.email().equalsIgnoreCase(email));
        if (taken) {
            throw new IllegalArgumentException("An account with this email already exists.");
        }
        byte[] salt = new byte[16];
        new SecureRandom().nextBytes(salt);
        String hex = HexFormat.of().formatHex(salt);
        Registered account = new Registered("local-" + UUID.randomUUID(), name.trim(), email.trim(), hex,
                hash(password, hex), null);
        registered.add(account);
        save();
        return account.userId();
    }

    /** A token, or null when the credentials do not match an account. */
    synchronized String signIn(String email, String password) {
        String userId = seedUsers().stream()
                .filter(u -> u.email().equalsIgnoreCase(email) && seedPasswords.get(u.email()).equals(password))
                .map(SeedData.SeedUser::userId).findFirst()
                .or(() -> registered.stream().filter(r -> r.email().equalsIgnoreCase(email)
                                && MessageDigest.isEqual(r.hash().getBytes(), hash(password, r.salt()).getBytes()))
                        .map(Registered::userId).findFirst())
                .orElse(null);
        if (userId == null) {
            return null;
        }
        String token = "local-dev-" + UUID.randomUUID();
        userIdByToken.put(token, userId);
        return token;
    }

    /** The claims Cognito would put in an access token, or null for an unknown token. */
    synchronized Map<String, String> claims(String authorization) {
        if (authorization == null || !authorization.startsWith("Bearer ")) {
            return null;
        }
        String userId = userIdByToken.get(authorization.substring("Bearer ".length()));
        return userId == null ? null
                : Map.of("sub", userId, "token_use", "access", "cognito:groups", "[" + group(userId) + "]");
    }

    private String group(String userId) {
        return seedUsers().stream().filter(u -> u.userId().equals(userId)).map(u -> u.role().name()).findFirst()
                .or(() -> registered.stream().filter(r -> r.userId().equals(userId) && r.group() != null)
                        .map(Registered::group).findFirst())
                .orElse("");
    }

    @Override
    public synchronized Account find(String userId) {
        return registered.stream().filter(r -> r.userId().equals(userId))
                .map(r -> new Account(userId, r.name(), r.email())).findFirst()
                .or(() -> seedUsers().stream().filter(u -> u.userId().equals(userId))
                        .map(u -> new Account(userId, u.name(), u.email())).findFirst())
                .orElseThrow(() -> new IllegalStateException("No local account " + userId));
    }

    @Override
    public synchronized Account findByEmail(String email) {
        return Stream.concat(registered.stream().map(r -> new Account(r.userId(), r.name(), r.email())),
                        seedUsers().stream().map(u -> new Account(u.userId(), u.name(), u.email())))
                .filter(a -> a.email().equalsIgnoreCase(email)).findFirst().orElse(null);
    }

    @Override
    public synchronized void grant(String userId, Role role) {
        registered.replaceAll(r -> !r.userId().equals(userId) ? r
                : new Registered(r.userId(), r.name(), r.email(), r.salt(), r.hash(), role.name()));
        save();
    }

    private List<SeedData.SeedUser> seedUsers() {
        return seeds.stream().flatMap(seed -> seed.users().stream()).toList();
    }

    private void save() {
        try {
            JSON.writerWithDefaultPrettyPrinter().writeValue(file.toFile(), registered);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static String hash(String password, String salt) {
        try {
            var spec = new PBEKeySpec(password.toCharArray(), HexFormat.of().parseHex(salt), 120_000, 256);
            return HexFormat.of().formatHex(
                    SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded());
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }
}
