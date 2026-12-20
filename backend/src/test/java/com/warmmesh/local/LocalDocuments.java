package com.warmmesh.local;

import com.warmmesh.service.DocumentStore;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * DEVELOPMENT ONLY stand-in for the S3 bucket: a folder, with random short-lived addresses in place of
 * presigned ones. A file's content type is kept in a second file beside it.
 */
public final class LocalDocuments implements DocumentStore {

    private static final Duration VALID_FOR = Duration.ofMinutes(10);

    private record Ticket(String key, String contentType, long size, boolean upload, Instant expires) {
    }

    public record Served(String contentType, byte[] content) {
    }

    private final Path folder;
    private final String address;
    private final Map<String, Ticket> tickets = new ConcurrentHashMap<>();

    /** @param address prefix of the addresses handed out, ending in a slash */
    public LocalDocuments(Path folder, String address) {
        this.folder = folder;
        this.address = address;
    }

    @Override
    public String uploadUrl(String key, String contentType, long size) {
        return ticket(new Ticket(key, contentType, size, true, Instant.now().plus(VALID_FOR)));
    }

    @Override
    public String viewUrl(String key, String contentType) {
        return ticket(new Ticket(key, contentType, 0, false, Instant.now().plus(VALID_FOR)));
    }

    private String ticket(Ticket ticket) {
        tickets.values().removeIf(t -> t.expires().isBefore(Instant.now()));
        String token = UUID.randomUUID().toString();
        tickets.put(token, ticket);
        return address + token;
    }

    /** Stores an upload; false when the address or the file is not the one that was announced. */
    public boolean receive(String url, String contentType, byte[] content) {
        Ticket ticket = find(url);
        if (ticket == null || !ticket.upload() || !ticket.contentType().equals(contentType)
                || ticket.size() != content.length) {
            return false;
        }
        try {
            Files.createDirectories(path(ticket.key()).getParent());
            Files.write(path(ticket.key()), content);
            Files.writeString(typePath(ticket.key()), contentType);
            return true;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /** Null when the address is unknown or has expired. */
    public Served serve(String url) {
        Ticket ticket = find(url);
        try {
            return ticket == null || ticket.upload() || !Files.exists(path(ticket.key())) ? null
                    : new Served(ticket.contentType(), Files.readAllBytes(path(ticket.key())));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private Ticket find(String url) {
        Ticket ticket = tickets.get(url.substring(url.lastIndexOf('/') + 1));
        return ticket == null || ticket.expires().isBefore(Instant.now()) ? null : ticket;
    }

    @Override
    public StoredFile describe(String key) {
        try {
            return Files.exists(path(key))
                    ? new StoredFile(Files.readString(typePath(key)), Files.size(path(key))) : null;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    @Override
    public void copy(String fromKey, String toKey) {
        try {
            Files.createDirectories(path(toKey).getParent());
            Files.write(path(toKey), Files.readAllBytes(path(fromKey)));
            Files.writeString(typePath(toKey), Files.readString(typePath(fromKey)));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private Path path(String key) {
        Path path = folder.resolve(key).normalize();
        if (!path.startsWith(folder.normalize())) {
            throw new IllegalArgumentException("Not inside the documents folder: " + key);
        }
        return path;
    }

    private Path typePath(String key) {
        return path(key + ".type");
    }
}
