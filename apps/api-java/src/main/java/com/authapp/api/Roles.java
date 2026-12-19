package com.authapp.api;

import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

// The roles and what each one can do, from data/roles.json, which api-node uses too.
// Code checks permissions, not roles, so adding a role only means editing that file.
@Service
public class Roles {

	private final Map<String, List<String>> permissions;

	Roles(JsonMapper json, @Value("${roles-file}") Resource file) throws IOException {
		try (InputStream in = file.getInputStream()) {
			this.permissions = json.readValue(in, new TypeReference<>() {
			});
		}
	}

	// In the order of the file.
	Set<String> names() {
		return permissions.keySet();
	}

	// Empty for a role that is no longer in the file, so its users lose its permissions.
	List<String> permissionsOf(String role) {
		return permissions.getOrDefault(role, List.of());
	}

}
