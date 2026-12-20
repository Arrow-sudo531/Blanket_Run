package com.warmmesh.handler;

import com.warmmesh.model.Role;

import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;

/**
 * One endpoint.
 *
 * @param path    template with {@code {name}} segments
 * @param allowed roles that may call it; empty for anybody who is signed in, even without access to
 *                WarmMesh; null makes the route public
 */
public record Route(String method, String path, Set<Role> allowed, Function<Request, Response> action) {

    boolean needsRole() {
        return allowed != null && !allowed.isEmpty();
    }

    /** Path parameters if the request matches, otherwise null. */
    Map<String, String> match(String requestMethod, String requestPath) {
        if (!method.equals(requestMethod)) {
            return null;
        }
        String[] template = path.split("/");
        String[] actual = requestPath.split("/");
        if (template.length != actual.length) {
            return null;
        }
        Map<String, String> parameters = new HashMap<>();
        for (int i = 0; i < template.length; i++) {
            if (template[i].startsWith("{")) {
                parameters.put(template[i].substring(1, template[i].length() - 1), actual[i]);
            } else if (!template[i].equals(actual[i])) {
                return null;
            }
        }
        return parameters;
    }
}
