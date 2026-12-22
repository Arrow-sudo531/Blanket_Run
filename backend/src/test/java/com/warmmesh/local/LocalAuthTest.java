package com.warmmesh.local;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import static org.junit.jupiter.api.Assertions.*;

class LocalAuthTest {
    @Test
    void seedPasswordsArePrivateToEachAccountAndDataDirectory(@TempDir Path folder) throws IOException {
        var seeds = SeedData.loadAll();
        var file = folder.resolve("accounts.json");
        var auth = new LocalAuth(seeds, file);
        var passwords = new ObjectMapper().readTree(folder.resolve("seed-passwords.local.json").toFile());
        var email = seeds.getFirst().users().getFirst().email();
        var other = seeds.getFirst().users().get(1).email();
        var password = passwords.get(email).asText();
        assertNotNull(auth.signIn(email, password));
        assertNull(auth.signIn(other, password));
        assertNull(auth.signIn(email, ""));
        assertNotNull(new LocalAuth(seeds, file).signIn(email, password));
        var separate = java.nio.file.Files.createDirectory(folder.resolve("other"));
        assertNull(new LocalAuth(seeds, separate.resolve("accounts.json")).signIn(email, password));
    }
}
