package com.warmmesh.service;

/**
 * Private files. Browsers send and read them directly, through addresses that work for a few
 * minutes, so identity documents never pass through the API or its logs.
 */
public interface DocumentStore {

    record StoredFile(String contentType, long size) {
    }

    /** An address that accepts one PUT of exactly this type and size. */
    String uploadUrl(String key, String contentType, long size);

    String viewUrl(String key, String contentType);

    /** Null when nothing was uploaded under this key. */
    StoredFile describe(String key);

    void copy(String fromKey, String toKey);
}
