package com.warmmesh.unit;

import com.warmmesh.config.AppConfig;
import com.warmmesh.config.AppContext;
import com.warmmesh.handler.Route;
import com.warmmesh.handler.Routes;
import com.warmmesh.local.TemplateTables;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** The router, the SAM template and the OpenAPI contract must all list the same endpoints. */
class ContractTest {

    private static final Set<String> METHODS = Set.of("get", "post", "patch", "put", "delete");

    private final Set<String> routes = Routes
            .all(AppContext.create(null, null, null, new AppConfig("test", "u", "c", "d", "i", "a", "s", "ss", "sr", "sa", "v",
                    "de", "rp", "dv", "vt", "dr", "vd", 10, "b", "p", ""), Clock.systemUTC()))
            .stream().map(ContractTest::describe).collect(Collectors.toCollection(TreeSet::new));

    private static String describe(Route route) {
        return route.method() + " " + route.path() + (route.allowed() == null ? " public" : "");
    }

    @Test
    void templateDeploysExactlyTheImplementedRoutes() {
        Map<String, Object> body = map(map(TemplateTables.resources().get("Api").get("Properties")).get("DefinitionBody"));
        Set<String> deployed = new TreeSet<>();
        map(body.get("paths")).forEach((path, operations) -> map(operations).forEach((method, operation) ->
                deployed.add(method.toUpperCase() + " " + path + (map(operation).containsKey("security") ? " public" : ""))));
        assertEquals(routes, deployed);
    }

    @Test
    void openApiDocumentsExactlyTheImplementedRoutes() {
        Set<String> documented = new TreeSet<>();
        map(TemplateTables.load(TemplateTables.BACKEND.resolve("../contracts/openapi.yaml")).get("paths")).forEach((path, operations) ->
                map(operations).forEach((method, operation) -> {
                    if (METHODS.contains(method)) {
                        documented.add(method.toUpperCase() + " " + path
                                + (map(operation).containsKey("security") ? " public" : ""));
                    }
                }));
        assertEquals(routes, documented);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> map(Object value) {
        return (Map<String, Object>) value;
    }
}
