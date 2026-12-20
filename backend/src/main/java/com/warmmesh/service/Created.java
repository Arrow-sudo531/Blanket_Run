package com.warmmesh.service;

/** Result of an idempotent command. {@code replayed} means an earlier identical request did the work. */
public record Created<T>(T value, boolean replayed) {
}
